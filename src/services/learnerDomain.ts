import type { AssessmentLevel, PracticeModeId, TutorLanguage } from '../types/practice';
import type { CodingLabMode, CodingLanguage } from '../types/codingLab';

// Blueprint-synchronized volumetric limits (matching firebase-blueprint.json verbatim)
export const BLUEPRINT_LIMITS = {
  MAX_ID_LENGTH: 128,
  MAX_SLUG_LENGTH: 64,
  MAX_DISPLAY_NAME_LENGTH: 120,
  MAX_EMAIL_LENGTH: 254,
  MAX_CODE_LENGTH: 8000,
  MAX_REVIEW_SUMMARY_LENGTH: 500,
  MAX_ARRAY_ITEMS: 10,
  MAX_ARRAY_ITEM_LENGTH: 80,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  DATE_PATTERN: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
} as const;

export interface PersistedLearnerProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: TutorLanguage;
  streakDays: number;
  lastActiveDate: string;
  totalSessions: number;
  totalCodingAttempts: number;
}

export interface PersistedPracticeSession {
  sessionId: string;
  userId: string;
  subjectId: string;
  topicId: string;
  mode: PracticeModeId;
  language: TutorLanguage;
  runNumber: number;
  turnsUsed: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  showSolutionUsed: boolean;
  assessmentLevel: AssessmentLevel;
  checkpointsMet: number;
  checkpointsTotal: number;
  detectedMisconceptionIds: string[];
  correctedMisconceptionIds: string[];
  status: 'completed';
  createdAtIso: string;
}

export interface PersistedCodingSubmission {
  submissionId: string;
  userId: string;
  topicId: string;
  language: CodingLanguage;
  mode: CodingLabMode;
  code: string;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  infiniteLoopDetected: boolean;
  hasAiReview: boolean;
  reviewSummary: string;
  createdAtIso: string;
}

export type MasteryLevel =
  | 'Not Started'
  | 'Getting Started'
  | 'Developing'
  | 'Demonstrated Understanding';

export interface PersistedTopicMastery {
  topicId: string;
  subjectId: string;
  userId: string;
  masteryScore: number;
  masteryLevel: MasteryLevel;
  sessionsCompleted: number;
  codingPassed: boolean;
  activeMisconceptions: string[];
  nextReviewAt: string;
  reviewIntervalDays: number;
}

export interface LearnerWorkspaceSnapshot {
  profile: PersistedLearnerProfile | null;
  sessions: PersistedPracticeSession[];
  codingSubmissions: PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
}

export function formatIsoDate(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const safeDays = Math.max(1, Math.min(60, Math.round(days)));
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return formatIsoDate(new Date(Date.now() + safeDays * 86_400_000));
  }
  parsed.setUTCDate(parsed.getUTCDate() + safeDays);
  return formatIsoDate(parsed);
}

export function computeUpdatedStreak(
  previousStreak: number,
  lastActiveDate: string | null,
  todayIso: string,
): number {
  if (!lastActiveDate) {
    return 1;
  }
  if (lastActiveDate === todayIso) {
    return Math.max(1, previousStreak);
  }
  const prevMs = Date.parse(`${lastActiveDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(todayMs)) {
    return 1;
  }
  const diffDays = Math.round((todayMs - prevMs) / 86_400_000);
  if (diffDays === 1) {
    return Math.min(10_000, Math.max(1, previousStreak) + 1);
  }
  return 1;
}

export function computeNextSpacedRepetition(
  assessmentLevel: AssessmentLevel,
  previousIntervalDays: number,
  todayIso: string,
): { reviewIntervalDays: number; nextReviewAt: string } {
  const current = Math.max(1, Math.min(60, Math.round(previousIntervalDays || 1)));
  let nextInterval: number;
  if (assessmentLevel === 'Demonstrated Understanding') {
    nextInterval = Math.min(30, current <= 1 ? 3 : Math.round(current * 2));
  } else if (assessmentLevel === 'Developing') {
    nextInterval = Math.min(14, Math.max(2, Math.round(current * 1.4)));
  } else {
    nextInterval = 1;
  }
  return {
    reviewIntervalDays: nextInterval,
    nextReviewAt: addDaysToIsoDate(todayIso, nextInterval),
  };
}

export function computeMasteryScore(params: {
  previousScore: number;
  assessmentLevel?: AssessmentLevel;
  checkpointsMet?: number;
  checkpointsTotal?: number;
  codingPassed?: boolean;
}): { masteryScore: number; masteryLevel: MasteryLevel } {
  let score = Math.max(0, Math.min(100, Math.round(params.previousScore)));

  if (params.assessmentLevel) {
    const ratio =
      params.checkpointsTotal && params.checkpointsTotal > 0
        ? (params.checkpointsMet ?? 0) / params.checkpointsTotal
        : 0;
    const sessionScore =
      params.assessmentLevel === 'Demonstrated Understanding'
        ? Math.max(85, Math.round(80 + ratio * 20))
        : params.assessmentLevel === 'Developing'
          ? Math.max(60, Math.round(55 + ratio * 25))
          : Math.max(25, Math.round(20 + ratio * 30));

    score =
      score === 0
        ? sessionScore
        : Math.min(100, Math.round(score * 0.45 + sessionScore * 0.55));
  }

  if (params.codingPassed) {
    score = Math.min(100, Math.max(score, 75) + (score < 90 ? 10 : 5));
  }

  let masteryLevel: MasteryLevel;
  if (score >= 85) {
    masteryLevel = 'Demonstrated Understanding';
  } else if (score >= 55) {
    masteryLevel = 'Developing';
  } else if (score > 0) {
    masteryLevel = 'Getting Started';
  } else {
    masteryLevel = 'Not Started';
  }

  return { masteryScore: Math.max(0, Math.min(100, score)), masteryLevel };
}

export function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_LIMITS.MAX_ID_LENGTH);
  if (cleaned.length > 0 && BLUEPRINT_LIMITS.ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

export function sanitizeSlug(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, BLUEPRINT_LIMITS.MAX_SLUG_LENGTH);
  return cleaned.length > 0 && BLUEPRINT_LIMITS.SLUG_PATTERN.test(cleaned)
    ? cleaned
    : fallback;
}

export function sanitizeBoundedStringArray(items: readonly string[]): string[] {
  const unique = Array.from(
    new Set(
      items
        .map((item) => item.trim().slice(0, BLUEPRINT_LIMITS.MAX_ARRAY_ITEM_LENGTH))
        .filter((item) => item.length > 0),
    ),
  );
  return unique.slice(0, BLUEPRINT_LIMITS.MAX_ARRAY_ITEMS);
}
