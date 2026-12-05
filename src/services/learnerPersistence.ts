import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';
import type { AssessmentLevel, PracticeModeId, TutorLanguage } from '../types/practice';
import type { CodingLabMode, CodingLanguage } from '../types/codingLab';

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
  type LearnerWorkspaceSnapshot,
  type MasteryLevel,
  type PersistedCodingSubmission,
  type PersistedLearnerProfile,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
} from './learnerDomain';

export {
  BLUEPRINT_LIMITS,
  addDaysToIsoDate,
  computeMasteryScore,
  computeNextSpacedRepetition,
  computeUpdatedStreak,
  formatIsoDate,
  sanitizeBoundedStringArray,
  sanitizeId,
  sanitizeSlug,
  type LearnerWorkspaceSnapshot,
  type MasteryLevel,
  type PersistedCodingSubmission,
  type PersistedLearnerProfile,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
};

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export async function syncLearnerProfileOnSignIn(
  user: User,
  preferredLanguage: TutorLanguage,
): Promise<PersistedLearnerProfile> {
  const uid = sanitizeId(user.uid, 'user');
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const todayIso = formatIsoDate();
  const displayName = (user.displayName?.trim() || user.email?.split('@')[0] || 'Learner').slice(
    0,
    BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH,
  );
  const email = (user.email?.trim() || '').slice(0, BLUEPRINT_LIMITS.MAX_EMAIL_LENGTH);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid,
        displayName,
        email,
        preferredLanguage,
        streakDays: 1,
        lastActiveDate: todayIso,
        totalSessions: 0,
        totalCodingAttempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid,
        displayName,
        email,
        preferredLanguage,
        streakDays: 1,
        lastActiveDate: todayIso,
        totalSessions: 0,
        totalCodingAttempts: 0,
      };
    }

    const data = existingSnap.data();
    const nextStreak = computeUpdatedStreak(
      typeof data.streakDays === 'number' ? data.streakDays : 1,
      typeof data.lastActiveDate === 'string' ? data.lastActiveDate : null,
      todayIso,
    );
    const totalSessions = typeof data.totalSessions === 'number' ? data.totalSessions : 0;
    const totalCodingAttempts =
      typeof data.totalCodingAttempts === 'number' ? data.totalCodingAttempts : 0;
    const savedLang: TutorLanguage = data.preferredLanguage === 'hi' ? 'hi' : 'en';

    if (data.lastActiveDate !== todayIso || data.displayName !== displayName) {
      await updateDoc(ref, {
        displayName,
        preferredLanguage: savedLang,
        streakDays: nextStreak,
        lastActiveDate: todayIso,
        totalSessions,
        totalCodingAttempts,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid,
      displayName,
      email: typeof data.email === 'string' ? data.email : email,
      preferredLanguage: savedLang,
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalSessions,
      totalCodingAttempts,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadLearnerWorkspaceData(
  uid: string,
): Promise<LearnerWorkspaceSnapshot> {
  const safeUid = sanitizeId(uid, 'user');
  const profilePath = `users/${safeUid}`;
  const sessionsPath = `users/${safeUid}/practiceSessions`;
  const codingPath = `users/${safeUid}/codingSubmissions`;
  const masteryPath = `users/${safeUid}/topicMastery`;

  let profile: PersistedLearnerProfile | null = null;
  try {
    const profileSnap = await getDoc(doc(db, 'users', safeUid));
    if (profileSnap.exists()) {
      const d = profileSnap.data();
      profile = {
        uid: safeUid,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Learner',
        email: typeof d.email === 'string' ? d.email : '',
        preferredLanguage: d.preferredLanguage === 'hi' ? 'hi' : 'en',
        streakDays: typeof d.streakDays === 'number' ? d.streakDays : 1,
        lastActiveDate:
          typeof d.lastActiveDate === 'string' ? d.lastActiveDate : formatIsoDate(),
        totalSessions: typeof d.totalSessions === 'number' ? d.totalSessions : 0,
        totalCodingAttempts:
          typeof d.totalCodingAttempts === 'number' ? d.totalCodingAttempts : 0,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  let sessions: PersistedPracticeSession[] = [];
  try {
    const sessionsQuery = query(
      collection(db, 'users', safeUid, 'practiceSessions'),
      where('userId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const sessionsSnap = await getDocs(sessionsQuery);
    sessions = sessionsSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        sessionId: typeof d.sessionId === 'string' ? d.sessionId : snap.id,
        userId: safeUid,
        subjectId: typeof d.subjectId === 'string' ? d.subjectId : 'algorithms',
        topicId: typeof d.topicId === 'string' ? d.topicId : 'binary-search',
        mode: (d.mode as PracticeModeId) ?? 'full_trace',
        language: d.language === 'hi' ? 'hi' : 'en',
        runNumber: typeof d.runNumber === 'number' ? d.runNumber : 1,
        turnsUsed: typeof d.turnsUsed === 'number' ? d.turnsUsed : 1,
        hintsUsed: typeof d.hintsUsed === 'number' ? d.hintsUsed : 0,
        clarificationUsed: Boolean(d.clarificationUsed),
        showSolutionUsed: Boolean(d.showSolutionUsed),
        assessmentLevel:
          (d.assessmentLevel as AssessmentLevel) ?? 'Getting Started',
        checkpointsMet: typeof d.checkpointsMet === 'number' ? d.checkpointsMet : 0,
        checkpointsTotal:
          typeof d.checkpointsTotal === 'number' ? d.checkpointsTotal : 4,
        detectedMisconceptionIds: Array.isArray(d.detectedMisconceptionIds)
          ? (d.detectedMisconceptionIds as string[])
          : [],
        correctedMisconceptionIds: Array.isArray(d.correctedMisconceptionIds)
          ? (d.correctedMisconceptionIds as string[])
          : [],
        status: 'completed',
        createdAtIso: timestampToIso(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sessionsPath);
  }

  let codingSubmissions: PersistedCodingSubmission[] = [];
  try {
    const codingQuery = query(
      collection(db, 'users', safeUid, 'codingSubmissions'),
      where('userId', '==', safeUid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const codingSnap = await getDocs(codingQuery);
    codingSubmissions = codingSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        submissionId: typeof d.submissionId === 'string' ? d.submissionId : snap.id,
        userId: safeUid,
        topicId: typeof d.topicId === 'string' ? d.topicId : 'binary-search',
        language: d.language === 'python' ? 'python' : 'java',
        mode: (d.mode as CodingLabMode) ?? 'guided',
        code: typeof d.code === 'string' ? d.code : '',
        passedCount: typeof d.passedCount === 'number' ? d.passedCount : 0,
        totalCount: typeof d.totalCount === 'number' ? d.totalCount : 4,
        allPassed: Boolean(d.allPassed),
        infiniteLoopDetected: Boolean(d.infiniteLoopDetected),
        hasAiReview: Boolean(d.hasAiReview),
        reviewSummary: typeof d.reviewSummary === 'string' ? d.reviewSummary : '',
        createdAtIso: timestampToIso(d.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, codingPath);
  }

  const topicMastery: Record<string, PersistedTopicMastery> = {};
  try {
    const masteryQuery = query(
      collection(db, 'users', safeUid, 'topicMastery'),
      where('userId', '==', safeUid),
      limit(20),
    );
    const masterySnap = await getDocs(masteryQuery);
    for (const snap of masterySnap.docs) {
      const d = snap.data();
      const topicId = typeof d.topicId === 'string' ? d.topicId : snap.id;
      topicMastery[topicId] = {
        topicId,
        subjectId: typeof d.subjectId === 'string' ? d.subjectId : 'algorithms',
        userId: safeUid,
        masteryScore: typeof d.masteryScore === 'number' ? d.masteryScore : 0,
        masteryLevel: (d.masteryLevel as MasteryLevel) ?? 'Not Started',
        sessionsCompleted:
          typeof d.sessionsCompleted === 'number' ? d.sessionsCompleted : 0,
        codingPassed: Boolean(d.codingPassed),
        activeMisconceptions: Array.isArray(d.activeMisconceptions)
          ? (d.activeMisconceptions as string[])
          : [],
        nextReviewAt:
          typeof d.nextReviewAt === 'string' ? d.nextReviewAt : formatIsoDate(),
        reviewIntervalDays:
          typeof d.reviewIntervalDays === 'number' ? d.reviewIntervalDays : 1,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, masteryPath);
  }

  return { profile, sessions, codingSubmissions, topicMastery };
}

export async function recordCompletedPracticeSession(
  uid: string,
  profile: PersistedLearnerProfile,
  existingMastery: PersistedTopicMastery | undefined,
  input: {
    sessionId: string;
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
  },
): Promise<{
  session: PersistedPracticeSession;
  updatedProfile: PersistedLearnerProfile;
  updatedMastery: PersistedTopicMastery;
}> {
  const safeUid = sanitizeId(uid, 'user');
  const safeSessionId = sanitizeId(input.sessionId, 'session');
  const safeSubjectId = sanitizeSlug(input.subjectId, 'algorithms');
  const safeTopicId = sanitizeSlug(input.topicId, 'binary-search');
  const todayIso = formatIsoDate();

  const detectedIds = sanitizeBoundedStringArray(input.detectedMisconceptionIds);
  const correctedIds = sanitizeBoundedStringArray(input.correctedMisconceptionIds);
  const totalCheckpoints = Math.max(1, Math.min(10, Math.round(input.checkpointsTotal)));
  const metCheckpoints = Math.max(
    0,
    Math.min(totalCheckpoints, Math.round(input.checkpointsMet)),
  );

  const sessionPath = `users/${safeUid}/practiceSessions/${safeSessionId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'practiceSessions', safeSessionId), {
      sessionId: safeSessionId,
      userId: safeUid,
      subjectId: safeSubjectId,
      topicId: safeTopicId,
      mode: input.mode,
      language: input.language,
      runNumber: Math.max(1, Math.min(10_000, Math.round(input.runNumber))),
      turnsUsed: Math.max(1, Math.min(3, Math.round(input.turnsUsed))),
      hintsUsed: Math.max(0, Math.min(2, Math.round(input.hintsUsed))),
      clarificationUsed: Boolean(input.clarificationUsed),
      showSolutionUsed: Boolean(input.showSolutionUsed),
      assessmentLevel: input.assessmentLevel,
      checkpointsMet: metCheckpoints,
      checkpointsTotal: totalCheckpoints,
      detectedMisconceptionIds: detectedIds,
      correctedMisconceptionIds: correctedIds,
      status: 'completed',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, sessionPath);
  }

  const nextStreak = computeUpdatedStreak(
    profile.streakDays,
    profile.lastActiveDate,
    todayIso,
  );
  const nextTotalSessions = Math.min(100_000, profile.totalSessions + 1);
  const profilePath = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalSessions: nextTotalSessions,
      totalCodingAttempts: profile.totalCodingAttempts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }

  const unresolvedSet = new Set(existingMastery?.activeMisconceptions ?? []);
  for (const id of detectedIds) {
    unresolvedSet.add(id);
  }
  for (const id of correctedIds) {
    unresolvedSet.delete(id);
  }
  const activeMisconceptions = sanitizeBoundedStringArray(Array.from(unresolvedSet));

  const { masteryScore, masteryLevel } = computeMasteryScore({
    previousScore: existingMastery?.masteryScore ?? 0,
    assessmentLevel: input.assessmentLevel,
    checkpointsMet: metCheckpoints,
    checkpointsTotal: totalCheckpoints,
    codingPassed: existingMastery?.codingPassed ?? false,
  });

  const { reviewIntervalDays, nextReviewAt } = computeNextSpacedRepetition(
    input.assessmentLevel,
    existingMastery?.reviewIntervalDays ?? 1,
    todayIso,
  );

  const sessionsCompleted = Math.min(
    10_000,
    (existingMastery?.sessionsCompleted ?? 0) + 1,
  );
  const masteryPath = `users/${safeUid}/topicMastery/${safeTopicId}`;
  const masteryRef = doc(db, 'users', safeUid, 'topicMastery', safeTopicId);
  try {
    if (!existingMastery) {
      await setDoc(masteryRef, {
        topicId: safeTopicId,
        subjectId: safeSubjectId,
        userId: safeUid,
        masteryScore,
        masteryLevel,
        sessionsCompleted,
        codingPassed: false,
        activeMisconceptions,
        nextReviewAt,
        reviewIntervalDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(masteryRef, {
        masteryScore,
        masteryLevel,
        sessionsCompleted,
        activeMisconceptions,
        nextReviewAt,
        reviewIntervalDays,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingMastery ? OperationType.UPDATE : OperationType.CREATE,
      masteryPath,
    );
  }

  return {
    session: {
      sessionId: safeSessionId,
      userId: safeUid,
      subjectId: safeSubjectId,
      topicId: safeTopicId,
      mode: input.mode,
      language: input.language,
      runNumber: input.runNumber,
      turnsUsed: input.turnsUsed,
      hintsUsed: input.hintsUsed,
      clarificationUsed: input.clarificationUsed,
      showSolutionUsed: input.showSolutionUsed,
      assessmentLevel: input.assessmentLevel,
      checkpointsMet: metCheckpoints,
      checkpointsTotal: totalCheckpoints,
      detectedMisconceptionIds: detectedIds,
      correctedMisconceptionIds: correctedIds,
      status: 'completed',
      createdAtIso: new Date().toISOString(),
    },
    updatedProfile: {
      ...profile,
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalSessions: nextTotalSessions,
    },
    updatedMastery: {
      topicId: safeTopicId,
      subjectId: safeSubjectId,
      userId: safeUid,
      masteryScore,
      masteryLevel,
      sessionsCompleted,
      codingPassed: existingMastery?.codingPassed ?? false,
      activeMisconceptions,
      nextReviewAt,
      reviewIntervalDays,
    },
  };
}

export async function recordCodingLabSubmission(
  uid: string,
  profile: PersistedLearnerProfile,
  existingMastery: PersistedTopicMastery | undefined,
  input: {
    topicId: string;
    subjectId: string;
    language: CodingLanguage;
    mode: CodingLabMode;
    code: string;
    passedCount: number;
    totalCount: number;
    allPassed: boolean;
    infiniteLoopDetected: boolean;
    hasAiReview: boolean;
    reviewSummary: string;
  },
): Promise<{
  submission: PersistedCodingSubmission;
  updatedProfile: PersistedLearnerProfile;
  updatedMastery: PersistedTopicMastery;
}> {
  const safeUid = sanitizeId(uid, 'user');
  const safeTopicId = sanitizeSlug(input.topicId, 'binary-search');
  const safeSubjectId = sanitizeSlug(input.subjectId, 'algorithms');
  const submissionId = sanitizeId(
    `code_${input.language}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    'code',
  );
  const todayIso = formatIsoDate();

  const totalCount = Math.max(1, Math.min(20, Math.round(input.totalCount)));
  const passedCount = Math.max(
    0,
    Math.min(totalCount, Math.round(input.passedCount)),
  );
  const allPassed = passedCount === totalCount && Boolean(input.allPassed);
  const safeCode = (input.code.trim() ? input.code : '// empty').slice(
    0,
    BLUEPRINT_LIMITS.MAX_CODE_LENGTH,
  );
  const safeSummary = input.reviewSummary
    .trim()
    .slice(0, BLUEPRINT_LIMITS.MAX_REVIEW_SUMMARY_LENGTH);

  const submissionPath = `users/${safeUid}/codingSubmissions/${submissionId}`;
  try {
    await setDoc(doc(db, 'users', safeUid, 'codingSubmissions', submissionId), {
      submissionId,
      userId: safeUid,
      topicId: safeTopicId,
      language: input.language,
      mode: input.mode,
      code: safeCode,
      passedCount,
      totalCount,
      allPassed,
      infiniteLoopDetected: Boolean(input.infiniteLoopDetected),
      hasAiReview: Boolean(input.hasAiReview),
      reviewSummary: safeSummary,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, submissionPath);
  }

  const nextStreak = computeUpdatedStreak(
    profile.streakDays,
    profile.lastActiveDate,
    todayIso,
  );
  const nextCodingAttempts = Math.min(100_000, profile.totalCodingAttempts + 1);
  const profilePath = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalSessions: profile.totalSessions,
      totalCodingAttempts: nextCodingAttempts,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }

  const nextCodingPassed = Boolean(existingMastery?.codingPassed || allPassed);
  const { masteryScore, masteryLevel } = computeMasteryScore({
    previousScore: existingMastery?.masteryScore ?? 0,
    codingPassed: nextCodingPassed,
  });
  const reviewIntervalDays = existingMastery?.reviewIntervalDays ?? (nextCodingPassed ? 3 : 1);
  const nextReviewAt =
    existingMastery?.nextReviewAt ?? addDaysToIsoDate(todayIso, reviewIntervalDays);

  const masteryPath = `users/${safeUid}/topicMastery/${safeTopicId}`;
  const masteryRef = doc(db, 'users', safeUid, 'topicMastery', safeTopicId);
  try {
    if (!existingMastery) {
      await setDoc(masteryRef, {
        topicId: safeTopicId,
        subjectId: safeSubjectId,
        userId: safeUid,
        masteryScore,
        masteryLevel,
        sessionsCompleted: 0,
        codingPassed: nextCodingPassed,
        activeMisconceptions: [],
        nextReviewAt,
        reviewIntervalDays,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(masteryRef, {
        masteryScore,
        masteryLevel,
        codingPassed: nextCodingPassed,
        nextReviewAt,
        reviewIntervalDays,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingMastery ? OperationType.UPDATE : OperationType.CREATE,
      masteryPath,
    );
  }

  return {
    submission: {
      submissionId,
      userId: safeUid,
      topicId: safeTopicId,
      language: input.language,
      mode: input.mode,
      code: safeCode,
      passedCount,
      totalCount,
      allPassed,
      infiniteLoopDetected: Boolean(input.infiniteLoopDetected),
      hasAiReview: Boolean(input.hasAiReview),
      reviewSummary: safeSummary,
      createdAtIso: new Date().toISOString(),
    },
    updatedProfile: {
      ...profile,
      streakDays: nextStreak,
      lastActiveDate: todayIso,
      totalCodingAttempts: nextCodingAttempts,
    },
    updatedMastery: {
      topicId: safeTopicId,
      subjectId: safeSubjectId,
      userId: safeUid,
      masteryScore,
      masteryLevel,
      sessionsCompleted: existingMastery?.sessionsCompleted ?? 0,
      codingPassed: nextCodingPassed,
      activeMisconceptions: existingMastery?.activeMisconceptions ?? [],
      nextReviewAt,
      reviewIntervalDays,
    },
  };
}

export async function updateLearnerLanguagePreference(
  uid: string,
  displayName: string,
  language: TutorLanguage,
): Promise<void> {
  const safeUid = sanitizeId(uid, 'user');
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: displayName.slice(0, BLUEPRINT_LIMITS.MAX_DISPLAY_NAME_LENGTH),
      preferredLanguage: language,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
