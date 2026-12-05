import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  addDaysToIsoDate,
  computeMasteryScore,
  computeNextSpacedRepetition,
  computeUpdatedStreak,
  sanitizeBoundedStringArray,
  sanitizeId,
  sanitizeSlug,
} from '../src/services/learnerDomain.ts';

const ROOT_DIR = process.cwd();
const RULES_TEXT = fs.readFileSync(path.join(ROOT_DIR, 'firestore.rules'), 'utf8');
const BLUEPRINT = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'firebase-blueprint.json'), 'utf8'),
) as {
  entities: Record<
    string,
    {
      properties: Record<string, unknown>;
      required: string[];
    }
  >;
  firestore: Record<string, { schema: string; description: string }>;
};
const SECURITY_SPEC = fs.readFileSync(
  path.join(ROOT_DIR, 'security_spec.md'),
  'utf8',
);

// Mirror of the Firestore rule invariants to verify all 12 Dirty Dozen payloads deterministically
interface MockAuth {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function validateProfileCreate(
  auth: MockAuth | null,
  pathUserId: string,
  data: Record<string, unknown>,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || auth.uid !== pathUserId) return false;
  if (!BLUEPRINT_LIMITS.ID_PATTERN.test(pathUserId)) return false;

  const allowedKeys = new Set([
    'uid',
    'displayName',
    'email',
    'preferredLanguage',
    'streakDays',
    'lastActiveDate',
    'totalSessions',
    'totalCodingAttempts',
    'createdAt',
    'updatedAt',
  ]);
  const keys = Object.keys(data);
  if (keys.length !== allowedKeys.size) return false;
  if (!keys.every((k) => allowedKeys.has(k))) return false;

  return (
    data.uid === auth.uid &&
    data.email === auth.email &&
    typeof data.displayName === 'string' &&
    data.displayName.length >= 1 &&
    data.displayName.length <= BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH &&
    (data.preferredLanguage === 'en' || data.preferredLanguage === 'hi') &&
    typeof data.streakDays === 'number' &&
    Number.isInteger(data.streakDays) &&
    data.streakDays >= 0 &&
    data.streakDays <= 10_000 &&
    typeof data.lastActiveDate === 'string' &&
    BLUEPRINT_LIMITS.DATE_PATTERN.test(data.lastActiveDate) &&
    typeof data.totalSessions === 'number' &&
    Number.isInteger(data.totalSessions) &&
    data.totalSessions >= 0 &&
    data.totalSessions <= 100_000 &&
    typeof data.totalCodingAttempts === 'number' &&
    Number.isInteger(data.totalCodingAttempts) &&
    data.totalCodingAttempts >= 0 &&
    data.totalCodingAttempts <= 100_000 &&
    data.createdAt === serverTimeMs &&
    data.updatedAt === serverTimeMs
  );
}

function validateCodingSubmissionCreate(
  auth: MockAuth | null,
  pathUserId: string,
  submissionId: string,
  data: Record<string, unknown>,
  parentExists: boolean,
  serverTimeMs: number,
): boolean {
  if (!auth || !auth.emailVerified || auth.uid !== pathUserId || !parentExists) {
    return false;
  }
  if (
    !BLUEPRINT_LIMITS.ID_PATTERN.test(pathUserId) ||
    !BLUEPRINT_LIMITS.ID_PATTERN.test(submissionId)
  ) {
    return false;
  }
  const requiredKeys = [
    'submissionId',
    'userId',
    'topicId',
    'language',
    'mode',
    'code',
    'passedCount',
    'totalCount',
    'allPassed',
    'infiniteLoopDetected',
    'hasAiReview',
    'reviewSummary',
    'createdAt',
  ];
  if (
    Object.keys(data).length !== requiredKeys.length ||
    !requiredKeys.every((k) => k in data)
  ) {
    return false;
  }
  const passedCount = data.passedCount;
  const totalCount = data.totalCount;
  return (
    data.submissionId === submissionId &&
    data.userId === auth.uid &&
    typeof data.topicId === 'string' &&
    BLUEPRINT_LIMITS.SLUG_PATTERN.test(data.topicId) &&
    (data.language === 'java' || data.language === 'python') &&
    (data.mode === 'guided' || data.mode === 'independent' || data.mode === 'debug') &&
    typeof data.code === 'string' &&
    data.code.length >= 1 &&
    data.code.length <= BLUEPRINT_LIMITS.MAX_CODE_LENGTH &&
    typeof passedCount === 'number' &&
    Number.isInteger(passedCount) &&
    passedCount >= 0 &&
    passedCount <= 20 &&
    typeof totalCount === 'number' &&
    Number.isInteger(totalCount) &&
    totalCount >= 1 &&
    totalCount <= 20 &&
    passedCount <= totalCount &&
    typeof data.allPassed === 'boolean' &&
    data.allPassed === (passedCount === totalCount) &&
    typeof data.infiniteLoopDetected === 'boolean' &&
    typeof data.hasAiReview === 'boolean' &&
    typeof data.reviewSummary === 'string' &&
    data.reviewSummary.length <= BLUEPRINT_LIMITS.MAX_REVIEW_SUMMARY_LENGTH &&
    data.createdAt === serverTimeMs
  );
}

describe('Firestore Security Rules & Blueprint Invariants', () => {
  it('enforces Pillar 0 global default-deny catch-all and excludes blanket signed-in list rules', () => {
    assert.match(
      RULES_TEXT,
      /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/,
    );
    assert.doesNotMatch(RULES_TEXT, /allow list:\s*if isSignedIn\(\);/);
    assert.match(RULES_TEXT, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  });

  it('requires verified email ownership, email integrity, and parentUserExists Master Gate', () => {
    assert.match(RULES_TEXT, /request\.auth\.token\.email_verified == true/);
    assert.match(RULES_TEXT, /data\.email == request\.auth\.token\.email/);
    assert.match(RULES_TEXT, /incoming\(\)\.email == existing\(\)\.email/);
    assert.match(
      RULES_TEXT,
      /function parentUserExists\(userId\)\s*\{\s*return exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\);\s*\}/,
    );
    const parentGateMatches = RULES_TEXT.match(/parentUserExists\(userId\)/g) ?? [];
    // 1 function definition + 4 enforcement sites (practiceSessions create, codingSubmissions create, topicMastery create & update)
    assert.ok(parentGateMatches.length >= 5);
  });

  it('enforces strict hasAll/hasOnly blueprints, server timestamps, coding pass integrity, and terminal state locking', () => {
    assert.ok(BLUEPRINT.entities.LearnerProfile);
    assert.ok(BLUEPRINT.entities.PracticeSession);
    assert.ok(BLUEPRINT.entities.CodingSubmission);
    assert.ok(BLUEPRINT.entities.TopicMastery);

    assert.match(RULES_TEXT, /match \/users\/\{userId\}/);
    assert.match(RULES_TEXT, /match \/practiceSessions\/\{sessionId\}/);
    assert.match(RULES_TEXT, /match \/codingSubmissions\/\{submissionId\}/);
    assert.match(RULES_TEXT, /match \/topicMastery\/\{topicId\}/);

    assert.match(RULES_TEXT, /data\.allPassed == \(data\.passedCount == data\.totalCount\)/);
    assert.match(RULES_TEXT, /incoming\(\)\.createdAt == request\.time/);
    assert.match(RULES_TEXT, /incoming\(\)\.updatedAt == request\.time/);
    assert.match(RULES_TEXT, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

    // Terminal state locking on immutable evidence collections
    const immutableMatches =
      RULES_TEXT.match(/allow update: if false;\s*allow delete: if false;/g) ?? [];
    assert.equal(immutableMatches.length, 2);
  });

  it('documents all 12 Dirty Dozen adversarial test cases in security_spec.md and rejects them under rule invariants', () => {
    for (let i = 1; i <= 12; i++) {
      assert.ok(
        SECURITY_SPEC.includes(`${i}.`),
        `security_spec.md should document adversarial payload #${i}`,
      );
    }

    const now = 1_700_000_000_000;
    const alice: MockAuth = {
      uid: 'user_alice',
      email: 'alice@example.com',
      emailVerified: true,
    };
    const validProfile = {
      uid: 'user_alice',
      displayName: 'Alice',
      email: 'alice@example.com',
      preferredLanguage: 'en',
      streakDays: 1,
      lastActiveDate: '2026-12-05',
      totalSessions: 0,
      totalCodingAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };

    // Valid baseline succeeds
    assert.equal(validateProfileCreate(alice, 'user_alice', validProfile, now), true);

    // #1 Unauthenticated write blocked
    assert.equal(validateProfileCreate(null, 'user_alice', validProfile, now), false);

    // #2 Unverified email blocked
    assert.equal(
      validateProfileCreate(
        { ...alice, emailVerified: false },
        'user_alice',
        validProfile,
        now,
      ),
      false,
    );

    // #3 Cross-tenant UID spoofing blocked
    assert.equal(validateProfileCreate(alice, 'user_bob', validProfile, now), false);

    // #4 Extra unexpected field / privilege escalation blocked
    assert.equal(
      validateProfileCreate(
        alice,
        'user_alice',
        { ...validProfile, role: 'admin' },
        now,
      ),
      false,
    );

    // #5 Spoofed email mismatched from auth token blocked
    assert.equal(
      validateProfileCreate(
        alice,
        'user_alice',
        { ...validProfile, email: 'victim@example.com' },
        now,
      ),
      false,
    );

    // #6 Forged client timestamp blocked
    assert.equal(
      validateProfileCreate(
        alice,
        'user_alice',
        { ...validProfile, createdAt: now - 86_400_000 },
        now,
      ),
      false,
    );

    // #7 Volumetric string DoS blocked (>120 chars displayName)
    assert.equal(
      validateProfileCreate(
        alice,
        'user_alice',
        { ...validProfile, displayName: 'A'.repeat(121) },
        now,
      ),
      false,
    );

    // #8 Coding submission without parent user document blocked (Master Gate)
    const validCoding = {
      submissionId: 'sub_001',
      userId: 'user_alice',
      topicId: 'binary-search',
      language: 'java',
      mode: 'guided',
      code: 'class Main {}',
      passedCount: 6,
      totalCount: 6,
      allPassed: true,
      infiniteLoopDetected: false,
      hasAiReview: false,
      reviewSummary: '',
      createdAt: now,
    };
    assert.equal(
      validateCodingSubmissionCreate(alice, 'user_alice', 'sub_001', validCoding, true, now),
      true,
    );
    assert.equal(
      validateCodingSubmissionCreate(alice, 'user_alice', 'sub_001', validCoding, false, now),
      false,
    );

    // #9 Forged allPassed flag when passedCount < totalCount blocked
    assert.equal(
      validateCodingSubmissionCreate(
        alice,
        'user_alice',
        'sub_001',
        { ...validCoding, passedCount: 2, totalCount: 6, allPassed: true },
        true,
        now,
      ),
      false,
    );

    // #10 Oversized code payload (> 8000 chars) blocked
    assert.equal(
      validateCodingSubmissionCreate(
        alice,
        'user_alice',
        'sub_001',
        { ...validCoding, code: 'x'.repeat(8001) },
        true,
        now,
      ),
      false,
    );

    // #11 Path traversal / invalid document ID blocked
    assert.equal(
      validateCodingSubmissionCreate(
        alice,
        'user_alice',
        '../evil',
        { ...validCoding, submissionId: '../evil' },
        true,
        now,
      ),
      false,
    );

    // #12 Invalid language enum blocked
    assert.equal(
      validateCodingSubmissionCreate(
        alice,
        'user_alice',
        'sub_001',
        { ...validCoding, language: 'bash' },
        true,
        now,
      ),
      false,
    );
  });
});

describe('Learner Domain Blueprint Sanitization & Mastery Math', () => {
  it('sanitizes IDs, slugs, and bounded string arrays within blueprint limits', () => {
    assert.equal(sanitizeId('abc-123_XYZ', 'fallback'), 'abc-123_XYZ');
    assert.match(sanitizeId('bad/id?with spaces', 'sub'), /^[a-zA-Z0-9_-]+$/);
    assert.equal(sanitizeId('x'.repeat(200), 'sub').length, BLUEPRINT_LIMITS.MAX_ID_LENGTH);

    assert.equal(sanitizeSlug('Binary Search!!', 'fallback'), 'binary-search');
    assert.equal(sanitizeSlug('!!!', 'binary-search'), 'binary-search');

    const many = Array.from({ length: 20 }, (_, idx) => `  item_${idx}_${'z'.repeat(100)}  `);
    const bounded = sanitizeBoundedStringArray([...many, many[0]]);
    assert.equal(bounded.length, BLUEPRINT_LIMITS.MAX_ARRAY_ITEMS);
    assert.ok(bounded.every((item) => item.length <= BLUEPRINT_LIMITS.MAX_ARRAY_ITEM_LENGTH));
  });

  it('computes accurate streaks, spaced repetition intervals, and mastery scores', () => {
    assert.equal(computeUpdatedStreak(0, null, '2026-12-05'), 1);
    assert.equal(computeUpdatedStreak(4, '2026-12-05', '2026-12-05'), 4);
    assert.equal(computeUpdatedStreak(4, '2026-12-04', '2026-12-05'), 5);
    assert.equal(computeUpdatedStreak(4, '2026-12-01', '2026-12-05'), 1);

    assert.equal(addDaysToIsoDate('2026-12-05', 3), '2026-12-08');
    const masteredReview = computeNextSpacedRepetition('Demonstrated Understanding', 1, '2026-12-05');
    assert.equal(masteredReview.reviewIntervalDays, 3);
    assert.equal(masteredReview.nextReviewAt, '2026-12-08');

    const resetReview = computeNextSpacedRepetition('Getting Started', 6, '2026-12-05');
    assert.equal(resetReview.reviewIntervalDays, 1);
    assert.equal(resetReview.nextReviewAt, '2026-12-06');

    const score1 = computeMasteryScore({
      previousScore: 0,
      assessmentLevel: 'Demonstrated Understanding',
      checkpointsMet: 4,
      checkpointsTotal: 4,
    });
    assert.equal(score1.masteryScore, 100);
    assert.equal(score1.masteryLevel, 'Demonstrated Understanding');

    const score2 = computeMasteryScore({
      previousScore: 0,
      assessmentLevel: 'Developing',
      checkpointsMet: 2,
      checkpointsTotal: 4,
      codingPassed: true,
    });
    assert.ok(score2.masteryScore >= 85);
    assert.equal(score2.masteryLevel, 'Demonstrated Understanding');
  });
});
