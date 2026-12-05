import 'dotenv/config';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  TutorServiceError,
  isGeminiConfigured,
  processTutorTurn,
} from './server/tutorEngine.ts';
import {
  CodingLabServiceError,
  handleCodingLabExecute,
  reviewCodingLabSubmission,
} from './server/codingLabReview.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;
const ipRequestTimestamps = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (ipRequestTimestamps.get(clientKey) ?? []).filter(
    (ts) => ts > windowStart,
  );
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipRequestTimestamps.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  ipRequestTimestamps.set(clientKey, recent);
  if (ipRequestTimestamps.size > 1000) {
    const oldestKey = ipRequestTimestamps.keys().next().value;
    if (oldestKey) {
      ipRequestTimestamps.delete(oldestKey);
    }
  }
  return false;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: isGeminiConfigured(),
    });
  });

  app.post('/api/tutor', async (req, res) => {
    try {
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientKey)) {
        res.status(429).json({
          error:
            'Too many tutoring requests in a short period. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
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

      const result = await processTutorTurn({
        runId: body.runId,
        runNumber: body.runNumber,
        mode: body.mode,
        language: body.language,
        action: body.action,
        learnerMessage: body.learnerMessage,
      });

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
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientKey)) {
        res.status(429).json({
          error:
            'Too many code execution requests in a short period. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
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
      const clientKey = req.ip || req.socket.remoteAddress || 'unknown';
      if (isRateLimited(clientKey)) {
        res.status(429).json({
          error:
            'Too many AI review requests in a short period. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        });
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

      const result = await reviewCodingLabSubmission({
        language: body.language,
        mode: body.mode,
        code: body.code,
        revealSolution: body.revealSolution,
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
          error: 'Request payload is too large. Please shorten your explanation.',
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

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LearnMate server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start LearnMate server:', error instanceof Error ? error.message : error);
  process.exit(1);
});
