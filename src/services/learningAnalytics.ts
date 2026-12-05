import { CURRICULUM_TOPICS, type CurriculumTopic } from '../data/curriculumCatalog';
import {
  formatIsoDate,
  type MasteryLevel,
  type PersistedCodingSubmission,
  type PersistedLearnerProfile,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
} from './learnerDomain';

export interface TopicPerformanceRow {
  topicId: string;
  title: string;
  subjectLabel: string;
  masteryScore: number;
  masteryLevel: MasteryLevel;
  sessionsCompleted: number;
  codingPassed: boolean;
  nextReviewAt: string | null;
  isDueForReview: boolean;
  activeMisconceptions: string[];
}

export interface AccuracyTrendPoint {
  sessionId: string;
  topicId: string;
  mode: string;
  assessmentLevel: string;
  accuracyPercent: number;
  hintsUsed: number;
  dateLabel: string;
}

export interface PersonalizedRecommendation {
  id: string;
  title: string;
  rationale: string;
  actionLabel: string;
  target: 'visualizer' | 'practice' | 'coding-lab' | 'topic';
  topicId?: string;
}

export interface LearnerAnalyticsSummary {
  overallMasteryPercent: number;
  topicsStarted: number;
  totalTopics: number;
  completedSessionsCount: number;
  codingAttemptsCount: number;
  codingPassedCount: number;
  streakDays: number;
  averageAccuracyPercent: number | null;
  topicRows: TopicPerformanceRow[];
  accuracyTrend: AccuracyTrendPoint[];
  weakConcepts: { id: string; label: string; count: number }[];
  recommendations: PersonalizedRecommendation[];
}

const MISCONCEPTION_LABELS: Record<string, string> = {
  unsorted_array: 'Why Binary Search requires a sorted array',
  unsorted_array_assumption: 'Why Binary Search requires a sorted array',
  index_value_confusion: 'Separating array values from zero-based indices',
  value_vs_index_confusion: 'Separating array values from zero-based indices',
  midpoint_calculation: 'Integer midpoint calculation (floor((low + high) / 2))',
  incorrect_midpoint_formula: 'Integer midpoint calculation (floor((low + high) / 2))',
  wrong_boundary_direction: 'Choosing which half to eliminate after comparing arr[mid]',
  missing_plus_minus_one: 'Excluding mid via mid + 1 / mid - 1 to prevent infinite loops',
  boundary_includes_mid: 'Excluding mid via mid + 1 / mid - 1 to prevent infinite loops',
  range_elimination: 'Explaining why half of the remaining range is eliminated',
  missing_half_elimination: 'Explaining why half of the remaining range is eliminated',
  index_vs_count_confusion: 'Distinguishing target index from number of inspected elements',
  index_vs_inspected_count: 'Distinguishing target index from number of inspected elements',
  termination_condition: 'Termination when low > high confirms target absence',
  absent_target_termination: 'Termination when low > high confirms target absence',
};

export function formatMisconceptionLabel(id: string): string {
  if (MISCONCEPTION_LABELS[id]) {
    return MISCONCEPTION_LABELS[id];
  }
  return id
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildLearnerAnalyticsSummary(params: {
  profile: PersistedLearnerProfile | null;
  sessions: readonly PersistedPracticeSession[];
  codingSubmissions: readonly PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
  todayIso?: string;
  topics?: readonly CurriculumTopic[];
}): LearnerAnalyticsSummary {
  const todayIso = params.todayIso ?? formatIsoDate();
  const topics = params.topics ?? CURRICULUM_TOPICS;

  const topicRows: TopicPerformanceRow[] = topics.map((topic) => {
    const mastery = params.topicMastery[topic.id];
    const nextReviewAt = mastery?.nextReviewAt ?? null;
    const isDueForReview = Boolean(
      mastery && mastery.sessionsCompleted > 0 && nextReviewAt && nextReviewAt <= todayIso,
    );
    return {
      topicId: topic.id,
      title: topic.title,
      subjectLabel: topic.subjectLabel,
      masteryScore: mastery?.masteryScore ?? 0,
      masteryLevel: mastery?.masteryLevel ?? 'Not Started',
      sessionsCompleted: mastery?.sessionsCompleted ?? 0,
      codingPassed: mastery?.codingPassed ?? false,
      nextReviewAt,
      isDueForReview,
      activeMisconceptions: mastery?.activeMisconceptions ?? [],
    };
  });

  const startedRows = topicRows.filter(
    (row) => row.sessionsCompleted > 0 || row.codingPassed || row.masteryScore > 0,
  );
  const overallMasteryPercent =
    startedRows.length > 0
      ? Math.round(
          startedRows.reduce((sum, row) => sum + row.masteryScore, 0) /
            startedRows.length,
        )
      : 0;

  const accuracyTrend: AccuracyTrendPoint[] = [...params.sessions]
    .slice(0, 8)
    .reverse()
    .map((session) => {
      const ratio =
        session.checkpointsTotal > 0
          ? Math.round((session.checkpointsMet / session.checkpointsTotal) * 100)
          : 0;
      const dateLabel = session.createdAtIso.slice(0, 10);
      return {
        sessionId: session.sessionId,
        topicId: session.topicId,
        mode: session.mode,
        assessmentLevel: session.assessmentLevel,
        accuracyPercent: Math.max(0, Math.min(100, ratio)),
        hintsUsed: session.hintsUsed,
        dateLabel,
      };
    });

  const averageAccuracyPercent =
    accuracyTrend.length > 0
      ? Math.round(
          accuracyTrend.reduce((sum, p) => sum + p.accuracyPercent, 0) /
            accuracyTrend.length,
        )
      : null;

  const misconceptionCounts = new Map<string, number>();
  for (const row of topicRows) {
    for (const id of row.activeMisconceptions) {
      misconceptionCounts.set(id, (misconceptionCounts.get(id) ?? 0) + 1);
    }
  }
  for (const session of params.sessions.slice(0, 10)) {
    for (const id of session.detectedMisconceptionIds) {
      if (!session.correctedMisconceptionIds.includes(id)) {
        misconceptionCounts.set(id, (misconceptionCounts.get(id) ?? 0) + 1);
      }
    }
  }

  const weakConcepts = Array.from(misconceptionCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([id, count]) => ({
      id,
      label: formatMisconceptionLabel(id),
      count,
    }));

  const recommendations: PersonalizedRecommendation[] = [];

  if (weakConcepts.length > 0) {
    const primaryWeak = weakConcepts[0];
    recommendations.push({
      id: `rec-weak-${primaryWeak.id}`,
      title: `Strengthen: ${primaryWeak.label}`,
      rationale:
        'Recent practice flagged this concept. Step through the Binary Search Visualizer to inspect how low, mid, and high respond before retrying.',
      actionLabel: 'Open Visualizer',
      target: 'visualizer',
    });
  }

  const dueTopic = topicRows.find((row) => row.isDueForReview);
  if (dueTopic) {
    recommendations.push({
      id: `rec-spaced-${dueTopic.topicId}`,
      title: `Spaced review due: ${dueTopic.title}`,
      rationale: `Scheduled review date (${dueTopic.nextReviewAt}) has arrived. A short recall session locks in long-term retention.`,
      actionLabel:
        dueTopic.topicId === 'binary-search' ? 'Start Practice Run' : 'Open Concept Check',
      target: dueTopic.topicId === 'binary-search' ? 'practice' : 'topic',
      topicId: dueTopic.topicId,
    });
  }

  const binarySearchRow = topicRows.find((row) => row.topicId === 'binary-search');
  if (binarySearchRow && binarySearchRow.sessionsCompleted === 0) {
    recommendations.push({
      id: 'rec-start-binary-search',
      title: 'Complete your first guided Binary Search trace',
      rationale:
        'Start with the 3-turn Socratic practice workspace to benchmark your understanding with deterministic checkpoint evidence.',
      actionLabel: 'Open Practice Workspace',
      target: 'practice',
    });
  } else if (binarySearchRow && !binarySearchRow.codingPassed) {
    recommendations.push({
      id: 'rec-coding-lab',
      title: 'Verify your Binary Search implementation in code',
      rationale:
        'Translate your conceptual trace into Java or Python and pass all 6 visible and hidden edge-case tests.',
      actionLabel: 'Open Coding Lab',
      target: 'coding-lab',
    });
  }

  const nextUnstartedTopic = topicRows.find(
    (row) => row.topicId !== 'binary-search' && row.sessionsCompleted === 0,
  );
  if (nextUnstartedTopic && recommendations.length < 3) {
    recommendations.push({
      id: `rec-explore-${nextUnstartedTopic.topicId}`,
      title: `Explore next module: ${nextUnstartedTopic.title}`,
      rationale:
        'Expand into the multi-subject curriculum with a focused Concept Card and 3-question conceptual check.',
      actionLabel: 'Open Concept Card',
      target: 'topic',
      topicId: nextUnstartedTopic.topicId,
    });
  }

  const codingPassedCount = params.codingSubmissions.filter(
    (sub) => sub.allPassed,
  ).length;

  return {
    overallMasteryPercent,
    topicsStarted: startedRows.length,
    totalTopics: topics.length,
    completedSessionsCount: Math.max(
      params.profile?.totalSessions ?? 0,
      params.sessions.length,
    ),
    codingAttemptsCount: Math.max(
      params.profile?.totalCodingAttempts ?? 0,
      params.codingSubmissions.length,
    ),
    codingPassedCount,
    streakDays: params.profile?.streakDays ?? (startedRows.length > 0 ? 1 : 0),
    averageAccuracyPercent,
    topicRows,
    accuracyTrend,
    weakConcepts,
    recommendations: recommendations.slice(0, 3),
  };
}
