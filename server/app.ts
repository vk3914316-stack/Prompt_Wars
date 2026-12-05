import express, { type Express } from 'express';
import {
  TutorServiceError,
  isGeminiConfigured,
  processTutorTurn,
  type TutorTurnOptions,
} from './tutorEngine.ts';
import {
  CodingLabServiceError,
  handleCodingLabExecute,
  reviewCodingLabSubmission,
  type CodingLabReviewOptions,
} from './codingLabReview.ts';
import { getAiGatewayUsageSnapshot } from './aiGateway.ts';
import { getCurriculumCatalogPage } from '../src/data/curriculumCatalog.ts';

export interface LearnMateAppOptions {
  generalRateLimitMax?: number;
  aiRateLimitMax?: number;
  rateLimitWindowMs?: number;
  tutorOptions?: TutorTurnOptions;
  codingReviewOptions?: CodingLabReviewOptions;
}

class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  consume(key: string): {
    allowed: boolean;
    remaining: number;
    retryAfterSec: number;
  } {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      this.buckets.set(key, recent);
      const oldestTs = recent[0] ?? now;
      const retryAfterSec = Math.max(
        1,
        Math.ceil((oldestTs + this.windowMs - now) / 1000),
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec,
      };
    }

    recent.push(now);
    this.buckets.set(key, recent);

    if (this.buckets.size > 1500) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) {
        this.buckets.delete(oldestKey);
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSec: 0,
    };
  }
}

export function createLearnMateApp(options: LearnMateAppOptions = {}): Express {
  const app = express();
  const windowMs = options.rateLimitWindowMs ?? 60_000;
  const generalMax = options.generalRateLimitMax ?? 60;
  const aiMax = options.aiRateLimitMax ?? 25;

  const generalLimiter = new SlidingWindowRateLimiter(generalMax, windowMs);
  const aiLimiter = new SlidingWindowRateLimiter(aiMax, windowMs);

  // Accurate client IP behind Cloud Run / reverse proxies
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Hardened, iframe-compatible security headers (no X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use('/api', (req, res, next) => {
    if (req.path !== '/curriculum') {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  });

  app.use(express.json({ limit: '32kb' }));

  const applyRateLimit = (
    req: express.Request,
    res: express.Response,
    limiter: SlidingWindowRateLimiter,
    limit: number,
    message: string,
  ): boolean => {
    const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
    const verdict = limiter.consume(clientKey);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(verdict.remaining));
    if (!verdict.allowed) {
      res.setHeader('Retry-After', String(verdict.retryAfterSec));
      res.status(429).json({
        error: message,
        code: 'RATE_LIMITED',
      });
      return false;
    }
    return true;
  };

  app.get('/api/health', (_req, res) => {
    const aiUsage = getAiGatewayUsageSnapshot();
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      aiBudgetRemaining: aiUsage.tokensRemaining,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/curriculum', (req, res) => {
    if (
      !applyRateLimit(
        req,
        res,
        generalLimiter,
        generalMax,
        'Too many curriculum requests in a short period. Please wait a moment.',
      )
    ) {
      return;
    }

    const subject =
      typeof req.query.subject === 'string' ? req.query.subject : undefined;
    const search =
      typeof req.query.search === 'string' ? req.query.search : undefined;
    const limitParam =
      typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const offsetParam =
      typeof req.query.offset === 'string' ? Number(req.query.offset) : undefined;

    const page = getCurriculumCatalogPage({
      subject,
      search,
      limit: Number.isFinite(limitParam) ? limitParam : undefined,
      offset: Number.isFinite(offsetParam) ? offsetParam : undefined,
    });

    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(page);
  });

  app.post('/api/tutor', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          aiLimiter,
          aiMax,
          'Too many tutoring requests in a short period. Please wait a moment and try again.',
        )
      ) {
        return;
      }

      if (
        typeof req.body !== 'object' ||
        req.body === null ||
        Array.isArray(req.body)
      ) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const body = req.body as {
        runId?: unknown;
        runNumber?: unknown;
        mode?: unknown;
        language?: unknown;
        action?: unknown;
        learnerMessage?: unknown;
      };

      const result = await processTutorTurn(
        {
          runId: body.runId,
          runNumber: body.runNumber,
          mode: body.mode,
          language: body.language,
          action: body.action,
          learnerMessage: body.learnerMessage,
        },
        options.tutorOptions,
      );

      res.json(result);
    } catch (error) {
      if (error instanceof TutorServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      res.status(500).json({
        error:
          'Unable to process your tutoring request right now. Please try again.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/coding-lab/execute', (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          generalLimiter,
          generalMax,
          'Too many code execution requests in a short period. Please wait a moment and try again.',
        )
      ) {
        return;
      }

      if (
        typeof req.body !== 'object' ||
        req.body === null ||
        Array.isArray(req.body)
      ) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const body = req.body as {
        language?: unknown;
        mode?: unknown;
        action?: unknown;
        code?: unknown;
      };

      const result = handleCodingLabExecute({
        language: body.language,
        mode: body.mode,
        action: body.action,
        code: body.code,
      });

      res.json(result);
    } catch (error) {
      if (error instanceof CodingLabServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      res.status(500).json({
        error: 'Unable to evaluate your code right now. Please try again.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/coding-lab/review', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          aiLimiter,
          aiMax,
          'Too many AI review requests in a short period. Please wait a moment and try again.',
        )
      ) {
        return;
      }

      if (
        typeof req.body !== 'object' ||
        req.body === null ||
        Array.isArray(req.body)
      ) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const body = req.body as {
        language?: unknown;
        mode?: unknown;
        code?: unknown;
        revealSolution?: unknown;
      };

      const result = await reviewCodingLabSubmission(
        {
          language: body.language,
          mode: body.mode,
          code: body.code,
          revealSolution: body.revealSolution,
        },
        options.codingReviewOptions,
      );

      res.json(result);
    } catch (error) {
      if (error instanceof CodingLabServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }

      res.status(500).json({
        error:
          'Unable to generate an AI Code Review right now. Please try again.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // Handle malformed JSON payloads and oversized bodies cleanly without exposing internals
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? (err as { status?: number }).status
          : undefined;

      if (status === 413) {
        res.status(413).json({
          error:
            'Request payload is too large. Please shorten your explanation.',
          code: 'PAYLOAD_TOO_LARGE',
        });
        return;
      }

      if (err instanceof SyntaxError && status === 400) {
        res.status(400).json({
          error: 'Invalid JSON request payload.',
          code: 'INVALID_JSON_BODY',
        });
        return;
      }

      if (err) {
        res.status(500).json({
          error: 'An unexpected server error occurred. Please try again.',
          code: 'INTERNAL_ERROR',
        });
        return;
      }

      next();
    },
  );

  return app;
}
