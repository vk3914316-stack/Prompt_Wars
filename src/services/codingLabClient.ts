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

export async function executeCodingLabCode(params: {
  language: CodingLanguage;
  mode: CodingLabMode;
  action: 'run' | 'submit';
  code: string;
}): Promise<CodingExecutionResponse> {
  let response: Response;
  try {
    response = await fetch('/api/coding-lab/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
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

  return (await response.json()) as CodingExecutionResponse;
}

export async function requestCodingLabReview(params: {
  language: CodingLanguage;
  mode: CodingLabMode;
  code: string;
  revealSolution?: boolean;
}): Promise<CodingReviewResponse> {
  let response: Response;
  try {
    response = await fetch('/api/coding-lab/review', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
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

  return (await response.json()) as CodingReviewResponse;
}
