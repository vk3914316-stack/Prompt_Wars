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
import {
  AuthServiceError,
  createSupabaseAuthService,
  extractBearerToken,
  getSupabaseConfigStatus,
  type SupabaseAuthService,
  type VerifiedAuthUser,
} from './supabaseClient.ts';
import {
  DatabaseServiceError,
  createSupabaseLearnerRepository,
  type LearnerRepository,
} from './learnerRepository.ts';

export interface LearnMateAppOptions {
  generalRateLimitMax?: number;
  aiRateLimitMax?: number;
  authRateLimitMax?: number;
  rateLimitWindowMs?: number;
  tutorOptions?: TutorTurnOptions;
  codingReviewOptions?: CodingLabReviewOptions;
  authService?: SupabaseAuthService;
  learnerRepository?: LearnerRepository;
}

const ACCESS_COOKIE_NAME = 'lm_sb_access';
const REFRESH_COOKIE_NAME = 'lm_sb_refresh';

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

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function buildCookieString(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

function setSessionCookies(
  res: express.Response,
  accessToken: string | null,
  refreshToken: string | null,
): void {
  const cookies: string[] = [];
  if (accessToken) {
    cookies.push(buildCookieString(ACCESS_COOKIE_NAME, accessToken, 60 * 60));
  }
  if (refreshToken) {
    cookies.push(
      buildCookieString(REFRESH_COOKIE_NAME, refreshToken, 60 * 60 * 24 * 14),
    );
  }
  if (cookies.length > 0) {
    res.setHeader('Set-Cookie', cookies);
  }
}

function clearSessionCookies(res: express.Response): void {
  res.setHeader('Set-Cookie', [
    buildCookieString(ACCESS_COOKIE_NAME, '', 0),
    buildCookieString(REFRESH_COOKIE_NAME, '', 0),
  ]);
}

function passesCsrfCheck(req: express.Request): boolean {
  // Explicit custom header satisfies CSRF defense for SPA calls
  if (req.headers['x-requested-with'] === 'LearnMate') {
    return true;
  }
  // Bearer-authenticated calls without cookies are immune to ambient cookie CSRF
  if (extractBearerToken(req.headers.authorization)) {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (!origin || !host) {
    return false;
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createLearnMateApp(options: LearnMateAppOptions = {}): Express {
  const app = express();
  const windowMs = options.rateLimitWindowMs ?? 60_000;
  const generalMax = options.generalRateLimitMax ?? 60;
  const aiMax = options.aiRateLimitMax ?? 25;
  const authMax = options.authRateLimitMax ?? 20;

  const generalLimiter = new SlidingWindowRateLimiter(generalMax, windowMs);
  const aiLimiter = new SlidingWindowRateLimiter(aiMax, windowMs);
  const authLimiter = new SlidingWindowRateLimiter(authMax, windowMs);

  const authService = options.authService ?? createSupabaseAuthService();
  const learnerRepository =
    options.learnerRepository ?? createSupabaseLearnerRepository();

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

  async function resolveVerifiedUser(
    req: express.Request,
    res?: express.Response,
  ): Promise<{ user: VerifiedAuthUser | null; accessToken: string | null }> {
    if (!authService.isConfigured()) {
      return { user: null, accessToken: null };
    }

    const bearer = extractBearerToken(req.headers.authorization);
    const cookies = parseCookies(req.headers.cookie);
    const candidateToken = bearer || cookies[ACCESS_COOKIE_NAME] || null;

    if (candidateToken) {
      const verified = await authService.verifyAccessToken(candidateToken);
      if (verified) {
        return { user: verified, accessToken: candidateToken };
      }
    }

    const refreshToken = cookies[REFRESH_COOKIE_NAME];
    if (refreshToken) {
      const refreshed = await authService.refreshSession(refreshToken);
      if (refreshed && refreshed.accessToken) {
        if (res) {
          setSessionCookies(res, refreshed.accessToken, refreshed.refreshToken);
        }
        return { user: refreshed.user, accessToken: refreshed.accessToken };
      }
    }

    return { user: null, accessToken: null };
  }

  async function requireAuthenticatedUser(
    req: express.Request,
    res: express.Response,
  ): Promise<VerifiedAuthUser | null> {
    if (!authService.isConfigured()) {
      res.status(503).json({
        error:
          'Supabase Authentication is not configured yet on the server. Configure SUPABASE_URL and SUPABASE_ANON_KEY to enable persistent accounts.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return null;
    }

    const { user } = await resolveVerifiedUser(req, res);
    if (!user) {
      res.status(401).json({
        error: 'Authentication required. Please sign in to access saved learner progress.',
        code: 'UNAUTHORIZED',
      });
      return null;
    }
    return user;
  }

  // -------------------------------------------------------------------------
  // Health & Public Curriculum Endpoints
  // -------------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    const aiUsage = getAiGatewayUsageSnapshot();
    const sbStatus = getSupabaseConfigStatus();
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
      aiBudgetRemaining: aiUsage.tokensRemaining,
      supabaseConfigured: authService.isConfigured() && learnerRepository.isConfigured(),
      supabaseAuthConfigured: authService.isConfigured() || sbStatus.authConfigured,
      supabaseDatabaseConfigured:
        learnerRepository.isConfigured() || sbStatus.databaseConfigured,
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

  // -------------------------------------------------------------------------
  // Supabase Authentication & Session Restoration Routes
  // -------------------------------------------------------------------------
  app.get('/api/auth/status', (_req, res) => {
    const status = getSupabaseConfigStatus();
    res.json({
      supabaseAuthConfigured: authService.isConfigured() || status.authConfigured,
      supabaseDatabaseConfigured:
        learnerRepository.isConfigured() || status.databaseConfigured,
      missingVariables:
        authService.isConfigured() && learnerRepository.isConfigured()
          ? []
          : status.missingVariables,
    });
  });

  app.get('/api/auth/session', async (req, res) => {
    try {
      if (!authService.isConfigured()) {
        res.json({
          authenticated: false,
          supabaseConfigured: false,
          user: null,
          accessToken: null,
        });
        return;
      }

      const { user, accessToken } = await resolveVerifiedUser(req, res);
      if (!user) {
        res.json({
          authenticated: false,
          supabaseConfigured: true,
          user: null,
          accessToken: null,
        });
        return;
      }

      res.json({
        authenticated: true,
        supabaseConfigured: true,
        user,
        accessToken,
      });
    } catch {
      res.status(503).json({
        error: 'Unable to verify your session right now. You can continue in guest mode.',
        code: 'AUTH_UNAVAILABLE',
      });
    }
  });

  app.post('/api/auth/signup', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          authLimiter,
          authMax,
          'Too many authentication attempts. Please wait a moment and try again.',
        )
      ) {
        return;
      }

      if (!isPlainObject(req.body)) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const result = await authService.signUp({
        email: String(req.body.email ?? ''),
        password: String(req.body.password ?? ''),
        displayName: String(req.body.displayName ?? ''),
      });

      if (result.accessToken) {
        setSessionCookies(res, result.accessToken, result.refreshToken);
      }

      if (learnerRepository.isConfigured()) {
        try {
          await learnerRepository.ensureLearnerProfile(result.user);
        } catch {
          // Profile creation will retry automatically when progress loads
        }
      }

      res.status(201).json({
        user: result.user,
        accessToken: result.accessToken,
        needsEmailConfirmation: result.needsEmailConfirmation,
      });
    } catch (error) {
      if (error instanceof AuthServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to create your account right now. Please try again.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          authLimiter,
          authMax,
          'Too many sign-in attempts. Please wait a moment and try again.',
        )
      ) {
        return;
      }

      if (!isPlainObject(req.body)) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const result = await authService.signInWithPassword({
        email: String(req.body.email ?? ''),
        password: String(req.body.password ?? ''),
      });

      setSessionCookies(res, result.accessToken, result.refreshToken);

      if (learnerRepository.isConfigured()) {
        try {
          await learnerRepository.ensureLearnerProfile(result.user);
        } catch {
          // Handled gracefully on progress load
        }
      }

      res.json({
        user: result.user,
        accessToken: result.accessToken,
      });
    } catch (error) {
      if (error instanceof AuthServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to sign in right now. Please try again.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({
        error: 'Invalid request origin for session sign-out.',
        code: 'CSRF_CHECK_FAILED',
      });
      return;
    }

    const bearer = extractBearerToken(req.headers.authorization);
    const cookies = parseCookies(req.headers.cookie);
    await authService.signOut(bearer || cookies[ACCESS_COOKIE_NAME] || null);
    clearSessionCookies(res);
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Protected Learner Progress & History Endpoints (Server-Verified Auth)
  // -------------------------------------------------------------------------
  app.get('/api/learner/progress', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          generalLimiter,
          generalMax,
          'Too many progress requests. Please wait a moment.',
        )
      ) {
        return;
      }

      const user = await requireAuthenticatedUser(req, res);
      if (!user) return;

      const bundle = await learnerRepository.getLearnerProgress(user);
      res.json(bundle);
    } catch (error) {
      if (error instanceof DatabaseServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to retrieve your saved progress right now.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.get('/api/learner/practice-runs/:runId', async (req, res) => {
    try {
      if (
        !applyRateLimit(
          req,
          res,
          generalLimiter,
          generalMax,
          'Too many history requests. Please wait a moment.',
        )
      ) {
        return;
      }

      const user = await requireAuthenticatedUser(req, res);
      if (!user) return;

      const detail = await learnerRepository.getPracticeRunDetail(
        user.id,
        String(req.params.runId ?? ''),
      );
      if (!detail) {
        res.status(404).json({
          error: 'Practice run not found.',
          code: 'NOT_FOUND',
        });
        return;
      }

      res.json(detail);
    } catch (error) {
      if (error instanceof DatabaseServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to retrieve this practice run right now.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.patch('/api/learner/preferences', async (req, res) => {
    try {
      if (!passesCsrfCheck(req)) {
        res.status(403).json({
          error: 'Invalid request origin.',
          code: 'CSRF_CHECK_FAILED',
        });
        return;
      }

      const user = await requireAuthenticatedUser(req, res);
      if (!user) return;

      if (!isPlainObject(req.body)) {
        res.status(400).json({
          error: 'Request payload must be a JSON object.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const updated = await learnerRepository.updateLearnerPreferences(user, {
        preferredLanguage:
          req.body.preferredLanguage !== undefined
            ? (req.body.preferredLanguage as 'en' | 'hi')
            : undefined,
        displayName:
          req.body.displayName !== undefined
            ? String(req.body.displayName)
            : undefined,
      });

      res.json({ profile: updated });
    } catch (error) {
      if (error instanceof DatabaseServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to save your preferences right now.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  app.post('/api/learner/concept-checks', async (req, res) => {
    try {
      if (!passesCsrfCheck(req)) {
        res.status(403).json({
          error: 'Invalid request origin.',
          code: 'CSRF_CHECK_FAILED',
        });
        return;
      }

      if (
        !applyRateLimit(
          req,
          res,
          generalLimiter,
          generalMax,
          'Too many concept check submissions. Please wait a moment.',
        )
      ) {
        return;
      }

      const user = await requireAuthenticatedUser(req, res);
      if (!user) return;

      if (!isPlainObject(req.body) || !isPlainObject(req.body.answers)) {
        res.status(400).json({
          error: 'Concept check payload must include topicId and an answers map.',
          code: 'INVALID_REQUEST_BODY',
        });
        return;
      }

      const rawAnswers = req.body.answers;
      const sanitizedAnswers: Record<string, number> = {};
      for (const [key, val] of Object.entries(rawAnswers)) {
        if (typeof val === 'number' && Number.isInteger(val) && val >= 0 && val <= 10) {
          sanitizedAnswers[key] = val;
        }
      }

      // Server grades deterministically — any client-sent scores are ignored
      const result = await learnerRepository.gradeAndSaveConceptCheckAuthoritative(
        user,
        {
          topicId: String(req.body.topicId ?? ''),
          answers: sanitizedAnswers,
        },
      );

      res.status(201).json(result);
    } catch (error) {
      if (error instanceof DatabaseServiceError) {
        res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to save your Concept Check right now.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  // -------------------------------------------------------------------------
  // Core AI Tutoring & Coding Lab Routes (Guest-Compatible + Authoritative DB Sync)
  // -------------------------------------------------------------------------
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

      if (!isPlainObject(req.body)) {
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

      let persistence:
        | { saved: boolean; runUuid?: string; error?: string }
        | undefined;
      const { user } = await resolveVerifiedUser(req, res);
      if (user && learnerRepository.isConfigured()) {
        try {
          const saved = await learnerRepository.savePracticeTurnAuthoritative(user, {
            moduleSlug: 'binary-search',
            clientRunId: String(body.runId ?? `run_${Date.now()}`),
            action: body.action === 'show_solution' ? 'show_solution' : 'submit',
            learnerMessage:
              typeof body.learnerMessage === 'string' ? body.learnerMessage : '',
            tutorResponse: result,
          });
          persistence = { saved: true, runUuid: saved.runUuid };
        } catch (dbErr) {
          persistence = {
            saved: false,
            error:
              dbErr instanceof DatabaseServiceError
                ? dbErr.message
                : 'Progress could not be saved right now, but your tutor feedback is preserved below.',
          };
        }
      }

      res.json(persistence ? { ...result, persistence } : result);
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

  app.post('/api/coding-lab/execute', async (req, res) => {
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

      if (!isPlainObject(req.body)) {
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

      let persistence:
        | { saved: boolean; submissionId?: string; error?: string }
        | undefined;
      const { user } = await resolveVerifiedUser(req, res);
      if (user && learnerRepository.isConfigured() && body.action === 'submit') {
        try {
          const saved = await learnerRepository.saveCodingSubmissionAuthoritative(
            user,
            {
              moduleSlug: 'binary-search',
              language: result.language,
              mode:
                body.mode === 'independent' || body.mode === 'debug'
                  ? body.mode
                  : 'guided',
              action: 'submit',
              code: String(body.code ?? ''),
              execution: result,
            },
          );
          persistence = { saved: true, submissionId: saved.submissionId };
        } catch (dbErr) {
          persistence = {
            saved: false,
            error:
              dbErr instanceof DatabaseServiceError
                ? dbErr.message
                : 'Your test results ran cleanly, but saving to your account failed.',
          };
        }
      }

      res.json(persistence ? { ...result, persistence } : result);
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

      if (!isPlainObject(req.body)) {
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

      let persistence:
        | { saved: boolean; submissionId?: string; error?: string }
        | undefined;
      const { user } = await resolveVerifiedUser(req, res);
      if (user && learnerRepository.isConfigured()) {
        try {
          const saved = await learnerRepository.saveCodingSubmissionAuthoritative(
            user,
            {
              moduleSlug: 'binary-search',
              language: result.execution.language,
              mode:
                body.mode === 'independent' || body.mode === 'debug'
                  ? body.mode
                  : 'guided',
              action: 'review',
              code: String(body.code ?? ''),
              execution: result.execution,
              review: result.review,
            },
          );
          persistence = { saved: true, submissionId: saved.submissionId };
        } catch (dbErr) {
          persistence = {
            saved: false,
            error:
              dbErr instanceof DatabaseServiceError
                ? dbErr.message
                : 'AI review succeeded, but saving to your account failed.',
          };
        }
      }

      res.json(persistence ? { ...result, persistence } : result);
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
