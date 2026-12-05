import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  loadLearnerWorkspaceData,
  recordCodingLabSubmission,
  recordCompletedPracticeSession,
  syncLearnerProfileOnSignIn,
  updateLearnerLanguagePreference,
  type LearnerWorkspaceSnapshot,
  type PersistedCodingSubmission,
  type PersistedLearnerProfile,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
} from '../services/learnerPersistence';
import type { AssessmentLevel, PracticeModeId, TutorLanguage } from '../types/practice';
import type { CodingLabMode, CodingLanguage } from '../types/codingLab';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isSyncingData: boolean;
  profile: PersistedLearnerProfile | null;
  sessions: PersistedPracticeSession[];
  codingSubmissions: PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  getIdTokenInMemory: () => Promise<string | null>;
  persistPracticeSession: (input: {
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
  }) => Promise<void>;
  persistCodingSubmission: (input: {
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
  }) => Promise<void>;
  persistLanguagePreference: (language: TutorLanguage) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const EMPTY_WORKSPACE: LearnerWorkspaceSnapshot = {
  profile: null,
  sessions: [],
  codingSubmissions: [],
  topicMastery: {},
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSyncingData, setIsSyncingData] = useState(false);
  const [workspace, setWorkspace] =
    useState<LearnerWorkspaceSnapshot>(EMPTY_WORKSPACE);

  // Keep latest token strictly in memory (never localStorage)
  const inMemoryTokenRef = useRef<string | null>(null);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        inMemoryTokenRef.current = null;
        setWorkspace(EMPTY_WORKSPACE);
        setIsSyncingData(false);
        return;
      }

      setIsSyncingData(true);
      try {
        inMemoryTokenRef.current = await nextUser.getIdToken();
        const syncedProfile = await syncLearnerProfileOnSignIn(nextUser, 'en');
        const loaded = await loadLearnerWorkspaceData(nextUser.uid);
        setWorkspace({
          profile: loaded.profile ?? syncedProfile,
          sessions: loaded.sessions,
          codingSubmissions: loaded.codingSubmissions,
          topicMastery: loaded.topicMastery,
        });
      } catch (error) {
        console.error('Failed to synchronize learner progress:', error);
        setAuthError(
          'Signed in, but your saved learning history could not be loaded right now. You can continue practicing normally.',
        );
      } finally {
        setIsSyncingData(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request'
      ) {
        setAuthError(
          'Unable to complete Google sign-in right now. You can keep using LearnMate in guest mode.',
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [isSigningIn]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      inMemoryTokenRef.current = null;
      setWorkspace(EMPTY_WORKSPACE);
    } catch {
      setAuthError('Unable to sign out right now. Please try again.');
    }
  }, []);

  const getIdTokenInMemory = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) {
      inMemoryTokenRef.current = null;
      return null;
    }
    try {
      const token = await auth.currentUser.getIdToken();
      inMemoryTokenRef.current = token;
      return token;
    } catch {
      return inMemoryTokenRef.current;
    }
  }, []);

  const persistPracticeSession = useCallback<
    AuthContextValue['persistPracticeSession']
  >(async (input) => {
    const activeUser = auth.currentUser;
    const currentProfile = workspaceRef.current.profile;
    if (!activeUser || !currentProfile) {
      return;
    }
    try {
      const existingMastery = workspaceRef.current.topicMastery[input.topicId];
      const result = await recordCompletedPracticeSession(
        activeUser.uid,
        currentProfile,
        existingMastery,
        input,
      );
      setWorkspace((prev) => ({
        profile: result.updatedProfile,
        sessions: [result.session, ...prev.sessions].slice(0, 25),
        codingSubmissions: prev.codingSubmissions,
        topicMastery: {
          ...prev.topicMastery,
          [result.updatedMastery.topicId]: result.updatedMastery,
        },
      }));
    } catch (error) {
      console.error('Failed to persist practice session:', error);
    }
  }, []);

  const persistCodingSubmission = useCallback<
    AuthContextValue['persistCodingSubmission']
  >(async (input) => {
    const activeUser = auth.currentUser;
    const currentProfile = workspaceRef.current.profile;
    if (!activeUser || !currentProfile) {
      return;
    }
    try {
      const existingMastery = workspaceRef.current.topicMastery[input.topicId];
      const result = await recordCodingLabSubmission(
        activeUser.uid,
        currentProfile,
        existingMastery,
        input,
      );
      setWorkspace((prev) => ({
        profile: result.updatedProfile,
        sessions: prev.sessions,
        codingSubmissions: [result.submission, ...prev.codingSubmissions].slice(
          0,
          25,
        ),
        topicMastery: {
          ...prev.topicMastery,
          [result.updatedMastery.topicId]: result.updatedMastery,
        },
      }));
    } catch (error) {
      console.error('Failed to persist coding submission:', error);
    }
  }, []);

  const persistLanguagePreference = useCallback(
    async (language: TutorLanguage) => {
      const activeUser = auth.currentUser;
      const currentProfile = workspaceRef.current.profile;
      if (!activeUser || !currentProfile) {
        return;
      }
      if (currentProfile.preferredLanguage === language) {
        return;
      }
      try {
        await updateLearnerLanguagePreference(
          activeUser.uid,
          currentProfile.displayName,
          language,
        );
        setWorkspace((prev) => ({
          ...prev,
          profile: prev.profile
            ? { ...prev.profile, preferredLanguage: language }
            : null,
        }));
      } catch (error) {
        console.error('Failed to persist language preference:', error);
      }
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isSigningIn,
      authError,
      isSyncingData,
      profile: workspace.profile,
      sessions: workspace.sessions,
      codingSubmissions: workspace.codingSubmissions,
      topicMastery: workspace.topicMastery,
      signInWithGoogle,
      signOutUser,
      clearAuthError: () => setAuthError(null),
      getIdTokenInMemory,
      persistPracticeSession,
      persistCodingSubmission,
      persistLanguagePreference,
    }),
    [
      user,
      authReady,
      isSigningIn,
      authError,
      isSyncingData,
      workspace.profile,
      workspace.sessions,
      workspace.codingSubmissions,
      workspace.topicMastery,
      signInWithGoogle,
      signOutUser,
      getIdTokenInMemory,
      persistPracticeSession,
      persistCodingSubmission,
      persistLanguagePreference,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
