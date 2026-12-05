import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getSupabaseAdminClient,
  isSupabaseDatabaseConfigured,
  type VerifiedAuthUser,
} from './supabaseClient.ts';
import {
  BLUEPRINT_LIMITS,
  addDaysToIsoDate,
  computeMasteryScore,
  computeNextSpacedRepetition,
  computeUpdatedStreak,
  formatIsoDate,
  sanitizeBoundedStringArray,
  sanitizeId,
  sanitizeSlug,
  type MasteryLevel,
  type PersistedCodingSubmission,
  type PersistedLearnerProfile,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
} from '../src/services/learnerDomain.ts';
import { getTopicById } from '../src/data/curriculumCatalog.ts';
import type {
  AssessmentLevel,
  PracticeModeId,
  RunAssessment,
  TutorApiResponse,
  TutorLanguage,
} from '../src/types/practice.ts';
import type {
  CodeReviewFeedback,
  CodingExecutionResponse,
  CodingLabMode,
  CodingLanguage,
} from '../src/types/codingLab.ts';

export class DatabaseServiceError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode: number, code: string) {
    super(message);
    this.name = 'DatabaseServiceError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface PersistedPracticeTurn {
  id: string;
  turnNumber: number;
  action: 'submit' | 'show_solution';
  learnerMessage: string;
  tutorMessage: string;
  tutorStatus: string;
  hintLevel: number;
  missingConcepts: string[];
  detectedMisconceptions: unknown[];
  correctedMisconceptions: unknown[];
  modelUsed: string;
  createdAtIso: string;
}

export interface PersistedPracticeRunDetail {
  id: string;
  clientRunId: string;
  userId: string;
  moduleSlug: string;
  subjectSlug: string;
  runNumber: number;
  mode: PracticeModeId | 'concept_check';
  language: TutorLanguage;
  status: 'in_progress' | 'completed';
  turnsUsed: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  showSolutionUsed: boolean;
  finalOutcome: string | null;
  createdAtIso: string;
  completedAtIso: string | null;
  turns: PersistedPracticeTurn[];
  assessment: {
    level: AssessmentLevel;
    explanation: string;
    checkpointsMet: number;
    checkpointsTotal: number;
    detectedMisconceptionIds: string[];
    correctedMisconceptionIds: string[];
  } | null;
}

export interface PersistedCheckpointMasteryRow {
  moduleSlug: string;
  checkpointKey: string;
  masteryScore: number;
  masteryLevel: MasteryLevel;
  attemptsCount: number;
  sessionsCompleted: number;
  codingPassed: boolean;
  nextReviewAt: string;
}

export interface LearnerProgressBundle {
  profile: PersistedLearnerProfile;
  sessions: PersistedPracticeSession[];
  codingSubmissions: PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
  checkpointMastery: PersistedCheckpointMasteryRow[];
  recentPracticeRuns: PersistedPracticeRunDetail[];
}

export interface AuthoritativePracticeTurnWrite {
  moduleSlug?: string;
  clientRunId: string;
  action: 'submit' | 'show_solution';
  learnerMessage: string;
  tutorResponse: TutorApiResponse;
}

export interface AuthoritativeCodingWrite {
  moduleSlug?: string;
  language: CodingLanguage;
  mode: CodingLabMode;
  action: 'run' | 'submit' | 'review';
  code: string;
  execution: CodingExecutionResponse;
  review?: CodeReviewFeedback;
}

export interface AuthoritativeConceptCheckResult {
  topicId: string;
  subjectId: string;
  correctCount: number;
  totalCount: number;
  assessmentLevel: AssessmentLevel;
  missedMisconceptionTags: string[];
  updatedMastery: PersistedTopicMastery;
}

export interface LearnerRepository {
  isConfigured(): boolean;
  ensureLearnerProfile(
    user: VerifiedAuthUser,
    preferredLanguage?: TutorLanguage,
  ): Promise<PersistedLearnerProfile>;
  getLearnerProgress(user: VerifiedAuthUser): Promise<LearnerProgressBundle>;
  getPracticeRunDetail(
    userId: string,
    runIdOrClientId: string,
  ): Promise<PersistedPracticeRunDetail | null>;
  savePracticeTurnAuthoritative(
    user: VerifiedAuthUser,
    input: AuthoritativePracticeTurnWrite,
  ): Promise<{ runUuid: string }>;
  saveCodingSubmissionAuthoritative(
    user: VerifiedAuthUser,
    input: AuthoritativeCodingWrite,
  ): Promise<{ submissionId: string }>;
  gradeAndSaveConceptCheckAuthoritative(
    user: VerifiedAuthUser,
    input: { topicId: string; answers: Record<string, number> },
  ): Promise<AuthoritativeConceptCheckResult>;
  updateLearnerPreferences(
    user: VerifiedAuthUser,
    prefs: { preferredLanguage?: TutorLanguage; displayName?: string },
  ): Promise<PersistedLearnerProfile>;
}

function extractMisconceptionIds(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const ids: string[] = [];
  for (const item of items) {
    if (typeof item === 'string') {
      ids.push(item);
    } else if (
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      typeof (item as { id?: unknown }).id === 'string'
    ) {
      ids.push((item as { id: string }).id);
    }
  }
  return sanitizeBoundedStringArray(ids);
}

function summarizeAssessmentForRpc(assessment: RunAssessment | undefined) {
  if (!assessment) return null;
  const checkpointsMet = assessment.understood.length;
  const checkpointsTotal = Math.max(
    1,
    assessment.understood.length + assessment.needsImprovement.length,
  );
  return {
    level: assessment.level,
    explanation: assessment.explanation,
    checkpointsMet,
    checkpointsTotal,
    understood: assessment.understood,
    needsImprovement: assessment.needsImprovement,
    detectedMisconceptions: assessment.detectedMisconceptions ?? [],
    correctedMisconceptions: assessment.correctedMisconceptions ?? [],
    recommendation: assessment.recommendation,
  };
}

export function createSupabaseLearnerRepository(
  clientProvider: () => SupabaseClient | null = getSupabaseAdminClient,
): LearnerRepository {
  const requireDb = (): SupabaseClient => {
    const client = clientProvider();
    if (!client) {
      throw new DatabaseServiceError(
        'Persistent PostgreSQL storage is not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server.',
        503,
        'DB_NOT_CONFIGURED',
      );
    }
    return client;
  };

  async function loadModuleMetaBySlug(
    db: SupabaseClient,
    slug: string,
  ): Promise<{ id: string; slug: string; subjectSlug: string }> {
    const safeSlug = sanitizeSlug(slug, 'binary-search');
    const { data, error } = await db
      .from('modules')
      .select('id, slug, subjects!inner(slug)')
      .eq('slug', safeSlug)
      .maybeSingle();

    if (error) {
      throw new DatabaseServiceError(
        'Unable to read curriculum metadata from the database.',
        503,
        'DB_UNAVAILABLE',
      );
    }
    if (!data) {
      throw new DatabaseServiceError(
        `Curriculum module "${safeSlug}" was not found. Ensure migrations 0001–0003 have been applied.`,
        404,
        'MODULE_NOT_FOUND',
      );
    }

    const subjRaw = (data as { subjects?: { slug?: string } | { slug?: string }[] }).subjects;
    const subjectSlug = Array.isArray(subjRaw)
      ? subjRaw[0]?.slug ?? 'algorithms'
      : subjRaw?.slug ?? 'algorithms';

    return {
      id: String(data.id),
      slug: String(data.slug),
      subjectSlug,
    };
  }

  async function ensureLearnerProfile(
    user: VerifiedAuthUser,
    preferredLanguage: TutorLanguage = 'en',
  ): Promise<PersistedLearnerProfile> {
    const db = requireDb();
    const todayIso = formatIsoDate();
    const safeName = (user.displayName?.trim() || user.email.split('@')[0] || 'Learner').slice(
      0,
      BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH,
    );
    const safeEmail = user.email.trim().toLowerCase().slice(0, BLUEPRINT_LIMITS.MAX_EMAIL_LENGTH);

    const { data: existing, error: readErr } = await db
      .from('learner_profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (readErr) {
      throw new DatabaseServiceError(
        'Unable to load your learner profile from the database.',
        503,
        'DB_UNAVAILABLE',
      );
    }

    if (!existing) {
      const { data: inserted, error: insertErr } = await db
        .from('learner_profiles')
        .insert({
          id: user.id,
          display_name: safeName,
          email: safeEmail,
          preferred_language: preferredLanguage,
          streak_days: 1,
          last_active_date: todayIso,
          total_sessions: 0,
          total_coding_attempts: 0,
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        throw new DatabaseServiceError(
          'Unable to create your learner profile right now.',
          503,
          'DB_UNAVAILABLE',
        );
      }

      return {
        uid: String(inserted.id),
        displayName: String(inserted.display_name),
        email: String(inserted.email),
        preferredLanguage: inserted.preferred_language === 'hi' ? 'hi' : 'en',
        streakDays: Number(inserted.streak_days ?? 1),
        lastActiveDate: String(inserted.last_active_date ?? todayIso),
        totalSessions: Number(inserted.total_sessions ?? 0),
        totalCodingAttempts: Number(inserted.total_coding_attempts ?? 0),
      };
    }

    const nextStreak = computeUpdatedStreak(
      Number(existing.streak_days ?? 1),
      typeof existing.last_active_date === 'string' ? existing.last_active_date : null,
      todayIso,
    );

    if (existing.last_active_date !== todayIso) {
      await db
        .from('learner_profiles')
        .update({
          streak_days: nextStreak,
          last_active_date: todayIso,
        })
        .eq('id', user.id);
    }

    return {
      uid: String(existing.id),
      displayName: String(existing.display_name),
      email: String(existing.email),
      preferredLanguage: existing.preferred_language === 'hi' ? 'hi' : 'en',
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalSessions: Number(existing.total_sessions ?? 0),
      totalCodingAttempts: Number(existing.total_coding_attempts ?? 0),
    };
  }

  async function getLearnerProgress(
    user: VerifiedAuthUser,
  ): Promise<LearnerProgressBundle> {
    const db = requireDb();
    const profile = await ensureLearnerProfile(user);

    const [runsRes, submissionsRes, masteryRes] = await Promise.all([
      db
        .from('practice_runs')
        .select(
          'id, client_run_id, user_id, run_number, mode, language, status, turns_used, hints_used, clarification_used, show_solution_used, final_outcome, created_at, completed_at, modules!inner(slug, subjects!inner(slug)), practice_turns(id, turn_number, action, learner_message, tutor_message, tutor_status, hint_level, missing_concepts, detected_misconceptions, corrected_misconceptions, model_used, created_at), run_assessments(assessment_level, explanation, checkpoints_met, checkpoints_total, detected_misconceptions, corrected_misconceptions)',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(25),
      db
        .from('code_submissions')
        .select(
          'id, user_id, language, mode, code, passed_count, total_count, all_passed, infinite_loop_detected, has_ai_review, review_summary, created_at, modules!inner(slug)',
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(25),
      db
        .from('learner_checkpoint_mastery')
        .select(
          'checkpoint_key, mastery_score, mastery_level, attempts_count, sessions_completed, coding_passed, active_misconceptions, next_review_at, review_interval_days, modules!inner(slug, subjects!inner(slug))',
        )
        .eq('user_id', user.id)
        .limit(100),
    ]);

    if (runsRes.error || submissionsRes.error || masteryRes.error) {
      throw new DatabaseServiceError(
        'Unable to load your saved learning history right now. Please try again.',
        503,
        'DB_UNAVAILABLE',
      );
    }

    const recentPracticeRuns: PersistedPracticeRunDetail[] = [];
    const sessions: PersistedPracticeSession[] = [];

    for (const row of runsRes.data ?? []) {
      const modRaw = (row as Record<string, unknown>).modules as
        | { slug?: string; subjects?: { slug?: string } | { slug?: string }[] }
        | undefined;
      const moduleSlug = modRaw?.slug ?? 'binary-search';
      const subjRaw = modRaw?.subjects;
      const subjectSlug = Array.isArray(subjRaw)
        ? subjRaw[0]?.slug ?? 'algorithms'
        : subjRaw?.slug ?? 'algorithms';

      const assessmentRaw = (row as Record<string, unknown>).run_assessments;
      const assessmentObj = Array.isArray(assessmentRaw)
        ? assessmentRaw[0]
        : assessmentRaw;

      const turnsRaw = Array.isArray((row as Record<string, unknown>).practice_turns)
        ? ((row as Record<string, unknown>).practice_turns as Record<string, unknown>[])
        : [];

      const turns: PersistedPracticeTurn[] = turnsRaw
        .map((t) => ({
          id: String(t.id),
          turnNumber: Number(t.turn_number ?? 1),
          action: (t.action === 'show_solution' ? 'show_solution' : 'submit') as
            | 'submit'
            | 'show_solution',
          learnerMessage: String(t.learner_message ?? ''),
          tutorMessage: String(t.tutor_message ?? ''),
          tutorStatus: String(t.tutor_status ?? 'hint'),
          hintLevel: Number(t.hint_level ?? 0),
          missingConcepts: Array.isArray(t.missing_concepts)
            ? (t.missing_concepts as string[])
            : [],
          detectedMisconceptions: Array.isArray(t.detected_misconceptions)
            ? t.detected_misconceptions
            : [],
          correctedMisconceptions: Array.isArray(t.corrected_misconceptions)
            ? t.corrected_misconceptions
            : [],
          modelUsed: String(t.model_used ?? 'gemini'),
          createdAtIso: String(t.created_at ?? new Date().toISOString()),
        }))
        .sort((a, b) => a.turnNumber - b.turnNumber);

      const parsedAssessment =
        assessmentObj && typeof assessmentObj === 'object'
          ? {
              level: String(
                (assessmentObj as Record<string, unknown>).assessment_level ??
                  'Getting Started',
              ) as AssessmentLevel,
              explanation: String(
                (assessmentObj as Record<string, unknown>).explanation ?? '',
              ),
              checkpointsMet: Number(
                (assessmentObj as Record<string, unknown>).checkpoints_met ?? 0,
              ),
              checkpointsTotal: Number(
                (assessmentObj as Record<string, unknown>).checkpoints_total ?? 1,
              ),
              detectedMisconceptionIds: extractMisconceptionIds(
                (assessmentObj as Record<string, unknown>).detected_misconceptions,
              ),
              correctedMisconceptionIds: extractMisconceptionIds(
                (assessmentObj as Record<string, unknown>).corrected_misconceptions,
              ),
            }
          : null;

      recentPracticeRuns.push({
        id: String(row.id),
        clientRunId: String(row.client_run_id),
        userId: String(row.user_id),
        moduleSlug,
        subjectSlug,
        runNumber: Number(row.run_number ?? 1),
        mode: String(row.mode ?? 'full_trace') as PracticeModeId | 'concept_check',
        language: row.language === 'hi' ? 'hi' : 'en',
        status: row.status === 'completed' ? 'completed' : 'in_progress',
        turnsUsed: Number(row.turns_used ?? 0),
        hintsUsed: Number(row.hints_used ?? 0),
        clarificationUsed: Boolean(row.clarification_used),
        showSolutionUsed: Boolean(row.show_solution_used),
        finalOutcome: typeof row.final_outcome === 'string' ? row.final_outcome : null,
        createdAtIso: String(row.created_at ?? new Date().toISOString()),
        completedAtIso: typeof row.completed_at === 'string' ? row.completed_at : null,
        turns,
        assessment: parsedAssessment,
      });

      if (row.status === 'completed' && parsedAssessment) {
        const modeVal =
          row.mode === 'concept_check'
            ? 'explain_reasoning'
            : (String(row.mode ?? 'full_trace') as PracticeModeId);
        sessions.push({
          sessionId: String(row.client_run_id || row.id),
          userId: String(row.user_id),
          subjectId: subjectSlug,
          topicId: moduleSlug,
          mode: modeVal,
          language: row.language === 'hi' ? 'hi' : 'en',
          runNumber: Number(row.run_number ?? 1),
          turnsUsed: Math.max(1, Number(row.turns_used ?? 1)),
          hintsUsed: Number(row.hints_used ?? 0),
          clarificationUsed: Boolean(row.clarification_used),
          showSolutionUsed: Boolean(row.show_solution_used),
          assessmentLevel: parsedAssessment.level,
          checkpointsMet: parsedAssessment.checkpointsMet,
          checkpointsTotal: parsedAssessment.checkpointsTotal,
          detectedMisconceptionIds: parsedAssessment.detectedMisconceptionIds,
          correctedMisconceptionIds: parsedAssessment.correctedMisconceptionIds,
          status: 'completed',
          createdAtIso: String(row.completed_at ?? row.created_at ?? new Date().toISOString()),
        });
      }
    }

    const codingSubmissions: PersistedCodingSubmission[] = (submissionsRes.data ?? []).map(
      (sub) => {
        const modRaw = (sub as Record<string, unknown>).modules as { slug?: string } | undefined;
        return {
          submissionId: String(sub.id),
          userId: String(sub.user_id),
          topicId: modRaw?.slug ?? 'binary-search',
          language: sub.language === 'python' ? 'python' : 'java',
          mode: String(sub.mode ?? 'guided') as CodingLabMode,
          code: String(sub.code ?? ''),
          passedCount: Number(sub.passed_count ?? 0),
          totalCount: Number(sub.total_count ?? 1),
          allPassed: Boolean(sub.all_passed),
          infiniteLoopDetected: Boolean(sub.infinite_loop_detected),
          hasAiReview: Boolean(sub.has_ai_review),
          reviewSummary: String(sub.review_summary ?? ''),
          createdAtIso: String(sub.created_at ?? new Date().toISOString()),
        };
      },
    );

    const topicMastery: Record<string, PersistedTopicMastery> = {};
    const checkpointMastery: PersistedCheckpointMasteryRow[] = [];

    for (const row of masteryRes.data ?? []) {
      const modRaw = (row as Record<string, unknown>).modules as
        | { slug?: string; subjects?: { slug?: string } | { slug?: string }[] }
        | undefined;
      const moduleSlug = modRaw?.slug ?? 'binary-search';
      const subjRaw = modRaw?.subjects;
      const subjectSlug = Array.isArray(subjRaw)
        ? subjRaw[0]?.slug ?? 'algorithms'
        : subjRaw?.slug ?? 'algorithms';
      const checkpointKey = String(row.checkpoint_key ?? 'module_overall');

      checkpointMastery.push({
        moduleSlug,
        checkpointKey,
        masteryScore: Number(row.mastery_score ?? 0),
        masteryLevel: String(row.mastery_level ?? 'Not Started') as MasteryLevel,
        attemptsCount: Number(row.attempts_count ?? 0),
        sessionsCompleted: Number(row.sessions_completed ?? 0),
        codingPassed: Boolean(row.coding_passed),
        nextReviewAt: String(row.next_review_at ?? formatIsoDate()),
      });

      if (checkpointKey === 'module_overall') {
        topicMastery[moduleSlug] = {
          topicId: moduleSlug,
          subjectId: subjectSlug,
          userId: user.id,
          masteryScore: Number(row.mastery_score ?? 0),
          masteryLevel: String(row.mastery_level ?? 'Not Started') as MasteryLevel,
          sessionsCompleted: Number(row.sessions_completed ?? 0),
          codingPassed: Boolean(row.coding_passed),
          activeMisconceptions: extractMisconceptionIds(row.active_misconceptions),
          nextReviewAt: String(row.next_review_at ?? formatIsoDate()),
          reviewIntervalDays: Number(row.review_interval_days ?? 1),
        };
      }
    }

    return {
      profile,
      sessions,
      codingSubmissions,
      topicMastery,
      checkpointMastery,
      recentPracticeRuns,
    };
  }

  async function getPracticeRunDetail(
    userId: string,
    runIdOrClientId: string,
  ): Promise<PersistedPracticeRunDetail | null> {
    const db = requireDb();
    const cleaned = runIdOrClientId.trim();
    if (!cleaned || cleaned.length > 128) {
      throw new DatabaseServiceError('Invalid practice run identifier.', 400, 'INVALID_RUN_ID');
    }

    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleaned);
    const queryBuilder = db
      .from('practice_runs')
      .select(
        'id, client_run_id, user_id, run_number, mode, language, status, turns_used, hints_used, clarification_used, show_solution_used, final_outcome, created_at, completed_at, modules!inner(slug, subjects!inner(slug)), practice_turns(id, turn_number, action, learner_message, tutor_message, tutor_status, hint_level, missing_concepts, detected_misconceptions, corrected_misconceptions, model_used, created_at), run_assessments(assessment_level, explanation, checkpoints_met, checkpoints_total, detected_misconceptions, corrected_misconceptions)',
      );

    const { data, error } = isUuid
      ? await queryBuilder.eq('id', cleaned).maybeSingle()
      : await queryBuilder
          .eq('user_id', userId)
          .eq('client_run_id', cleaned)
          .maybeSingle();

    if (error) {
      throw new DatabaseServiceError(
        'Unable to retrieve practice run history.',
        503,
        'DB_UNAVAILABLE',
      );
    }
    if (!data) {
      return null;
    }
    if (String(data.user_id) !== userId) {
      throw new DatabaseServiceError(
        'You do not have permission to view this practice run.',
        403,
        'FORBIDDEN',
      );
    }

    const modRaw = (data as Record<string, unknown>).modules as
      | { slug?: string; subjects?: { slug?: string } | { slug?: string }[] }
      | undefined;
    const moduleSlug = modRaw?.slug ?? 'binary-search';
    const subjRaw = modRaw?.subjects;
    const subjectSlug = Array.isArray(subjRaw)
      ? subjRaw[0]?.slug ?? 'algorithms'
      : subjRaw?.slug ?? 'algorithms';

    const turnsRaw = Array.isArray((data as Record<string, unknown>).practice_turns)
      ? ((data as Record<string, unknown>).practice_turns as Record<string, unknown>[])
      : [];
    const assessmentRaw = (data as Record<string, unknown>).run_assessments;
    const assessmentObj = Array.isArray(assessmentRaw) ? assessmentRaw[0] : assessmentRaw;

    return {
      id: String(data.id),
      clientRunId: String(data.client_run_id),
      userId: String(data.user_id),
      moduleSlug,
      subjectSlug,
      runNumber: Number(data.run_number ?? 1),
      mode: String(data.mode ?? 'full_trace') as PracticeModeId | 'concept_check',
      language: data.language === 'hi' ? 'hi' : 'en',
      status: data.status === 'completed' ? 'completed' : 'in_progress',
      turnsUsed: Number(data.turns_used ?? 0),
      hintsUsed: Number(data.hints_used ?? 0),
      clarificationUsed: Boolean(data.clarification_used),
      showSolutionUsed: Boolean(data.show_solution_used),
      finalOutcome: typeof data.final_outcome === 'string' ? data.final_outcome : null,
      createdAtIso: String(data.created_at ?? new Date().toISOString()),
      completedAtIso: typeof data.completed_at === 'string' ? data.completed_at : null,
      turns: turnsRaw
        .map((t) => ({
          id: String(t.id),
          turnNumber: Number(t.turn_number ?? 1),
          action: (t.action === 'show_solution' ? 'show_solution' : 'submit') as
            | 'submit'
            | 'show_solution',
          learnerMessage: String(t.learner_message ?? ''),
          tutorMessage: String(t.tutor_message ?? ''),
          tutorStatus: String(t.tutor_status ?? 'hint'),
          hintLevel: Number(t.hint_level ?? 0),
          missingConcepts: Array.isArray(t.missing_concepts)
            ? (t.missing_concepts as string[])
            : [],
          detectedMisconceptions: Array.isArray(t.detected_misconceptions)
            ? t.detected_misconceptions
            : [],
          correctedMisconceptions: Array.isArray(t.corrected_misconceptions)
            ? t.corrected_misconceptions
            : [],
          modelUsed: String(t.model_used ?? 'gemini'),
          createdAtIso: String(t.created_at ?? new Date().toISOString()),
        }))
        .sort((a, b) => a.turnNumber - b.turnNumber),
      assessment:
        assessmentObj && typeof assessmentObj === 'object'
          ? {
              level: String(
                (assessmentObj as Record<string, unknown>).assessment_level ??
                  'Getting Started',
              ) as AssessmentLevel,
              explanation: String(
                (assessmentObj as Record<string, unknown>).explanation ?? '',
              ),
              checkpointsMet: Number(
                (assessmentObj as Record<string, unknown>).checkpoints_met ?? 0,
              ),
              checkpointsTotal: Number(
                (assessmentObj as Record<string, unknown>).checkpoints_total ?? 1,
              ),
              detectedMisconceptionIds: extractMisconceptionIds(
                (assessmentObj as Record<string, unknown>).detected_misconceptions,
              ),
              correctedMisconceptionIds: extractMisconceptionIds(
                (assessmentObj as Record<string, unknown>).corrected_misconceptions,
              ),
            }
          : null,
    };
  }

  async function savePracticeTurnAuthoritative(
    user: VerifiedAuthUser,
    input: AuthoritativePracticeTurnWrite,
  ): Promise<{ runUuid: string }> {
    const db = requireDb();
    const profile = await ensureLearnerProfile(user, input.tutorResponse.language);
    const moduleSlug = sanitizeSlug(input.moduleSlug ?? 'binary-search', 'binary-search');
    const modMeta = await loadModuleMetaBySlug(db, moduleSlug);
    const todayIso = formatIsoDate();

    const { data: existingMastery } = await db
      .from('learner_checkpoint_mastery')
      .select('mastery_score, coding_passed, active_misconceptions, review_interval_days')
      .eq('user_id', user.id)
      .eq('module_id', modMeta.id)
      .eq('checkpoint_key', 'module_overall')
      .maybeSingle();

    const assessment = input.tutorResponse.assessment;
    const assessmentRpc = summarizeAssessmentForRpc(assessment);
    const detectedIds = extractMisconceptionIds(
      input.tutorResponse.detectedMisconceptions ?? assessment?.detectedMisconceptions,
    );
    const correctedIds = extractMisconceptionIds(
      input.tutorResponse.correctedMisconceptions ?? assessment?.correctedMisconceptions,
    );

    const unresolved = new Set<string>(
      extractMisconceptionIds(existingMastery?.active_misconceptions),
    );
    for (const id of detectedIds) unresolved.add(id);
    for (const id of correctedIds) unresolved.delete(id);
    const activeMisconceptions = sanitizeBoundedStringArray(Array.from(unresolved));

    const { masteryScore, masteryLevel } = computeMasteryScore({
      previousScore: Number(existingMastery?.mastery_score ?? 0),
      assessmentLevel: assessment?.level,
      checkpointsMet: assessmentRpc?.checkpointsMet,
      checkpointsTotal: assessmentRpc?.checkpointsTotal,
      codingPassed: Boolean(existingMastery?.coding_passed),
    });

    const { reviewIntervalDays, nextReviewAt } = computeNextSpacedRepetition(
      assessment?.level ?? 'Getting Started',
      Number(existingMastery?.review_interval_days ?? 1),
      todayIso,
    );

    const nextStreak = computeUpdatedStreak(
      profile.streakDays,
      profile.lastActiveDate,
      todayIso,
    );

    const finalOutcome = !input.tutorResponse.runCompleted
      ? null
      : input.tutorResponse.status === 'correct'
        ? 'correct'
        : input.tutorResponse.showSolutionUsed
          ? 'solution'
          : 'incomplete';

    const { data: runUuid, error } = await db.rpc('save_practice_turn_tx', {
      p_user_id: user.id,
      p_module_slug: moduleSlug,
      p_client_run_id: sanitizeId(input.clientRunId, 'run'),
      p_run_number: input.tutorResponse.runNumber,
      p_mode: input.tutorResponse.mode,
      p_language: input.tutorResponse.language,
      p_turn_number: input.tutorResponse.turnNumber,
      p_action: input.action,
      p_learner_message: input.learnerMessage.slice(0, 4000),
      p_tutor_message: input.tutorResponse.message.slice(0, 4000),
      p_tutor_status: input.tutorResponse.status,
      p_hint_level: input.tutorResponse.hintLevel,
      p_hints_used: input.tutorResponse.hintsUsed,
      p_clarification_used: input.tutorResponse.clarificationUsed,
      p_show_solution_used: input.tutorResponse.showSolutionUsed,
      p_run_completed: input.tutorResponse.runCompleted,
      p_final_outcome: finalOutcome,
      p_missing_concepts: input.tutorResponse.missingConcepts ?? [],
      p_detected_misconceptions: input.tutorResponse.detectedMisconceptions ?? [],
      p_corrected_misconceptions: input.tutorResponse.correctedMisconceptions ?? [],
      p_visual_focus: input.tutorResponse.visualFocus ?? null,
      p_model_used: input.tutorResponse.modelUsed ?? 'gemini',
      p_assessment: assessmentRpc,
      p_mastery_score: masteryScore,
      p_mastery_level: masteryLevel,
      p_active_misconceptions: activeMisconceptions,
      p_next_review_at: nextReviewAt,
      p_review_interval_days: reviewIntervalDays,
      p_streak_days: nextStreak,
      p_today_iso: todayIso,
    });

    if (error || !runUuid) {
      throw new DatabaseServiceError(
        'Your practice response was evaluated, but saving progress to PostgreSQL failed.',
        503,
        'DB_WRITE_FAILED',
      );
    }

    return { runUuid: String(runUuid) };
  }

  async function saveCodingSubmissionAuthoritative(
    user: VerifiedAuthUser,
    input: AuthoritativeCodingWrite,
  ): Promise<{ submissionId: string }> {
    const db = requireDb();
    const profile = await ensureLearnerProfile(user);
    const moduleSlug = sanitizeSlug(input.moduleSlug ?? 'binary-search', 'binary-search');
    const modMeta = await loadModuleMetaBySlug(db, moduleSlug);
    const todayIso = formatIsoDate();

    const { data: existingMastery } = await db
      .from('learner_checkpoint_mastery')
      .select('mastery_score, coding_passed, review_interval_days, next_review_at')
      .eq('user_id', user.id)
      .eq('module_id', modMeta.id)
      .eq('checkpoint_key', 'module_overall')
      .maybeSingle();

    const nextCodingPassed = Boolean(
      existingMastery?.coding_passed || input.execution.allPassed,
    );
    const { masteryScore, masteryLevel } = computeMasteryScore({
      previousScore: Number(existingMastery?.mastery_score ?? 0),
      codingPassed: nextCodingPassed,
    });

    const reviewIntervalDays = Number(
      existingMastery?.review_interval_days ?? (nextCodingPassed ? 3 : 1),
    );
    const nextReviewAt =
      typeof existingMastery?.next_review_at === 'string'
        ? existingMastery.next_review_at
        : addDaysToIsoDate(todayIso, reviewIntervalDays);

    const nextStreak = computeUpdatedStreak(
      profile.streakDays,
      profile.lastActiveDate,
      todayIso,
    );

    const testResultsPayload = [
      ...input.execution.visibleResults.map((t) => ({
        id: t.id,
        name: t.name,
        isHidden: false,
        passed: t.passed,
        expected: t.expected,
        actual: t.actual,
        runtimeError: t.runtimeError,
        iterationsExecuted: t.iterationsExecuted,
      })),
    ];

    const reviewSummary = (
      input.review?.nextStep ||
      input.review?.specificLineOrLogic ||
      ''
    ).slice(0, BLUEPRINT_LIMITS.MAX_REVIEW_SUMMARY_LENGTH);

    const { data: submissionId, error } = await db.rpc('save_coding_submission_tx', {
      p_user_id: user.id,
      p_module_slug: moduleSlug,
      p_language: input.language,
      p_mode: input.mode,
      p_action: input.action,
      p_code: input.code.slice(0, BLUEPRINT_LIMITS.MAX_CODE_LENGTH),
      p_passed_count: input.execution.passedCount,
      p_total_count: input.execution.totalCount,
      p_all_passed: input.execution.allPassed,
      p_compile_error: input.execution.compileError,
      p_compile_error_line: input.execution.compileErrorLine,
      p_infinite_loop_detected: input.execution.infiniteLoopDetected,
      p_timed_out: input.execution.timedOut,
      p_has_ai_review: Boolean(input.review),
      p_ai_review: input.review ?? null,
      p_complexity_analysis: input.review?.complexityAnalysis ?? null,
      p_review_summary: reviewSummary,
      p_model_used: input.review?.modelUsed ?? null,
      p_test_results: testResultsPayload,
      p_mastery_score: masteryScore,
      p_mastery_level: masteryLevel,
      p_next_review_at: nextReviewAt,
      p_review_interval_days: reviewIntervalDays,
      p_streak_days: nextStreak,
      p_today_iso: todayIso,
    });

    if (error || !submissionId) {
      throw new DatabaseServiceError(
        'Your code was evaluated, but saving the submission to PostgreSQL failed.',
        503,
        'DB_WRITE_FAILED',
      );
    }

    return { submissionId: String(submissionId) };
  }

  async function gradeAndSaveConceptCheckAuthoritative(
    user: VerifiedAuthUser,
    input: { topicId: string; answers: Record<string, number> },
  ): Promise<AuthoritativeConceptCheckResult> {
    const topic = getTopicById(sanitizeSlug(input.topicId, ''));
    if (!topic) {
      throw new DatabaseServiceError('Unknown curriculum topic.', 400, 'INVALID_TOPIC');
    }

    // Authoritative server-side grading — never trust client-submitted scores
    let correctCount = 0;
    const missedTags: string[] = [];
    const understood: { id: string; label: string; demonstrated: boolean; evidence: string }[] = [];
    const needsImprovement: { id: string; label: string; demonstrated: boolean; evidence: string }[] = [];

    for (const check of topic.conceptChecks) {
      const selected = input.answers[check.id];
      if (typeof selected === 'number' && selected === check.correctIndex) {
        correctCount += 1;
        understood.push({
          id: check.misconceptionTag,
          label: check.question,
          demonstrated: true,
          evidence: 'Answered correctly on Concept Check.',
        });
      } else {
        missedTags.push(check.misconceptionTag);
        needsImprovement.push({
          id: check.misconceptionTag,
          label: check.question,
          demonstrated: false,
          evidence: check.explanation,
        });
      }
    }

    const totalCount = topic.conceptChecks.length;
    const assessmentLevel: AssessmentLevel =
      correctCount === totalCount
        ? 'Demonstrated Understanding'
        : correctCount >= Math.ceil(totalCount / 2)
          ? 'Developing'
          : 'Getting Started';

    const db = requireDb();
    const profile = await ensureLearnerProfile(user);
    const modMeta = await loadModuleMetaBySlug(db, topic.id);
    const todayIso = formatIsoDate();

    const { data: existingMastery } = await db
      .from('learner_checkpoint_mastery')
      .select('mastery_score, coding_passed, sessions_completed, review_interval_days')
      .eq('user_id', user.id)
      .eq('module_id', modMeta.id)
      .eq('checkpoint_key', 'module_overall')
      .maybeSingle();

    const { masteryScore, masteryLevel } = computeMasteryScore({
      previousScore: Number(existingMastery?.mastery_score ?? 0),
      assessmentLevel,
      checkpointsMet: correctCount,
      checkpointsTotal: totalCount,
      codingPassed: Boolean(existingMastery?.coding_passed),
    });

    const { reviewIntervalDays, nextReviewAt } = computeNextSpacedRepetition(
      assessmentLevel,
      Number(existingMastery?.review_interval_days ?? 1),
      todayIso,
    );

    const nextStreak = computeUpdatedStreak(
      profile.streakDays,
      profile.lastActiveDate,
      todayIso,
    );

    const safeMissed = sanitizeBoundedStringArray(missedTags);
    const clientRunId = sanitizeId(`check_${topic.id}_${Date.now()}`, 'check');

    const { error } = await db.rpc('save_practice_turn_tx', {
      p_user_id: user.id,
      p_module_slug: topic.id,
      p_client_run_id: clientRunId,
      p_run_number: Number(existingMastery?.sessions_completed ?? 0) + 1,
      p_mode: 'concept_check',
      p_language: profile.preferredLanguage,
      p_turn_number: 1,
      p_action: 'submit',
      p_learner_message: JSON.stringify(input.answers).slice(0, 2000),
      p_tutor_message: `Server-verified Concept Check score: ${correctCount}/${totalCount} (${assessmentLevel}).`,
      p_tutor_status: correctCount === totalCount ? 'correct' : 'partial',
      p_hint_level: 0,
      p_hints_used: 0,
      p_clarification_used: false,
      p_show_solution_used: false,
      p_run_completed: true,
      p_final_outcome: correctCount === totalCount ? 'correct' : 'incomplete',
      p_missing_concepts: safeMissed,
      p_detected_misconceptions: safeMissed,
      p_corrected_misconceptions: [],
      p_visual_focus: null,
      p_model_used: 'deterministic_concept_check',
      p_assessment: {
        level: assessmentLevel,
        explanation: `Verified ${correctCount} of ${totalCount} conceptual questions for ${topic.title}.`,
        checkpointsMet: correctCount,
        checkpointsTotal: totalCount,
        understood,
        needsImprovement,
        detectedMisconceptions: safeMissed,
        correctedMisconceptions: [],
        recommendation: {
          title:
            correctCount === totalCount
              ? 'Concept verified'
              : `Review ${topic.title} Concept Card`,
        },
      },
      p_mastery_score: masteryScore,
      p_mastery_level: masteryLevel,
      p_active_misconceptions: safeMissed,
      p_next_review_at: nextReviewAt,
      p_review_interval_days: reviewIntervalDays,
      p_streak_days: nextStreak,
      p_today_iso: todayIso,
    });

    if (error) {
      throw new DatabaseServiceError(
        'Concept Check was graded, but saving your result to PostgreSQL failed.',
        503,
        'DB_WRITE_FAILED',
      );
    }

    return {
      topicId: topic.id,
      subjectId: topic.subjectId,
      correctCount,
      totalCount,
      assessmentLevel,
      missedMisconceptionTags: safeMissed,
      updatedMastery: {
        topicId: topic.id,
        subjectId: topic.subjectId,
        userId: user.id,
        masteryScore,
        masteryLevel,
        sessionsCompleted: Number(existingMastery?.sessions_completed ?? 0) + 1,
        codingPassed: Boolean(existingMastery?.coding_passed),
        activeMisconceptions: safeMissed,
        nextReviewAt,
        reviewIntervalDays,
      },
    };
  }

  async function updateLearnerPreferences(
    user: VerifiedAuthUser,
    prefs: { preferredLanguage?: TutorLanguage; displayName?: string },
  ): Promise<PersistedLearnerProfile> {
    const db = requireDb();
    await ensureLearnerProfile(user);

    const patch: Record<string, unknown> = {};
    if (prefs.preferredLanguage !== undefined) {
      if (prefs.preferredLanguage !== 'en' && prefs.preferredLanguage !== 'hi') {
        throw new DatabaseServiceError(
          'Language preference must be "en" or "hi".',
          400,
          'INVALID_LANGUAGE',
        );
      }
      patch.preferred_language = prefs.preferredLanguage;
    }
    if (prefs.displayName !== undefined) {
      const trimmed = prefs.displayName.trim();
      if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH) {
        throw new DatabaseServiceError(
          'Display name must be between 1 and 120 characters.',
          400,
          'INVALID_DISPLAY_NAME',
        );
      }
      patch.display_name = trimmed;
    }

    if (Object.keys(patch).length === 0) {
      return ensureLearnerProfile(user);
    }

    const { data, error } = await db
      .from('learner_profiles')
      .update(patch)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error || !data) {
      throw new DatabaseServiceError(
        'Unable to save your account preferences right now.',
        503,
        'DB_UNAVAILABLE',
      );
    }

    return {
      uid: String(data.id),
      displayName: String(data.display_name),
      email: String(data.email),
      preferredLanguage: data.preferred_language === 'hi' ? 'hi' : 'en',
      streakDays: Number(data.streak_days ?? 1),
      lastActiveDate: String(data.last_active_date ?? formatIsoDate()),
      totalSessions: Number(data.total_sessions ?? 0),
      totalCodingAttempts: Number(data.total_coding_attempts ?? 0),
    };
  }

  return {
    isConfigured: () => Boolean(clientProvider()) || isSupabaseDatabaseConfigured(),
    ensureLearnerProfile,
    getLearnerProgress,
    getPracticeRunDetail,
    savePracticeTurnAuthoritative,
    saveCodingSubmissionAuthoritative,
    gradeAndSaveConceptCheckAuthoritative,
    updateLearnerPreferences,
  };
}
