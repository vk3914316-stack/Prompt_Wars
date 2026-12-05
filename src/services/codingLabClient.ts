import type {
  CodingExecutionResponse,
  CodingLabMode,
  CodingLanguage,
  CodingReviewResponse,
} from '../types/codingLab';

export class CodingLabClientError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'CodingLabClientError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function parseErrorResponse(
  response: Response,
  fallbackMessage: string,
): Promise<CodingLabClientError> {
  try {
    const data = (await response.json()) as { error?: string; code?: string };
    return new CodingLabClientError(
      data.error || fallbackMessage,
      response.status,
      data.code || 'REQUEST_FAILED',
    );
  } catch {
    return new CodingLabClientError(
      fallbackMessage,
      response.status,
      'REQUEST_FAILED',
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateExecutionResponse(
  raw: unknown,
): CodingExecutionResponse {
  if (
    !isRecord(raw) ||
    (raw.language !== 'java' && raw.language !== 'python') ||
    typeof raw.allPassed !== 'boolean' ||
    typeof raw.passedCount !== 'number' ||
    typeof raw.totalCount !== 'number' ||
    !Array.isArray(raw.visibleResults) ||
    !Array.isArray(raw.traceForOfficialProblem) ||
    typeof raw.timedOut !== 'boolean' ||
    typeof raw.infiniteLoopDetected !== 'boolean'
  ) {
    throw new CodingLabClientError(
      'Received an incomplete execution report from the evaluation server. Please try again.',
      502,
      'MALFORMED_EXECUTION_RESPONSE',
    );
  }
  return raw as unknown as CodingExecutionResponse;
}

export function validateReviewResponse(raw: unknown): CodingReviewResponse {
  if (!isRecord(raw) || !isRecord(raw.review)) {
    throw new CodingLabClientError(
      'Received an incomplete AI Code Review response. Please try again.',
      502,
      'MALFORMED_REVIEW_RESPONSE',
    );
  }
  const execution = validateExecutionResponse(raw.execution);
  const review = raw.review;
  if (
    !Array.isArray(review.whatIsCorrect) ||
    !Array.isArray(review.whatNeedsImprovement) ||
    typeof review.specificLineOrLogic !== 'string' ||
    typeof review.conceptualExplanation !== 'string' ||
    typeof review.nextStep !== 'string' ||
    typeof review.solutionIncluded !== 'boolean'
  ) {
    throw new CodingLabClientError(
      'AI Code Review payload did not match the expected structure. Please try again.',
      502,
      'MALFORMED_REVIEW_RESPONSE',
    );
  }

  return {
    execution,
    review: review as unknown as CodingReviewResponse['review'],
  };
}

export async function executeCodingLabCode(params: {
  language: CodingLanguage;
  mode: CodingLabMode;
  action: 'run' | 'submit';
  code: string;
  accessToken?: string | null;
}): Promise<
  CodingExecutionResponse & {
    persistence?: { saved: boolean; submissionId?: string; error?: string };
  }
> {
  const { accessToken, ...payload } = params;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'LearnMate',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch('/api/coding-lab/execute', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new CodingLabClientError(
      'Unable to connect to the LearnMate evaluation server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      'Unable to evaluate your code right now. Please try again.',
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new CodingLabClientError(
      'Received an unexpected response from the evaluation server.',
      response.status,
      'INVALID_SERVER_RESPONSE',
    );
  }

  const validated = validateExecutionResponse(data);
  const persistence =
    isRecord(data) && isRecord(data.persistence)
      ? (data.persistence as { saved: boolean; submissionId?: string; error?: string })
      : undefined;
  return persistence ? { ...validated, persistence } : validated;
}

export async function requestCodingLabReview(params: {
  language: CodingLanguage;
  mode: CodingLabMode;
  code: string;
  revealSolution?: boolean;
  accessToken?: string | null;
}): Promise<
  CodingReviewResponse & {
    persistence?: { saved: boolean; submissionId?: string; error?: string };
  }
> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'LearnMate',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch('/api/coding-lab/review', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        language: params.language,
        mode: params.mode,
        code: params.code,
        revealSolution: params.revealSolution === true,
      }),
    });
  } catch {
    throw new CodingLabClientError(
      'Unable to connect to the LearnMate AI Code Review service. Please check your connection and try again.',
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(
      response,
      'Unable to generate an AI Code Review right now. Please try again.',
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new CodingLabClientError(
      'Received an unexpected response from the AI Code Review service.',
      response.status,
      'INVALID_SERVER_RESPONSE',
    );
  }

  const validated = validateReviewResponse(data);
  const persistence =
    isRecord(data) && isRecord(data.persistence)
      ? (data.persistence as { saved: boolean; submissionId?: string; error?: string })
      : undefined;
  return persistence ? { ...validated, persistence } : validated;
}
