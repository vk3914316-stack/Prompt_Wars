import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createLearnMateApp } from '../server/app.ts';
import {
  DatabaseServiceError,
  createSupabaseLearnerRepository,
  type AuthoritativeCodingWrite,
  type AuthoritativePracticeTurnWrite,
  type LearnerProgressBundle,
  type LearnerRepository,
  type PersistedPracticeRunDetail,
} from '../server/learnerRepository.ts';
import {
  AuthServiceError,
  extractBearerToken,
  validateAuthCredentials,
  type AuthSessionResult,
  type SupabaseAuthService,
  type VerifiedAuthUser,
} from '../server/supabaseClient.ts';
import { CURRICULUM_TOPICS } from '../src/data/curriculumCatalog.ts';
import type {
  PersistedCodingSubmission,
  PersistedLearnerProfile,
  PersistedPracticeSession,
  PersistedTopicMastery,
} from '../src/services/learnerDomain.ts';
import {
  computeMasteryScore,
  computeNextSpacedRepetition,
  formatIsoDate,
} from '../src/services/learnerDomain.ts';

const ROOT_DIR = process.cwd();

function readMigration(filename: string): string {
  return readFileSync(path.join(ROOT_DIR, 'supabase', 'migrations', filename), 'utf8');
}

// ============================================================================
// 1. SQL MIGRATION, SCHEMA NORMALIZATION & RLS STATIC VERIFICATION
// ============================================================================

test('SQL migrations define all 10 normalized tables with UUID PKs, FKs, indexes, timestamps, and constraints', () => {
  const schemaSql = readMigration('0001_learnmate_core_schema.sql');
  const seedSql = readMigration('0002_seed_curriculum.sql');
  const rpcSql = readMigration('0003_transactional_rpcs.sql');

  const requiredTables = [
    'learner_profiles',
    'subjects',
    'modules',
    'concept_cards',
    'practice_runs',
    'practice_turns',
    'run_assessments',
    'code_submissions',
    'coding_test_results',
    'learner_checkpoint_mastery',
  ];

  for (const table of requiredTables) {
    assert.match(
      schemaSql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, 'i'),
      `Missing table definition: ${table}`,
    );
    assert.match(
      schemaSql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i'),
      `Missing RLS enablement for table: ${table}`,
    );
  }

  // UUID primary keys, timestamps, and integrity constraints
  assert.match(schemaSql, /id UUID PRIMARY KEY DEFAULT gen_random_uuid\(\)/i);
  assert.match(schemaSql, /created_at TIMESTAMPTZ NOT NULL DEFAULT NOW\(\)/i);
  assert.match(schemaSql, /updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW\(\)/i);
  assert.match(schemaSql, /CHECK \(checkpoints_met <= checkpoints_total\)/i);
  assert.match(schemaSql, /CHECK \(all_passed = \(passed_count = total_count\)\)/i);
  assert.match(schemaSql, /CREATE INDEX IF NOT EXISTS idx_practice_runs_user_created/i);
  assert.match(schemaSql, /CREATE INDEX IF NOT EXISTS idx_code_submissions_user_created/i);

  // Authoritative tables must NOT grant direct client INSERT/UPDATE/DELETE policies
  const authoritativeTables = [
    'practice_runs',
    'practice_turns',
    'run_assessments',
    'code_submissions',
    'coding_test_results',
    'learner_checkpoint_mastery',
  ];
  for (const table of authoritativeTables) {
    assert.doesNotMatch(
      schemaSql,
      new RegExp(`ON public\\.${table}\\s+FOR\\s+(INSERT|UPDATE|DELETE|ALL)\\b`, 'i'),
      `Authoritative table ${table} should not allow direct client writes via RLS`,
    );
  }

  // Owner-scoped SELECT policies
  assert.match(schemaSql, /auth\.uid\(\) = id/i);
  assert.match(schemaSql, /auth\.uid\(\) = user_id/i);

  // Idempotent curriculum seed
  assert.match(seedSql, /ON CONFLICT \(slug\) DO UPDATE/i);
  for (const slug of [
    'binary-search',
    'two-pointers',
    'sliding-window',
    'arrays-indexing',
    'stacks-lifo',
    'big-o-logarithms',
  ]) {
    assert.ok(seedSql.includes(`'${slug}'`), `Missing seeded module slug: ${slug}`);
  }

  // Transactional RPCs locked exclusively to service_role
  assert.match(rpcSql, /CREATE OR REPLACE FUNCTION public\.save_practice_turn_tx/i);
  assert.match(rpcSql, /CREATE OR REPLACE FUNCTION public\.save_coding_submission_tx/i);
  assert.match(
    rpcSql,
    /REVOKE ALL ON FUNCTION public\.save_practice_turn_tx[\s\S]*FROM PUBLIC, anon, authenticated;/i,
  );
  assert.match(
    rpcSql,
    /GRANT EXECUTE ON FUNCTION public\.save_practice_turn_tx[\s\S]*TO service_role;/i,
  );
  assert.match(
    rpcSql,
    /REVOKE ALL ON FUNCTION public\.save_coding_submission_tx[\s\S]*FROM PUBLIC, anon, authenticated;/i,
  );
  assert.match(
    rpcSql,
    /GRANT EXECUTE ON FUNCTION public\.save_coding_submission_tx[\s\S]*TO service_role;/i,
  );
});

// ============================================================================
// 2. CREDENTIAL VALIDATION & BEARER TOKEN PARSING
// ============================================================================

test('validateAuthCredentials enforces email, password length, and displayName bounds', () => {
  assert.throws(
    () => validateAuthCredentials({ email: 'not-an-email', password: 'password123' }),
    (err: unknown) =>
      err instanceof AuthServiceError && err.statusCode === 400 && err.code === 'INVALID_EMAIL',
  );

  assert.throws(
    () => validateAuthCredentials({ email: 'ada@example.com', password: 'short' }),
    (err: unknown) =>
      err instanceof AuthServiceError && err.statusCode === 400 && err.code === 'INVALID_PASSWORD',
  );

  assert.throws(
    () =>
      validateAuthCredentials({
        email: 'ada@example.com',
        password: 'password123',
        displayName: 'x'.repeat(121),
        requireDisplayName: true,
      }),
    (err: unknown) =>
      err instanceof AuthServiceError &&
      err.statusCode === 400 &&
      err.code === 'INVALID_DISPLAY_NAME',
  );

  const normalized = validateAuthCredentials({
    email: '  Ada.Lovelace@Example.COM ',
    password: 'password123',
    displayName: '',
    requireDisplayName: true,
  });
  assert.equal(normalized.email, 'ada.lovelace@example.com');
  assert.equal(normalized.displayName, 'ada.lovelace');

  assert.equal(extractBearerToken('Bearer abc.def_123-xyz'), 'abc.def_123-xyz');
  assert.equal(extractBearerToken('Basic dXNlcjpwYXNz'), null);
  assert.equal(extractBearerToken(undefined), null);
});

// ============================================================================
// 3. DATABASE SERVICE LAYER (createSupabaseLearnerRepository) UNIT TESTS
// ============================================================================

interface MockDbState {
  profiles: Map<string, Record<string, unknown>>;
  modules: Map<string, { id: string; slug: string; subjects: { slug: string } }>;
  practiceRuns: Map<string, Record<string, unknown>>;
  mastery: Map<string, Record<string, unknown>>;
  rpcCalls: Array<{ fn: string; params: Record<string, unknown> }>;
  failNextRpc?: boolean;
  failNextRead?: boolean;
}

function createMockSupabaseClient(state: MockDbState): SupabaseClient {
  const from = (table: string) => {
    const filters: Array<[string, unknown]> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const execute = async (mode: 'list' | 'single' | 'maybeSingle') => {
      if (state.failNextRead && !pendingInsert && !pendingUpdate) {
        state.failNextRead = false;
        return { data: null, error: { message: 'connection reset by peer' } };
      }

      if (table === 'modules') {
        const slugFilter = filters.find(([col]) => col === 'slug')?.[1];
        const found = slugFilter ? state.modules.get(String(slugFilter)) ?? null : null;
        return { data: found, error: null };
      }

      if (table === 'learner_profiles') {
        if (pendingInsert) {
          const row = { ...pendingInsert };
          state.profiles.set(String(row.id), row);
          return { data: row, error: null };
        }
        const idFilter = String(filters.find(([col]) => col === 'id')?.[1] ?? '');
        const existing = state.profiles.get(idFilter) ?? null;
        if (pendingUpdate) {
          if (!existing) return { data: null, error: { message: 'not found' } };
          const updated = { ...existing, ...pendingUpdate };
          state.profiles.set(idFilter, updated);
          return { data: updated, error: null };
        }
        return { data: existing, error: null };
      }

      if (table === 'learner_checkpoint_mastery') {
        const userId = String(filters.find(([col]) => col === 'user_id')?.[1] ?? '');
        const moduleId = filters.find(([col]) => col === 'module_id')?.[1];
        const checkpointKey = filters.find(([col]) => col === 'checkpoint_key')?.[1];
        const rows = Array.from(state.mastery.values()).filter((r) => {
          if (r.user_id !== userId) return false;
          if (moduleId && r.module_id !== moduleId) return false;
          if (checkpointKey && r.checkpoint_key !== checkpointKey) return false;
          return true;
        });
        if (mode === 'list') return { data: rows, error: null };
        return { data: rows[0] ?? null, error: null };
      }

      if (table === 'practice_runs') {
        const idFilter = filters.find(([col]) => col === 'id')?.[1];
        const userFilter = filters.find(([col]) => col === 'user_id')?.[1];
        const clientIdFilter = filters.find(([col]) => col === 'client_run_id')?.[1];
        const rows = Array.from(state.practiceRuns.values()).filter((r) => {
          if (idFilter && r.id !== idFilter) return false;
          if (userFilter && r.user_id !== userFilter) return false;
          if (clientIdFilter && r.client_run_id !== clientIdFilter) return false;
          return true;
        });
        if (mode === 'list') return { data: rows, error: null };
        return { data: rows[0] ?? null, error: null };
      }

      if (table === 'code_submissions') {
        return { data: [], error: null };
      }

      return { data: mode === 'list' ? [] : null, error: null };
    };

    const builder: Record<string, unknown> = {
      select() {
        return builder;
      },
      insert(payload: Record<string, unknown>) {
        pendingInsert = payload;
        return builder;
      },
      update(payload: Record<string, unknown>) {
        pendingUpdate = payload;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push([col, val]);
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      maybeSingle() {
        return execute('maybeSingle');
      },
      single() {
        return execute('single');
      },
      then(resolve: (value: unknown) => unknown, reject?: (err: unknown) => unknown) {
        return execute('list').then(resolve, reject);
      },
    };

    return builder;
  };

  const rpc = async (fn: string, params: Record<string, unknown>) => {
    state.rpcCalls.push({ fn, params });
    if (state.failNextRpc) {
      state.failNextRpc = false;
      return { data: null, error: { message: 'deadlock detected in postgres' } };
    }
    if (fn === 'save_practice_turn_tx') {
      return { data: '11111111-1111-4111-8111-111111111111', error: null };
    }
    if (fn === 'save_coding_submission_tx') {
      return { data: '22222222-2222-4222-8222-222222222222', error: null };
    }
    return { data: null, error: { message: 'unknown rpc' } };
  };

  return { from, rpc } as unknown as SupabaseClient;
}

test('SupabaseLearnerRepository enforces ownership, deterministic concept grading, transactional RPCs, and safe DB failure handling', async () => {
  const unconfiguredRepo = createSupabaseLearnerRepository(() => null);
  await assert.rejects(
    () =>
      unconfiguredRepo.ensureLearnerProfile({
        id: 'user-a',
        email: 'a@example.com',
        displayName: 'User A',
        emailConfirmed: true,
      }),
    (err: unknown) =>
      err instanceof DatabaseServiceError &&
      err.statusCode === 503 &&
      err.code === 'DB_NOT_CONFIGURED',
  );

  const state: MockDbState = {
    profiles: new Map(),
    modules: new Map([
      [
        'binary-search',
        {
          id: 'mod-bs-uuid',
          slug: 'binary-search',
          subjects: { slug: 'algorithms' },
        },
      ],
      [
        'two-pointers',
        {
          id: 'mod-tp-uuid',
          slug: 'two-pointers',
          subjects: { slug: 'algorithms' },
        },
      ],
    ]),
    practiceRuns: new Map([
      [
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          client_run_id: 'run_user_a_1',
          user_id: 'user-a',
          run_number: 1,
          mode: 'full_trace',
          language: 'en',
          status: 'completed',
          turns_used: 1,
          hints_used: 0,
          clarification_used: false,
          show_solution_used: false,
          final_outcome: 'correct',
          created_at: '2026-06-01T10:00:00.000Z',
          completed_at: '2026-06-01T10:01:00.000Z',
          modules: { slug: 'binary-search', subjects: { slug: 'algorithms' } },
          practice_turns: [
            {
              id: 'turn-1',
              turn_number: 1,
              action: 'submit',
              learner_message: 'mid=4 value 19...',
              tutor_message: 'Great trace!',
              tutor_status: 'correct',
              hint_level: 0,
              missing_concepts: [],
              detected_misconceptions: [],
              corrected_misconceptions: [],
              model_used: 'gemini',
              created_at: '2026-06-01T10:00:30.000Z',
            },
          ],
          run_assessments: [
            {
              assessment_level: 'Demonstrated Understanding',
              explanation: 'All checkpoints met.',
              checkpoints_met: 4,
              checkpoints_total: 4,
              detected_misconceptions: [],
              corrected_misconceptions: [],
            },
          ],
        },
      ],
    ]),
    mastery: new Map(),
    rpcCalls: [],
  };

  const repo = createSupabaseLearnerRepository(() => createMockSupabaseClient(state));
  const userA: VerifiedAuthUser = {
    id: 'user-a',
    email: 'userA@example.com',
    displayName: 'User A',
    emailConfirmed: true,
  };

  // Profile creation
  const profile = await repo.ensureLearnerProfile(userA, 'en');
  assert.equal(profile.uid, 'user-a');
  assert.equal(profile.streakDays, 1);

  // Ownership check on practice run detail: User B must be rejected with 403
  await assert.rejects(
    () => repo.getPracticeRunDetail('user-b', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
    (err: unknown) =>
      err instanceof DatabaseServiceError && err.statusCode === 403 && err.code === 'FORBIDDEN',
  );

  // Rightful owner can read practice run detail with turns and assessment
  const detail = await repo.getPracticeRunDetail('user-a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  assert.ok(detail);
  assert.equal(detail.turns.length, 1);
  assert.equal(detail.assessment?.level, 'Demonstrated Understanding');

  // Authoritative Concept Check grading (server computes exact score from curriculum catalog)
  const twoPointersTopic = CURRICULUM_TOPICS.find((t) => t.id === 'two-pointers')!;
  const perfectAnswers: Record<string, number> = {};
  for (const check of twoPointersTopic.conceptChecks) {
    perfectAnswers[check.id] = check.correctIndex;
  }
  const conceptResult = await repo.gradeAndSaveConceptCheckAuthoritative(userA, {
    topicId: 'two-pointers',
    answers: perfectAnswers,
  });
  assert.equal(conceptResult.correctCount, twoPointersTopic.conceptChecks.length);
  assert.equal(conceptResult.assessmentLevel, 'Demonstrated Understanding');
  assert.equal(state.rpcCalls.at(-1)?.fn, 'save_practice_turn_tx');
  assert.equal(state.rpcCalls.at(-1)?.params.p_mode, 'concept_check');

  // Invalid topic rejected with 400
  await assert.rejects(
    () =>
      repo.gradeAndSaveConceptCheckAuthoritative(userA, {
        topicId: 'nonexistent-topic',
        answers: {},
      }),
    (err: unknown) =>
      err instanceof DatabaseServiceError &&
      err.statusCode === 400 &&
      err.code === 'INVALID_TOPIC',
  );

  // Preference validation
  const updatedPrefs = await repo.updateLearnerPreferences(userA, {
    preferredLanguage: 'hi',
    displayName: 'Ada Updated',
  });
  assert.equal(updatedPrefs.preferredLanguage, 'hi');
  assert.equal(updatedPrefs.displayName, 'Ada Updated');

  await assert.rejects(
    () =>
      repo.updateLearnerPreferences(userA, {
        preferredLanguage: 'fr' as 'en',
      }),
    (err: unknown) =>
      err instanceof DatabaseServiceError &&
      err.statusCode === 400 &&
      err.code === 'INVALID_LANGUAGE',
  );

  // DB failure handling: safe 503 error without leaking raw Postgres error text
  state.failNextRpc = true;
  await assert.rejects(
    () =>
      repo.gradeAndSaveConceptCheckAuthoritative(userA, {
        topicId: 'two-pointers',
        answers: perfectAnswers,
      }),
    (err: unknown) =>
      err instanceof DatabaseServiceError &&
      err.statusCode === 503 &&
      err.code === 'DB_WRITE_FAILED' &&
      !err.message.includes('deadlock'),
  );
});

// ============================================================================
// 4. IN-MEMORY AUTH & REPOSITORY HARNESS FOR FULL HTTP INTEGRATION TESTS
// ============================================================================

function createInMemoryAuthHarness() {
  const usersByEmail = new Map<string, { user: VerifiedAuthUser; password: string }>();
  const accessTokens = new Map<string, VerifiedAuthUser>();
  const refreshTokens = new Map<string, VerifiedAuthUser>();
  let tokenSeq = 0;

  const issueSession = (user: VerifiedAuthUser): AuthSessionResult => {
    tokenSeq += 1;
    const accessToken = `sb_access_${tokenSeq}_${user.id}`;
    const refreshToken = `sb_refresh_${tokenSeq}_${user.id}`;
    accessTokens.set(accessToken, user);
    refreshTokens.set(refreshToken, user);
    return {
      user,
      accessToken,
      refreshToken,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      needsEmailConfirmation: false,
    };
  };

  const authService: SupabaseAuthService = {
    isConfigured: () => true,
    async signUp(input) {
      const { email, password, displayName } = validateAuthCredentials({
        email: input.email,
        password: input.password,
        displayName: input.displayName,
        requireDisplayName: true,
      });
      if (usersByEmail.has(email)) {
        throw new AuthServiceError('An account with this email already exists.', 409, 'SIGNUP_FAILED');
      }
      const user: VerifiedAuthUser = {
        id: `00000000-0000-4000-8000-${String(usersByEmail.size + 1).padStart(12, '0')}`,
        email,
        displayName,
        emailConfirmed: true,
      };
      usersByEmail.set(email, { user, password });
      return issueSession(user);
    },
    async signInWithPassword(input) {
      const { email, password } = validateAuthCredentials({
        email: input.email,
        password: input.password,
      });
      const rec = usersByEmail.get(email);
      if (!rec || rec.password !== password) {
        throw new AuthServiceError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
      }
      return issueSession(rec.user);
    },
    async refreshSession(token) {
      const user = refreshTokens.get(token);
      if (!user) return null;
      return issueSession(user);
    },
    async verifyAccessToken(token) {
      return accessTokens.get(token) ?? null;
    },
    async signOut(token) {
      if (token) accessTokens.delete(token);
    },
  };

  return { authService };
}

function createInMemoryRepositoryHarness() {
  const profiles = new Map<string, PersistedLearnerProfile>();
  const runsByUuid = new Map<string, PersistedPracticeRunDetail>();
  const runsByUserAndClient = new Map<string, string>();
  const codingByUser = new Map<string, PersistedCodingSubmission[]>();
  const masteryByUser = new Map<string, Record<string, PersistedTopicMastery>>();
  let seq = 0;
  let simulateDbOutage = false;

  const repository: LearnerRepository = {
    isConfigured: () => true,
    async ensureLearnerProfile(user, preferredLanguage = 'en') {
      if (simulateDbOutage) {
        throw new DatabaseServiceError('Database temporarily unavailable.', 503, 'DB_UNAVAILABLE');
      }
      const existing = profiles.get(user.id);
      if (existing) return existing;
      const created: PersistedLearnerProfile = {
        uid: user.id,
        displayName: user.displayName,
        email: user.email,
        preferredLanguage,
        streakDays: 1,
        lastActiveDate: formatIsoDate(),
        totalSessions: 0,
        totalCodingAttempts: 0,
      };
      profiles.set(user.id, created);
      return created;
    },
    async getLearnerProgress(user): Promise<LearnerProgressBundle> {
      if (simulateDbOutage) {
        throw new DatabaseServiceError('Database temporarily unavailable.', 503, 'DB_UNAVAILABLE');
      }
      const profile = await repository.ensureLearnerProfile(user);
      const userRuns = Array.from(runsByUuid.values()).filter((r) => r.userId === user.id);
      const sessions: PersistedPracticeSession[] = userRuns
        .filter((r) => r.status === 'completed' && r.assessment)
        .map((r) => ({
          sessionId: r.clientRunId,
          userId: r.userId,
          subjectId: r.subjectSlug,
          topicId: r.moduleSlug,
          mode: r.mode === 'concept_check' ? 'explain_reasoning' : r.mode,
          language: r.language,
          runNumber: r.runNumber,
          turnsUsed: Math.max(1, r.turnsUsed),
          hintsUsed: r.hintsUsed,
          clarificationUsed: r.clarificationUsed,
          showSolutionUsed: r.showSolutionUsed,
          assessmentLevel: r.assessment!.level,
          checkpointsMet: r.assessment!.checkpointsMet,
          checkpointsTotal: r.assessment!.checkpointsTotal,
          detectedMisconceptionIds: r.assessment!.detectedMisconceptionIds,
          correctedMisconceptionIds: r.assessment!.correctedMisconceptionIds,
          status: 'completed',
          createdAtIso: r.completedAtIso ?? r.createdAtIso,
        }));

      return {
        profile,
        sessions,
        codingSubmissions: codingByUser.get(user.id) ?? [],
        topicMastery: masteryByUser.get(user.id) ?? {},
        checkpointMastery: [],
        recentPracticeRuns: userRuns,
      };
    },
    async getPracticeRunDetail(userId, runIdOrClientId) {
      if (simulateDbOutage) {
        throw new DatabaseServiceError('Database temporarily unavailable.', 503, 'DB_UNAVAILABLE');
      }
      const byUuid = runsByUuid.get(runIdOrClientId);
      if (byUuid) {
        if (byUuid.userId !== userId) {
          throw new DatabaseServiceError(
            'You do not have permission to view this practice run.',
            403,
            'FORBIDDEN',
          );
        }
        return byUuid;
      }
      const mappedUuid = runsByUserAndClient.get(`${userId}:${runIdOrClientId}`);
      return mappedUuid ? runsByUuid.get(mappedUuid) ?? null : null;
    },
    async savePracticeTurnAuthoritative(user, input: AuthoritativePracticeTurnWrite) {
      if (simulateDbOutage) {
        throw new DatabaseServiceError(
          'Your practice response was evaluated, but saving progress to PostgreSQL failed.',
          503,
          'DB_WRITE_FAILED',
        );
      }
      const profile = await repository.ensureLearnerProfile(user, input.tutorResponse.language);
      const compositeKey = `${user.id}:${input.clientRunId}`;
      let runUuid = runsByUserAndClient.get(compositeKey);
      if (!runUuid) {
        seq += 1;
        runUuid = `10000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
        runsByUserAndClient.set(compositeKey, runUuid);
      }
      const existing = runsByUuid.get(runUuid);
      const assessment = input.tutorResponse.assessment;
      const runRecord: PersistedPracticeRunDetail = {
        id: runUuid,
        clientRunId: input.clientRunId,
        userId: user.id,
        moduleSlug: input.moduleSlug ?? 'binary-search',
        subjectSlug: 'algorithms',
        runNumber: input.tutorResponse.runNumber,
        mode: input.tutorResponse.mode ?? 'full_trace',
        language: input.tutorResponse.language ?? 'en',
        status: input.tutorResponse.runCompleted ? 'completed' : 'in_progress',
        turnsUsed: input.tutorResponse.turnNumber,
        hintsUsed: input.tutorResponse.hintsUsed,
        clarificationUsed: input.tutorResponse.clarificationUsed,
        showSolutionUsed: input.tutorResponse.showSolutionUsed,
        finalOutcome: input.tutorResponse.runCompleted ? input.tutorResponse.status : null,
        createdAtIso: existing?.createdAtIso ?? new Date().toISOString(),
        completedAtIso: input.tutorResponse.runCompleted ? new Date().toISOString() : null,
        turns: [
          ...(existing?.turns ?? []),
          {
            id: `turn_${seq}_${input.tutorResponse.turnNumber}`,
            turnNumber: input.tutorResponse.turnNumber,
            action: input.action,
            learnerMessage: input.learnerMessage,
            tutorMessage: input.tutorResponse.message,
            tutorStatus: input.tutorResponse.status,
            hintLevel: input.tutorResponse.hintLevel,
            missingConcepts: input.tutorResponse.missingConcepts,
            detectedMisconceptions: input.tutorResponse.detectedMisconceptions ?? [],
            correctedMisconceptions: input.tutorResponse.correctedMisconceptions ?? [],
            modelUsed: input.tutorResponse.modelUsed ?? 'gemini',
            createdAtIso: new Date().toISOString(),
          },
        ],
        assessment: assessment
          ? {
              level: assessment.level,
              explanation: assessment.explanation,
              checkpointsMet: assessment.understood.length,
              checkpointsTotal: Math.max(
                1,
                assessment.understood.length + assessment.needsImprovement.length,
              ),
              detectedMisconceptionIds: (assessment.detectedMisconceptions ?? []).map((m) => m.id),
              correctedMisconceptionIds: (assessment.correctedMisconceptions ?? []).map((m) => m.id),
            }
          : existing?.assessment ?? null,
      };
      runsByUuid.set(runUuid, runRecord);
      if (input.tutorResponse.runCompleted) {
        profile.totalSessions += 1;
      }
      return { runUuid };
    },
    async saveCodingSubmissionAuthoritative(user, input: AuthoritativeCodingWrite) {
      if (simulateDbOutage) {
        throw new DatabaseServiceError(
          'Your code was evaluated, but saving the submission to PostgreSQL failed.',
          503,
          'DB_WRITE_FAILED',
        );
      }
      const profile = await repository.ensureLearnerProfile(user);
      seq += 1;
      const submissionId = `20000000-0000-4000-8000-${String(seq).padStart(12, '0')}`;
      const record: PersistedCodingSubmission = {
        submissionId,
        userId: user.id,
        topicId: input.moduleSlug ?? 'binary-search',
        language: input.language,
        mode: input.mode,
        code: input.code,
        passedCount: input.execution.passedCount,
        totalCount: input.execution.totalCount,
        allPassed: input.execution.allPassed,
        infiniteLoopDetected: input.execution.infiniteLoopDetected,
        hasAiReview: Boolean(input.review),
        reviewSummary: input.review?.nextStep ?? '',
        createdAtIso: new Date().toISOString(),
      };
      const existing = codingByUser.get(user.id) ?? [];
      codingByUser.set(user.id, [record, ...existing]);
      profile.totalCodingAttempts += 1;
      return { submissionId };
    },
    async gradeAndSaveConceptCheckAuthoritative(user, input) {
      if (simulateDbOutage) {
        throw new DatabaseServiceError('Database temporarily unavailable.', 503, 'DB_WRITE_FAILED');
      }
      const topic = CURRICULUM_TOPICS.find((t) => t.id === input.topicId);
      if (!topic) {
        throw new DatabaseServiceError('Unknown curriculum topic.', 400, 'INVALID_TOPIC');
      }
      let correctCount = 0;
      const missed: string[] = [];
      for (const q of topic.conceptChecks) {
        if (input.answers[q.id] === q.correctIndex) {
          correctCount += 1;
        } else {
          missed.push(q.misconceptionTag);
        }
      }
      const totalCount = topic.conceptChecks.length;
      const assessmentLevel =
        correctCount === totalCount
          ? 'Demonstrated Understanding'
          : correctCount >= Math.ceil(totalCount / 2)
            ? 'Developing'
            : 'Getting Started';
      const { masteryScore, masteryLevel } = computeMasteryScore({
        previousScore: 0,
        assessmentLevel,
        checkpointsMet: correctCount,
        checkpointsTotal: totalCount,
        codingPassed: false,
      });
      const { reviewIntervalDays, nextReviewAt } = computeNextSpacedRepetition(
        assessmentLevel,
        1,
        formatIsoDate(),
      );
      const updatedMastery: PersistedTopicMastery = {
        topicId: topic.id,
        subjectId: topic.subjectId,
        userId: user.id,
        masteryScore,
        masteryLevel,
        sessionsCompleted: 1,
        codingPassed: false,
        activeMisconceptions: missed,
        nextReviewAt,
        reviewIntervalDays,
      };
      const userMap = masteryByUser.get(user.id) ?? {};
      userMap[topic.id] = updatedMastery;
      masteryByUser.set(user.id, userMap);
      return {
        topicId: topic.id,
        subjectId: topic.subjectId,
        correctCount,
        totalCount,
        assessmentLevel,
        missedMisconceptionTags: missed,
        updatedMastery,
      };
    },
    async updateLearnerPreferences(user, prefs) {
      const profile = await repository.ensureLearnerProfile(user);
      if (prefs.preferredLanguage) profile.preferredLanguage = prefs.preferredLanguage;
      if (prefs.displayName) profile.displayName = prefs.displayName.trim();
      return profile;
    },
  };

  return {
    repository,
    setOutage(down: boolean) {
      simulateDbOutage = down;
    },
  };
}

async function startTestServer(options: Parameters<typeof createLearnMateApp>[0] = {}) {
  const app = createLearnMateApp({
    generalRateLimitMax: 200,
    aiRateLimitMax: 200,
    authRateLimitMax: 200,
    ...options,
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

// ============================================================================
// 5. END-TO-END HTTP TESTS: AUTH, ISOLATION, PERSISTENCE, AND FAILURE MODES
// ============================================================================

test('Auth flows, session restoration, CSRF defense, unauthorized blocking, and user data isolation', async () => {
  const { authService } = createInMemoryAuthHarness();
  const { repository, setOutage } = createInMemoryRepositoryHarness();

  const srv = await startTestServer({
    authService,
    learnerRepository: repository,
    tutorOptions: {
      modelCaller: async () => ({
        rawText: JSON.stringify({
          assessment: 'correct',
          recommendedAction: 'summary',
          message: 'Exact binary search trace verified across all three iterations.',
          missingConcepts: [],
        }),
        modelUsed: 'mock-gemini',
      }),
    },
    codingReviewOptions: {
      modelCaller: async () => ({
        rawText: JSON.stringify({
          whatIsCorrect: [
            'Uses low <= high loop condition cleanly.',
            'Excludes mid using mid + 1 and mid - 1.',
          ],
          whatNeedsImprovement: ['None — all visible and hidden test cases pass.'],
          specificLineOrLogic: 'mid = low + (high - low) / 2 avoids overflow.',
          conceptualExplanation:
            'Each comparison halves the remaining search space, yielding O(log n) time and O(1) space.',
          nextStep: 'Try edge cases with 1-element arrays.',
        }),
        modelUsed: 'mock-gemini',
      }),
    },
  });

  try {
    // 1. Auth status never exposes secrets
    const statusRes = await fetch(`${srv.baseUrl}/api/auth/status`);
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as Record<string, unknown>;
    assert.equal(statusBody.supabaseAuthConfigured, true);
    assert.equal(statusBody.supabaseDatabaseConfigured, true);
    assert.equal('serviceRoleKey' in statusBody, false);

    // 2. Unauthorized access blocked with 401
    for (const [method, endpoint] of [
      ['GET', '/api/learner/progress'],
      ['GET', '/api/learner/practice-runs/10000000-0000-4000-8000-000000000001'],
      ['PATCH', '/api/learner/preferences'],
      ['POST', '/api/learner/concept-checks'],
    ] as const) {
      const res = await fetch(`${srv.baseUrl}${endpoint}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'LearnMate',
        },
        body: method === 'GET' ? undefined : JSON.stringify({}),
      });
      assert.equal(res.status, 401, `${method} ${endpoint} should require auth`);
    }

    // 3. Sign up User A and inspect hardened cookies
    const signUpARes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LearnMate' },
      body: JSON.stringify({
        email: 'alice@example.com',
        password: 'strongpassword123',
        displayName: 'Alice',
      }),
    });
    assert.equal(signUpARes.status, 201);
    const setCookies = signUpARes.headers.getSetCookie();
    assert.ok(setCookies.some((c) => c.startsWith('lm_sb_access=') && c.includes('HttpOnly') && c.includes('SameSite=None') && c.includes('Partitioned')));
    assert.ok(setCookies.some((c) => c.startsWith('lm_sb_refresh=') && c.includes('HttpOnly') && c.includes('Secure')));

    const signUpABody = (await signUpARes.json()) as {
      user: VerifiedAuthUser;
      accessToken: string;
    };
    const tokenA = signUpABody.accessToken;
    const refreshCookieA = setCookies.find((c) => c.startsWith('lm_sb_refresh='))!.split(';')[0];

    // 4. Session restoration via Bearer token AND via refresh cookie rotation
    const sessionBearerRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const sessionBearerBody = (await sessionBearerRes.json()) as {
      authenticated: boolean;
      user: VerifiedAuthUser;
    };
    assert.equal(sessionBearerBody.authenticated, true);
    assert.equal(sessionBearerBody.user.email, 'alice@example.com');

    const sessionRefreshRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
      headers: { Cookie: refreshCookieA },
    });
    const sessionRefreshBody = (await sessionRefreshRes.json()) as {
      authenticated: boolean;
      user: VerifiedAuthUser;
      accessToken: string;
    };
    assert.equal(sessionRefreshBody.authenticated, true);
    assert.equal(sessionRefreshBody.user.id, signUpABody.user.id);
    assert.ok(sessionRefreshBody.accessToken.startsWith('sb_access_'));

    // 5. Sign up User B
    const signUpBRes = await fetch(`${srv.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LearnMate' },
      body: JSON.stringify({
        email: 'bob@example.com',
        password: 'strongpassword456',
        displayName: 'Bob',
      }),
    });
    assert.equal(signUpBRes.status, 201);
    const { accessToken: tokenB } = (await signUpBRes.json()) as { accessToken: string };

    // 6. User A submits a complete Binary Search trace -> persisted authoritatively
    const tutorRes = await fetch(`${srv.baseUrl}/api/tutor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'X-Requested-With': 'LearnMate',
      },
      body: JSON.stringify({
        runId: 'alice_run_1',
        runNumber: 1,
        mode: 'full_trace',
        language: 'en',
        action: 'submit',
        learnerMessage:
          'Because the array is sorted in ascending order, each comparison eliminates half of the remaining search range. Start with low = 0 and high = 8. Iteration 1: mid = floor((0 + 8) / 2) = 4, array[4] = 23. Since 23 < 31, eliminate the left half and update low = 5 (high stays 8). Iteration 2: mid = floor((5 + 8) / 2) = 6, array[6] = 38. Since 38 > 31, eliminate the right half and update high = 5 (low stays 5). Iteration 3: low = 5, high = 5, mid = 5, array[5] = 31. The search terminates when 31 == 31 (or when low > high), locating target 31 at final index 5 after inspecting 3 middle elements.',
      }),
    });
    assert.equal(tutorRes.status, 200);
    const tutorBody = (await tutorRes.json()) as {
      status: string;
      persistence?: { saved: boolean; runUuid?: string };
    };
    assert.equal(tutorBody.status, 'correct');
    assert.equal(tutorBody.persistence?.saved, true);
    assert.ok(tutorBody.persistence?.runUuid);
    const aliceRunUuid = tutorBody.persistence!.runUuid!;

    // 7. User A submits working Java Binary Search for AI review -> persisted authoritatively
    const validJavaCode = `public class Solution {
  public static int binarySearch(int[] arr, int target) {
    int low = 0;
    int high = arr.length - 1;
    while (low <= high) {
      int mid = low + (high - low) / 2;
      if (arr[mid] == target) return mid;
      else if (arr[mid] < target) low = mid + 1;
      else high = mid - 1;
    }
    return -1;
  }
}`;
    const reviewRes = await fetch(`${srv.baseUrl}/api/coding-lab/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'X-Requested-With': 'LearnMate',
      },
      body: JSON.stringify({
        language: 'java',
        mode: 'independent',
        code: validJavaCode,
      }),
    });
    assert.equal(reviewRes.status, 200);
    const reviewBody = (await reviewRes.json()) as {
      execution: { allPassed: boolean };
      persistence?: { saved: boolean; submissionId?: string };
    };
    assert.equal(reviewBody.execution.allPassed, true);
    assert.equal(reviewBody.persistence?.saved, true);
    assert.ok(reviewBody.persistence?.submissionId);

    // 8. Progress retrieval for User A survives across requests
    const progressARes = await fetch(`${srv.baseUrl}/api/learner/progress`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(progressARes.status, 200);
    const progressA = (await progressARes.json()) as LearnerProgressBundle;
    assert.equal(progressA.sessions.length, 1);
    assert.equal(progressA.codingSubmissions.length, 1);
    assert.equal(progressA.codingSubmissions[0].allPassed, true);

    // 9. User Data Isolation: User B sees zero of User A's records and gets 403 on User A's run UUID
    const progressBRes = await fetch(`${srv.baseUrl}/api/learner/progress`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const progressB = (await progressBRes.json()) as LearnerProgressBundle;
    assert.equal(progressB.sessions.length, 0);
    assert.equal(progressB.codingSubmissions.length, 0);

    const crossUserRunRes = await fetch(
      `${srv.baseUrl}/api/learner/practice-runs/${aliceRunUuid}`,
      { headers: { Authorization: `Bearer ${tokenB}` } },
    );
    assert.equal(crossUserRunRes.status, 403);

    // 10. Anti-spoofing: server ignores forged Concept Check score fields
    const conceptRes = await fetch(`${srv.baseUrl}/api/learner/concept-checks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'X-Requested-With': 'LearnMate',
      },
      body: JSON.stringify({
        topicId: 'binary-search',
        answers: { 'bs-q1': 9, 'bs-q2': 9 }, // intentionally wrong
        // Forged client-side fields that MUST be ignored:
        correctCount: 99,
        assessmentLevel: 'Demonstrated Understanding',
        masteryScore: 100,
      }),
    });
    assert.equal(conceptRes.status, 201);
    const conceptBody = (await conceptRes.json()) as {
      correctCount: number;
      assessmentLevel: string;
    };
    assert.equal(conceptBody.correctCount, 0);
    assert.equal(conceptBody.assessmentLevel, 'Getting Started');

    // 11. Guest mode continues working with zero auth headers
    const guestTutorRes = await fetch(`${srv.baseUrl}/api/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: 'guest_run_1',
        runNumber: 1,
        mode: 'full_trace',
        language: 'en',
        action: 'submit',
        learnerMessage: 'Iteration 1: low=0, high=8, mid=4, arr[4]=19',
      }),
    });
    assert.equal(guestTutorRes.status, 200);
    const guestBody = (await guestTutorRes.json()) as { persistence?: unknown };
    assert.equal(guestBody.persistence, undefined);

    // 12. Graceful DB outage handling: tutor response STILL succeeds with persistence.saved=false
    setOutage(true);
    const outageTutorRes = await fetch(`${srv.baseUrl}/api/tutor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenA}`,
        'X-Requested-With': 'LearnMate',
      },
      body: JSON.stringify({
        runId: 'alice_run_outage',
        runNumber: 2,
        mode: 'full_trace',
        language: 'en',
        action: 'submit',
        learnerMessage:
          'Because the array is sorted in ascending order, each comparison eliminates half of the remaining search range. Start with low = 0 and high = 8. Iteration 1: mid = floor((0 + 8) / 2) = 4, array[4] = 23. Since 23 < 31, eliminate the left half and update low = 5 (high stays 8). Iteration 2: mid = floor((5 + 8) / 2) = 6, array[6] = 38. Since 38 > 31, eliminate the right half and update high = 5 (low stays 5). Iteration 3: low = 5, high = 5, mid = 5, array[5] = 31. The search terminates when 31 == 31 (or when low > high), locating target 31 at final index 5 after inspecting 3 middle elements.',
      }),
    });
    assert.equal(outageTutorRes.status, 200);
    const outageTutorBody = (await outageTutorRes.json()) as {
      status: string;
      persistence?: { saved: boolean; error?: string };
    };
    assert.equal(outageTutorBody.status, 'correct');
    assert.equal(outageTutorBody.persistence?.saved, false);
    assert.ok(outageTutorBody.persistence?.error);

    const outageProgressRes = await fetch(`${srv.baseUrl}/api/learner/progress`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(outageProgressRes.status, 503);
    setOutage(false);

    // 13. Logout CSRF enforcement & cookie clearing
    const csrfBlockedLogout = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
    });
    assert.equal(csrfBlockedLogout.status, 403);

    const validLogout = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenA}`,
        'X-Requested-With': 'LearnMate',
      },
    });
    assert.equal(validLogout.status, 200);
    const clearedCookies = validLogout.headers.getSetCookie();
    assert.ok(clearedCookies.some((c) => c.includes('lm_sb_access=') && c.includes('Max-Age=0')));

    // Token A should now be revoked
    const postLogoutProgress = await fetch(`${srv.baseUrl}/api/learner/progress`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(postLogoutProgress.status, 401);
  } finally {
    await srv.close();
  }
});

test('Unconfigured Supabase returns honest 503 on protected routes while keeping guest routes working', async () => {
  const unconfiguredAuth: SupabaseAuthService = {
    isConfigured: () => false,
    signUp: async () => {
      throw new AuthServiceError('Not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    },
    signInWithPassword: async () => {
      throw new AuthServiceError('Not configured', 503, 'SUPABASE_NOT_CONFIGURED');
    },
    refreshSession: async () => null,
    verifyAccessToken: async () => null,
    signOut: async () => undefined,
  };
  const unconfiguredRepo = createSupabaseLearnerRepository(() => null);
  const srv = await startTestServer({
    authService: unconfiguredAuth,
    learnerRepository: unconfiguredRepo,
  });

  try {
    const sessionRes = await fetch(`${srv.baseUrl}/api/auth/session`);
    assert.equal(sessionRes.status, 200);
    const sessionBody = (await sessionRes.json()) as {
      authenticated: boolean;
      supabaseConfigured: boolean;
    };
    assert.equal(sessionBody.authenticated, false);
    assert.equal(sessionBody.supabaseConfigured, false);

    const progressRes = await fetch(`${srv.baseUrl}/api/learner/progress`);
    assert.equal(progressRes.status, 503);

    const curriculumRes = await fetch(`${srv.baseUrl}/api/curriculum`);
    assert.equal(curriculumRes.status, 200);
  } finally {
    await srv.close();
  }
});
