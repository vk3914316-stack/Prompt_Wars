import type {
  PracticeModeId,
  TutorApiResponse,
  TutorLanguage,
} from '../types/practice';

export class TutorClientError extends Error {
  code: string;
  statusCode: number;

  constructor(message: string, code: string, statusCode: number) {
    super(message);
    this.name = 'TutorClientError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface SendTutorRequestParams {
  runId: string;
  runNumber: number;
  mode?: PracticeModeId;
  language?: TutorLanguage;
  action: 'submit' | 'show_solution';
  learnerMessage?: string;
  accessToken?: string | null;
}

export async function requestTutorTurn(
  params: SendTutorRequestParams,
): Promise<TutorApiResponse & { persistence?: { saved: boolean; runUuid?: string; error?: string } }> {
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
    response = await fetch('/api/tutor', {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
    });
  } catch {
    throw new TutorClientError(
      'Unable to reach the LearnMate tutoring server. Please check your connection and try again.',
      'NETWORK_ERROR',
      0,
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new TutorClientError(
      'Received an unexpected response from the tutoring server. Please try again.',
      'INVALID_SERVER_RESPONSE',
      response.status,
    );
  }

  if (!response.ok) {
    const errRecord =
      typeof data === 'object' && data !== null
        ? (data as Record<string, unknown>)
        : {};
    const message =
      typeof errRecord.error === 'string' && errRecord.error.trim().length > 0
        ? errRecord.error
        : 'The AI tutor could not respond right now. Please try again.';
    const code =
      typeof errRecord.code === 'string' ? errRecord.code : 'REQUEST_FAILED';

    throw new TutorClientError(message, code, response.status);
  }

  const VALID_STATUSES = new Set([
    'correct',
    'incorrect',
    'partial',
    'clarification',
    'hint',
    'off_topic',
    'solution',
  ]);

  const record =
    typeof data === 'object' && data !== null && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;

  if (
    !record ||
    typeof record.status !== 'string' ||
    !VALID_STATUSES.has(record.status) ||
    typeof record.message !== 'string' ||
    record.message.trim().length === 0 ||
    typeof record.turnNumber !== 'number' ||
    typeof record.runCompleted !== 'boolean' ||
    typeof record.hintsUsed !== 'number' ||
    (record.hintLevel !== 0 && record.hintLevel !== 1 && record.hintLevel !== 2)
  ) {
    throw new TutorClientError(
      'The tutoring response was incomplete or invalid. Please try again.',
      'MALFORMED_RESPONSE',
      502,
    );
  }

  return data as TutorApiResponse;
}
