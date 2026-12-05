import type {
  PersistedCodingSubmission,
  PersistedLearnerProfile,
  PersistedPracticeSession,
  PersistedTopicMastery,
} from './learnerDomain';
import type { AssessmentLevel, TutorLanguage } from '../types/practice';

export class LearnerApiError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'LearnerApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface SupabaseAuthStatusResponse {
  supabaseAuthConfigured: boolean;
  supabaseDatabaseConfigured: boolean;
  missingVariables: string[];
}

export interface SupabaseUserInfo {
  id: string;
  email: string;
  displayName: string;
  emailConfirmed: boolean;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  supabaseConfigured: boolean;
  user: SupabaseUserInfo | null;
  accessToken: string | null;
}

export interface LearnerProgressApiResponse {
  profile: PersistedLearnerProfile;
  sessions: PersistedPracticeSession[];
  codingSubmissions: PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
}

export interface ConceptCheckApiResponse {
  topicId: string;
  subjectId: string;
  correctCount: number;
  totalCount: number;
  assessmentLevel: AssessmentLevel;
  missedMisconceptionTags: string[];
  updatedMastery: PersistedTopicMastery;
}

function buildHeaders(accessToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'LearnMate',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

async function parseJsonOrThrow<T>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const rec =
      typeof payload === 'object' && payload !== null
        ? (payload as Record<string, unknown>)
        : {};
    throw new LearnerApiError(
      typeof rec.error === 'string' && rec.error.trim().length > 0
        ? rec.error
        : fallbackMessage,
      response.status,
      typeof rec.code === 'string' ? rec.code : 'REQUEST_FAILED',
    );
  }

  return payload as T;
}

export async function fetchAuthStatus(): Promise<SupabaseAuthStatusResponse> {
  const res = await fetch('/api/auth/status', {
    method: 'GET',
    credentials: 'include',
  });
  return parseJsonOrThrow<SupabaseAuthStatusResponse>(
    res,
    'Unable to check authentication status.',
  );
}

export async function fetchRestoredSession(): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'include',
  });
  return parseJsonOrThrow<AuthSessionResponse>(
    res,
    'Unable to restore your session.',
  );
}

export async function signUpWithSupabaseApi(input: {
  email: string;
  password: string;
  displayName: string;
}): Promise<{
  user: SupabaseUserInfo;
  accessToken: string | null;
  needsEmailConfirmation: boolean;
}> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res, 'Unable to create your account right now.');
}

export async function loginWithSupabaseApi(input: {
  email: string;
  password: string;
}): Promise<{ user: SupabaseUserInfo; accessToken: string | null }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow(res, 'Unable to sign in right now.');
}

export async function logoutSupabaseApi(
  accessToken?: string | null,
): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(accessToken),
  });
}

export async function fetchLearnerProgressApi(
  accessToken?: string | null,
): Promise<LearnerProgressApiResponse> {
  const res = await fetch('/api/learner/progress', {
    method: 'GET',
    credentials: 'include',
    headers: buildHeaders(accessToken),
  });
  return parseJsonOrThrow<LearnerProgressApiResponse>(
    res,
    'Unable to load your saved progress right now.',
  );
}

export async function updateLearnerPreferencesApi(
  prefs: { preferredLanguage?: TutorLanguage; displayName?: string },
  accessToken?: string | null,
): Promise<{ profile: PersistedLearnerProfile }> {
  const res = await fetch('/api/learner/preferences', {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(accessToken),
    body: JSON.stringify(prefs),
  });
  return parseJsonOrThrow(res, 'Unable to save your preferences right now.');
}

export async function submitConceptCheckApi(
  input: { topicId: string; answers: Record<string, number> },
  accessToken?: string | null,
): Promise<ConceptCheckApiResponse> {
  const res = await fetch('/api/learner/concept-checks', {
    method: 'POST',
    credentials: 'include',
    headers: buildHeaders(accessToken),
    body: JSON.stringify(input),
  });
  return parseJsonOrThrow<ConceptCheckApiResponse>(
    res,
    'Unable to save your Concept Check result right now.',
  );
}
