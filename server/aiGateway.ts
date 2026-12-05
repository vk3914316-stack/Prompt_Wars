import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';

export const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_AI_TIMEOUT_MS = 20_000;
const DEFAULT_DAILY_TOKEN_BUDGET = 500_000;

export class AiGatewayError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'AiGatewayError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface AiTokenUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface AiGatewayUsageSnapshot {
  dateKey: string;
  dailyBudget: number;
  tokensUsedToday: number;
  tokensRemaining: number;
  totalCalls: number;
  cacheHits: number;
  cacheMisses: number;
  fallbackCalls: number;
}

export interface StructuredGeminiRequest {
  systemInstruction: string;
  userPrompt: string;
  responseSchema: Schema;
  timeoutMs?: number;
  cacheKey?: string;
  cacheTtlMs?: number;
}

export interface StructuredGeminiResult {
  rawText: string;
  modelUsed: string;
  usage: AiTokenUsage;
  cached: boolean;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlLruCache<T> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;

  constructor(maxEntries = 150, defaultTtlMs = 10 * 60 * 1000) {
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs?: number): void {
    const effectiveTtl = ttlMs ?? this.defaultTtlMs;
    if (this.store.has(key)) {
      this.store.delete(key);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + effectiveTtl,
    });
    if (this.store.size > this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

const responseCache = new TtlLruCache<{ rawText: string; modelUsed: string }>(
  150,
  10 * 60 * 1000,
);

let sharedClient: GoogleGenAI | null = null;
let sharedClientKey: string | null = null;

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getConfiguredDailyBudget(): number {
  const raw = process.env.AI_DAILY_TOKEN_BUDGET;
  if (!raw) {
    return DEFAULT_DAILY_TOKEN_BUDGET;
  }
  const parsed = Number(raw);
  if (Number.isFinite(parsed) && parsed >= 1_000) {
    return Math.floor(parsed);
  }
  return DEFAULT_DAILY_TOKEN_BUDGET;
}

const usageState = {
  dateKey: todayDateKey(),
  tokensUsedToday: 0,
  totalCalls: 0,
  cacheHits: 0,
  cacheMisses: 0,
  fallbackCalls: 0,
};

function rotateDayIfNeeded(): void {
  const current = todayDateKey();
  if (usageState.dateKey !== current) {
    usageState.dateKey = current;
    usageState.tokensUsedToday = 0;
    usageState.totalCalls = 0;
    usageState.cacheHits = 0;
    usageState.cacheMisses = 0;
    usageState.fallbackCalls = 0;
  }
}

export function isGeminiApiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function computeDeterministicCacheKey(
  namespace: string,
  payload: unknown,
): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
  return `${namespace}:${hash}`;
}

export function getAiGatewayUsageSnapshot(): AiGatewayUsageSnapshot {
  rotateDayIfNeeded();
  const dailyBudget = getConfiguredDailyBudget();
  return {
    dateKey: usageState.dateKey,
    dailyBudget,
    tokensUsedToday: usageState.tokensUsedToday,
    tokensRemaining: Math.max(0, dailyBudget - usageState.tokensUsedToday),
    totalCalls: usageState.totalCalls,
    cacheHits: usageState.cacheHits,
    cacheMisses: usageState.cacheMisses,
    fallbackCalls: usageState.fallbackCalls,
  };
}

export function recordTokenUsage(tokens: number): void {
  rotateDayIfNeeded();
  if (Number.isFinite(tokens) && tokens > 0) {
    usageState.tokensUsedToday += Math.round(tokens);
  }
}

export function assertWithinTokenBudget(): void {
  rotateDayIfNeeded();
  const budget = getConfiguredDailyBudget();
  if (usageState.tokensUsedToday >= budget) {
    throw new AiGatewayError(
      'LearnMate has reached its daily AI token budget. Please try again after the budget resets.',
      429,
      'AI_TOKEN_BUDGET_EXCEEDED',
    );
  }
}

export function resetAiGatewayForTesting(): void {
  responseCache.clear();
  usageState.dateKey = todayDateKey();
  usageState.tokensUsedToday = 0;
  usageState.totalCalls = 0;
  usageState.cacheHits = 0;
  usageState.cacheMisses = 0;
  usageState.fallbackCalls = 0;
}

function getOrCreateGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiGatewayError(
      'The AI service is not configured yet because GEMINI_API_KEY is not set on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      503,
      'API_KEY_MISSING',
    );
  }

  if (!sharedClient || sharedClientKey !== apiKey) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    sharedClientKey = apiKey;
  }
  return sharedClient;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new AiGatewayError(
              'The AI service took too long to respond. Please try again.',
              504,
              'REQUEST_TIMEOUT',
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function extractHttpStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    const rec = error as Record<string, unknown>;
    if (typeof rec.status === 'number') return rec.status;
    if (typeof rec.statusCode === 'number') return rec.statusCode;
    if (typeof rec.code === 'number') return rec.code;
  }
  return undefined;
}

function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? '');
}

export async function generateStructuredJsonWithGateway(
  request: StructuredGeminiRequest,
): Promise<StructuredGeminiResult> {
  rotateDayIfNeeded();

  if (request.cacheKey) {
    const cached = responseCache.get(request.cacheKey);
    if (cached) {
      usageState.cacheHits += 1;
      return {
        rawText: cached.rawText,
        modelUsed: cached.modelUsed,
        usage: { promptTokens: 0, outputTokens: 0, totalTokens: 0 },
        cached: true,
      };
    }
    usageState.cacheMisses += 1;
  }

  assertWithinTokenBudget();

  const ai = getOrCreateGeminiClient();
  const timeoutMs = request.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  const modelsToTry = [PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL];
  let lastError: unknown = null;

  for (let modelIndex = 0; modelIndex < modelsToTry.length; modelIndex++) {
    const model = modelsToTry[modelIndex];
    const maxAttempts = 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const config: Record<string, unknown> = {
          systemInstruction: request.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: request.responseSchema,
        };

        // Only pass ThinkingLevel.LOW on gemini-4-hydrogen; never pass deprecated sampling params
        if (model === PRIMARY_GEMINI_MODEL) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }

        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: request.userPrompt,
            config,
          }),
          timeoutMs,
        );

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new AiGatewayError(
            'The AI service returned an empty response. Please try again.',
            502,
            'EMPTY_MODEL_RESPONSE',
          );
        }

        const meta = response.usageMetadata;
        const promptTokens = Number(meta?.promptTokenCount ?? 0);
        const outputTokens = Number(meta?.candidatesTokenCount ?? 0);
        const totalTokens = Number(
          meta?.totalTokenCount ?? promptTokens + outputTokens,
        );

        usageState.totalCalls += 1;
        if (modelIndex > 0) {
          usageState.fallbackCalls += 1;
        }
        recordTokenUsage(totalTokens);

        if (request.cacheKey) {
          responseCache.set(
            request.cacheKey,
            { rawText, modelUsed: model },
            request.cacheTtlMs,
          );
        }

        return {
          rawText,
          modelUsed: model,
          usage: {
            promptTokens,
            outputTokens,
            totalTokens,
          },
          cached: false,
        };
      } catch (error) {
        lastError = error;

        if (error instanceof AiGatewayError && error.code === 'REQUEST_TIMEOUT') {
          throw error;
        }

        const status = extractHttpStatus(error);
        const msg = extractErrorMessage(error);

        if (
          status === 404 ||
          msg.includes('not found') ||
          msg.includes('NOT_FOUND')
        ) {
          break;
        }

        if (
          status === 401 ||
          status === 403 ||
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED')
        ) {
          throw new AiGatewayError(
            'The Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
            502,
            'API_KEY_INVALID',
          );
        }

        const isTransient =
          status === 429 ||
          status === 500 ||
          status === 502 ||
          status === 503 ||
          status === 504;

        if (isTransient && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 350 * attempt));
          continue;
        }

        if (isTransient || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          break;
        }

        throw mapGatewayError(error);
      }
    }
  }

  throw mapGatewayError(lastError);
}

function mapGatewayError(error: unknown): AiGatewayError {
  if (error instanceof AiGatewayError) {
    return error;
  }

  const status = extractHttpStatus(error);
  const message = extractErrorMessage(error).toLowerCase();

  if (
    status === 429 ||
    message.includes('resource_exhausted') ||
    message.includes('quota')
  ) {
    return new AiGatewayError(
      'The AI service is temporarily rate-limited. Please wait a moment and try again.',
      429,
      'RATE_LIMITED',
    );
  }

  if (status === 404 || message.includes('not found')) {
    return new AiGatewayError(
      'No supported Gemini model was available for the configured API key.',
      502,
      'MODEL_UNAVAILABLE',
    );
  }

  if (
    message.includes('fetch failed') ||
    message.includes('enotfound') ||
    message.includes('econnrefused') ||
    message.includes('network')
  ) {
    return new AiGatewayError(
      'Could not reach the Gemini API service right now. Please try again shortly.',
      503,
      'NETWORK_ERROR',
    );
  }

  return new AiGatewayError(
    'The AI service could not complete this request right now. Please try again.',
    503,
    'AI_UNAVAILABLE',
  );
}
