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
import {
  LearnerApiError,
  fetchAuthStatus,
  fetchLearnerProgressApi,
  fetchRestoredSession,
  loginWithSupabaseApi,
  logoutSupabaseApi,
  signUpWithSupabaseApi,
  submitConceptCheckApi,
  updateLearnerPreferencesApi,
  type SupabaseUserInfo,
} from '../services/learnerApiClient';
import type { AssessmentLevel, PracticeModeId, TutorLanguage } from '../types/practice';
import type { CodingLabMode, CodingLanguage } from '../types/codingLab';

export type ActiveAuthProvider = 'supabase' | 'firebase' | null;

interface AuthContextValue {
  user: User | null;
  supabaseUser: SupabaseUserInfo | null;
  isAuthenticated: boolean;
  authProvider: ActiveAuthProvider;
  supabaseAuthConfigured: boolean;
  supabaseDatabaseConfigured: boolean;
  supabaseAccessToken: string | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  authInfoMessage: string | null;
  persistenceError: string | null;
  saveConfirmation: string | null;
  isSyncingData: boolean;
  profile: PersistedLearnerProfile | null;
  sessions: PersistedPracticeSession[];
  codingSubmissions: PersistedCodingSubmission[];
  topicMastery: Record<string, PersistedTopicMastery>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<{ ok: boolean; needsEmailConfirmation?: boolean }>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  clearPersistenceError: () => void;
  getIdTokenInMemory: () => Promise<string | null>;
  refreshSupabaseProgress: (overrideToken?: string | null) => Promise<void>;
  reportServerPersistence: (
    persistence?: { saved: boolean; error?: string },
    label?: string,
  ) => void;
  submitServerConceptCheck: (input: {
    topicId: string;
    answers: Record<string, number>;
  }) => Promise<boolean>;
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
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUserInfo | null>(null);
  const [supabaseAccessToken, setSupabaseAccessToken] = useState<string | null>(null);
  const [supabaseAuthConfigured, setSupabaseAuthConfigured] = useState(false);
  const [supabaseDatabaseConfigured, setSupabaseDatabaseConfigured] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfoMessage, setAuthInfoMessage] = useState<string | null>(null);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [saveConfirmation, setSaveConfirmation] = useState<string | null>(null);
  const [isSyncingData, setIsSyncingData] = useState(false);
  const [workspace, setWorkspace] =
    useState<LearnerWorkspaceSnapshot>(EMPTY_WORKSPACE);

  // Keep latest tokens strictly in memory (never localStorage)
  const inMemoryTokenRef = useRef<string | null>(null);
  const supabaseTokenRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  supabaseTokenRef.current = supabaseAccessToken;

  const showSaveNotice = useCallback((message: string) => {
    setSaveConfirmation(message);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      setSaveConfirmation(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const refreshSupabaseProgress = useCallback(
    async (overrideToken?: string | null) => {
      const token =
        overrideToken !== undefined ? overrideToken : supabaseTokenRef.current;
      setIsSyncingData(true);
      setPersistenceError(null);
      try {
        const bundle = await fetchLearnerProgressApi(token);
        setWorkspace({
          profile: bundle.profile,
          sessions: bundle.sessions,
          codingSubmissions: bundle.codingSubmissions,
          topicMastery: bundle.topicMastery,
        });
      } catch (error) {
        if (error instanceof LearnerApiError && error.code === 'DB_NOT_CONFIGURED') {
          setPersistenceError(
            'Signed in, but PostgreSQL persistence requires SUPABASE_SERVICE_ROLE_KEY on the server.',
          );
        } else {
          setPersistenceError(
            error instanceof LearnerApiError
              ? error.message
              : 'Could not load your saved progress right now. You can continue practicing normally.',
          );
        }
      } finally {
        setIsSyncingData(false);
      }
    },
    [],
  );

  // 1. Check Supabase server status & restore HttpOnly session across browser refreshes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [status, session] = await Promise.all([
          fetchAuthStatus().catch(() => ({
            supabaseAuthConfigured: false,
            supabaseDatabaseConfigured: false,
            missingVariables: [],
          })),
          fetchRestoredSession().catch(() => ({
            authenticated: false,
            supabaseConfigured: false,
            user: null,
            accessToken: null,
          })),
        ]);
        if (!active) return;

        setSupabaseAuthConfigured(status.supabaseAuthConfigured);
        setSupabaseDatabaseConfigured(status.supabaseDatabaseConfigured);

        if (session.authenticated && session.user) {
          setSupabaseUser(session.user);
          setSupabaseAccessToken(session.accessToken);
          if (status.supabaseDatabaseConfigured) {
            await refreshSupabaseProgress(session.accessToken);
          }
        }
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshSupabaseProgress]);

  // 2. Preserve existing Firebase Auth + Firestore listener cleanly
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        inMemoryTokenRef.current = null;
        if (!supabaseUser) {
          setWorkspace(EMPTY_WORKSPACE);
        }
        setIsSyncingData(false);
        return;
      }

      setIsSyncingData(true);
      setPersistenceError(null);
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
        setPersistenceError(
          'Signed in, but your saved learning history could not be loaded right now. You can continue practicing normally.',
        );
      } finally {
        setIsSyncingData(false);
      }
    });

    return unsubscribe;
  }, [supabaseUser]);

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
    ): Promise<{ ok: boolean; needsEmailConfirmation?: boolean }> => {
      if (isSigningIn) return { ok: false };
      setIsSigningIn(true);
      setAuthError(null);
      setAuthInfoMessage(null);
      try {
        const res = await signUpWithSupabaseApi({ email, password, displayName });
        if (res.needsEmailConfirmation || !res.accessToken) {
          setAuthInfoMessage(
            'Account created. Please check your inbox to verify your email, then sign in.',
          );
          return { ok: true, needsEmailConfirmation: true };
        }
        setSupabaseUser(res.user);
        setSupabaseAccessToken(res.accessToken);
        if (supabaseDatabaseConfigured) {
          await refreshSupabaseProgress(res.accessToken);
        }
        showSaveNotice('Account created and synced');
        return { ok: true, needsEmailConfirmation: false };
      } catch (error) {
        setAuthError(
          error instanceof LearnerApiError
            ? error.message
            : 'Unable to create your account right now.',
        );
        return { ok: false };
      } finally {
        setIsSigningIn(false);
      }
    },
    [isSigningIn, refreshSupabaseProgress, showSaveNotice, supabaseDatabaseConfigured],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      if (isSigningIn) return false;
      setIsSigningIn(true);
      setAuthError(null);
      setAuthInfoMessage(null);
      try {
        const res = await loginWithSupabaseApi({ email, password });
        setSupabaseUser(res.user);
        setSupabaseAccessToken(res.accessToken);
        if (supabaseDatabaseConfigured) {
          await refreshSupabaseProgress(res.accessToken);
        }
        showSaveNotice('Session restored');
        return true;
      } catch (error) {
        setAuthError(
          error instanceof LearnerApiError
            ? error.message
            : 'Unable to sign in right now. Please check your credentials.',
        );
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [isSigningIn, refreshSupabaseProgress, showSaveNotice, supabaseDatabaseConfigured],
  );

  const signInWithGoogle = useCallback(async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    setAuthInfoMessage(null);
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
    setAuthInfoMessage(null);
    setPersistenceError(null);
    try {
      if (supabaseUser) {
        await logoutSupabaseApi(supabaseTokenRef.current);
        setSupabaseUser(null);
        setSupabaseAccessToken(null);
      }
      if (auth.currentUser) {
        await signOut(auth);
        inMemoryTokenRef.current = null;
      }
      setWorkspace(EMPTY_WORKSPACE);
    } catch {
      setAuthError('Unable to sign out right now. Please try again.');
    }
  }, [supabaseUser]);

  const getIdTokenInMemory = useCallback(async (): Promise<string | null> => {
    if (supabaseTokenRef.current) {
      return supabaseTokenRef.current;
    }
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

  const reportServerPersistence = useCallback(
    (
      persistence?: { saved: boolean; error?: string },
      label = 'Progress saved to your account',
    ) => {
      if (!persistence) return;
      if (persistence.saved) {
        setPersistenceError(null);
        showSaveNotice(label);
        if (supabaseUser) {
          void refreshSupabaseProgress();
        }
      } else if (persistence.error) {
        setPersistenceError(persistence.error);
      }
    },
    [refreshSupabaseProgress, showSaveNotice, supabaseUser],
  );

  const submitServerConceptCheck = useCallback(
    async (input: {
      topicId: string;
      answers: Record<string, number>;
    }): Promise<boolean> => {
      if (!supabaseUser) {
        return false;
      }
      try {
        await submitConceptCheckApi(input, supabaseTokenRef.current);
        setPersistenceError(null);
        showSaveNotice('Concept check verified and saved');
        await refreshSupabaseProgress();
        return true;
      } catch (error) {
        setPersistenceError(
          error instanceof LearnerApiError
            ? error.message
            : 'Unable to save your Concept Check right now.',
        );
        return false;
      }
    },
    [refreshSupabaseProgress, showSaveNotice, supabaseUser],
  );

  const persistPracticeSession = useCallback<
    AuthContextValue['persistPracticeSession']
  >(
    async (input) => {
      // When authenticated via Supabase, authoritative persistence happens on the server
      // inside POST /api/tutor and POST /api/learner/concept-checks.
      if (supabaseUser) {
        return;
      }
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
        showSaveNotice('Practice session saved');
      } catch (error) {
        console.error('Failed to persist practice session:', error);
        setPersistenceError(
          'Your practice session completed, but saving to your account failed.',
        );
      }
    },
    [showSaveNotice, supabaseUser],
  );

  const persistCodingSubmission = useCallback<
    AuthContextValue['persistCodingSubmission']
  >(
    async (input) => {
      // When authenticated via Supabase, authoritative persistence happens on the server
      // inside POST /api/coding-lab/execute and POST /api/coding-lab/review.
      if (supabaseUser) {
        return;
      }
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
        showSaveNotice('Coding submission saved');
      } catch (error) {
        console.error('Failed to persist coding submission:', error);
        setPersistenceError(
          'Your code ran cleanly, but saving the submission failed.',
        );
      }
    },
    [showSaveNotice, supabaseUser],
  );

  const persistLanguagePreference = useCallback(
    async (language: TutorLanguage) => {
      if (supabaseUser) {
        try {
          const { profile } = await updateLearnerPreferencesApi(
            { preferredLanguage: language },
            supabaseTokenRef.current,
          );
          setWorkspace((prev) => ({ ...prev, profile }));
          showSaveNotice('Language preference saved');
        } catch (error) {
          setPersistenceError(
            error instanceof LearnerApiError
              ? error.message
              : 'Unable to save language preference.',
          );
        }
        return;
      }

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
    [showSaveNotice, supabaseUser],
  );

  const authProvider: ActiveAuthProvider = supabaseUser
    ? 'supabase'
    : user
      ? 'firebase'
      : null;
  const isAuthenticated = authProvider !== null;

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      supabaseUser,
      isAuthenticated,
      authProvider,
      supabaseAuthConfigured,
      supabaseDatabaseConfigured,
      supabaseAccessToken,
      authReady,
      isSigningIn,
      authError,
      authInfoMessage,
      persistenceError,
      saveConfirmation,
      isSyncingData,
      profile: workspace.profile,
      sessions: workspace.sessions,
      codingSubmissions: workspace.codingSubmissions,
      topicMastery: workspace.topicMastery,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOutUser,
      clearAuthError: () => {
        setAuthError(null);
        setAuthInfoMessage(null);
      },
      clearPersistenceError: () => setPersistenceError(null),
      getIdTokenInMemory,
      refreshSupabaseProgress,
      reportServerPersistence,
      submitServerConceptCheck,
      persistPracticeSession,
      persistCodingSubmission,
      persistLanguagePreference,
    }),
    [
      user,
      supabaseUser,
      isAuthenticated,
      authProvider,
      supabaseAuthConfigured,
      supabaseDatabaseConfigured,
      supabaseAccessToken,
      authReady,
      isSigningIn,
      authError,
      authInfoMessage,
      persistenceError,
      saveConfirmation,
      isSyncingData,
      workspace.profile,
      workspace.sessions,
      workspace.codingSubmissions,
      workspace.topicMastery,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      signOutUser,
      getIdTokenInMemory,
      refreshSupabaseProgress,
      reportServerPersistence,
      submitServerConceptCheck,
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
