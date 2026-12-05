/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { LEARNING_MODULES } from './data/learningContent';
import type { CurriculumTopic } from './data/curriculumCatalog';
import {
  AssessmentLevel,
  PracticeModeId,
  PracticeRunState,
  RunAssessment,
  TutorConversationEntry,
  TutorLanguage,
  TutorVisualFocus,
  createFreshPracticeRunState,
} from './types/practice';
import { TutorClientError, requestTutorTurn } from './services/tutorClient';
import {
  CodingLabClientError,
  executeCodingLabCode,
  requestCodingLabReview,
} from './services/codingLabClient';
import type {
  CodeReviewFeedback,
  CodeTraceVisualizerComparison,
  CodingExecutionResponse,
  CodingLabMode,
  CodingLabSessionProgress,
  CodingLanguage,
} from './types/codingLab';
import { getStarterCode } from './data/codingLabContent';
import { useAuth } from './contexts/AuthContext';
import {
  computeMasteryScore,
  computeNextSpacedRepetition,
  formatIsoDate,
  type PersistedCodingSubmission,
  type PersistedPracticeSession,
  type PersistedTopicMastery,
} from './services/learnerPersistence';
import { buildLearnerAnalyticsSummary } from './services/learningAnalytics';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { LearningSpace } from './components/LearningSpace';
import { HowItWorks } from './components/HowItWorks';
import { LearningDashboard } from './components/LearningDashboard';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';

const BinarySearchVisualizer = lazy(() =>
  import('./components/BinarySearchVisualizer').then((mod) => ({
    default: mod.BinarySearchVisualizer,
  })),
);
const PracticeWorkspace = lazy(() =>
  import('./components/PracticeWorkspace').then((mod) => ({
    default: mod.PracticeWorkspace,
  })),
);
const CodingLab = lazy(() =>
  import('./components/CodingLab').then((mod) => ({
    default: mod.CodingLab,
  })),
);

type AppView =
  | 'landing'
  | 'dashboard'
  | 'visualizer'
  | 'practice'
  | 'coding-lab';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function createInitialRunsByMode(): Record<PracticeModeId, PracticeRunState> {
  return {
    full_trace: createFreshPracticeRunState(1, 'full_trace'),
    predict_next: createFreshPracticeRunState(1, 'predict_next'),
    find_mistake: createFreshPracticeRunState(1, 'find_mistake'),
    explain_reasoning: createFreshPracticeRunState(1, 'explain_reasoning'),
    missing_target: createFreshPracticeRunState(1, 'missing_target'),
  };
}

function getViewFromHash(): AppView {
  if (typeof window === 'undefined') {
    return 'landing';
  }
  if (window.location.hash === '#coding-lab') {
    return 'coding-lab';
  }
  if (window.location.hash === '#practice') {
    return 'practice';
  }
  if (window.location.hash === '#visualizer') {
    return 'visualizer';
  }
  if (window.location.hash === '#dashboard') {
    return 'dashboard';
  }
  return 'landing';
}

function getCodingLabDraftKey(
  language: CodingLanguage,
  mode: CodingLabMode,
): string {
  return `${language}:${mode}`;
}

function createInitialCodingLabCodeMap(): Record<string, string> {
  return {
    'java:guided': getStarterCode('java', 'guided'),
    'java:independent': getStarterCode('java', 'independent'),
    'java:debug': getStarterCode('java', 'debug'),
    'python:guided': getStarterCode('python', 'guided'),
    'python:independent': getStarterCode('python', 'independent'),
    'python:debug': getStarterCode('python', 'debug'),
  };
}

function formatTurnTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function App() {
  const {
    user,
    supabaseUser,
    isAuthenticated,
    authProvider,
    supabaseAuthConfigured,
    supabaseAccessToken,
    isSigningIn,
    authError,
    authInfoMessage,
    persistenceError,
    saveConfirmation,
    isSyncingData,
    profile,
    sessions: persistedSessions,
    codingSubmissions: persistedCodingSubmissions,
    topicMastery: persistedTopicMastery,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signOutUser,
    clearAuthError,
    clearPersistenceError,
    reportServerPersistence,
    submitServerConceptCheck,
    persistPracticeSession,
    persistCodingSubmission,
    persistLanguagePreference,
  } = useAuth();

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [currentView, setCurrentView] = useState<AppView>(getViewFromHash);
  const [routeAnnouncement, setRouteAnnouncement] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [guestSessions, setGuestSessions] = useState<
    PersistedPracticeSession[]
  >([]);
  const [guestCodingSubmissions, setGuestCodingSubmissions] = useState<
    PersistedCodingSubmission[]
  >([]);
  const [guestTopicMastery, setGuestTopicMastery] = useState<
    Record<string, PersistedTopicMastery>
  >({});
  const [pendingSectionScroll, setPendingSectionScroll] = useState<
    string | null
  >(null);
  const [visualizerOpenedFromPractice, setVisualizerOpenedFromPractice] =
    useState(false);
  const [visualizerOpenedFromCodingLab, setVisualizerOpenedFromCodingLab] =
    useState(false);
  const [tutorVisualFocus, setTutorVisualFocus] =
    useState<TutorVisualFocus | null>(null);
  const [codeTraceComparison, setCodeTraceComparison] =
    useState<CodeTraceVisualizerComparison | null>(null);
  const [activePracticeMode, setActivePracticeMode] =
    useState<PracticeModeId>('full_trace');
  const [tutorLanguage, setTutorLanguage] = useState<TutorLanguage>('en');
  const [runsByMode, setRunsByMode] = useState<
    Record<PracticeModeId, PracticeRunState>
  >(createInitialRunsByMode);
  const [pendingAction, setPendingAction] = useState<
    'submit' | 'show_solution' | null
  >(null);
  const [lastFailedAction, setLastFailedAction] = useState<
    'submit' | 'show_solution' | null
  >(null);

  // Isolated Coding Lab session state (never alters Practice Workspace turns/hints/assessment)
  const [codingLanguage, setCodingLanguage] = useState<CodingLanguage>('java');
  const [codingMode, setCodingMode] = useState<CodingLabMode>('guided');
  const [codingCodeByKey, setCodingCodeByKey] = useState<Record<string, string>>(
    createInitialCodingLabCodeMap,
  );
  const [codingExecution, setCodingExecution] =
    useState<CodingExecutionResponse | null>(null);
  const [codingReview, setCodingReview] = useState<CodeReviewFeedback | null>(
    null,
  );
  const [isCodingExecuting, setIsCodingExecuting] = useState(false);
  const [isCodingReviewing, setIsCodingReviewing] = useState(false);
  const [codingError, setCodingError] = useState<string | null>(null);
  const [codingProgress, setCodingProgress] =
    useState<CodingLabSessionProgress>({
      language: 'java',
      mode: 'guided',
      attempts: 0,
      passedTestCases: 0,
      failedTestCases: 0,
      totalTestCases: 0,
      latestReview: null,
      completed: false,
    });

  const practiceRun = runsByMode[activePracticeMode];
  const activeCodingKey = getCodingLabDraftKey(codingLanguage, codingMode);
  const activeCodingCode =
    codingCodeByKey[activeCodingKey] ??
    getStarterCode(codingLanguage, codingMode);

  // Guard against accidental duplicate submissions across fast clicks
  const inFlightRequestRef = useRef(false);
  const activeModeRef = useRef(activePracticeMode);
  activeModeRef.current = activePracticeMode;
  const languageRef = useRef(tutorLanguage);
  languageRef.current = tutorLanguage;
  const runsByModeRef = useRef(runsByMode);
  runsByModeRef.current = runsByMode;

  useEffect(() => {
    if (profile?.preferredLanguage) {
      setTutorLanguage(profile.preferredLanguage);
    }
  }, [profile?.preferredLanguage]);

  useEffect(() => {
    const titleByView: Record<AppView, string> = {
      landing: 'LearnMate — AI Learning Companion',
      dashboard: 'Learning Dashboard · LearnMate',
      visualizer: 'Binary Search Visualizer · LearnMate',
      practice: 'Practice Workspace · LearnMate',
      'coding-lab': 'Binary Search Coding Lab · LearnMate',
    };
    document.title = titleByView[currentView];
    setRouteAnnouncement(`Navigated to ${titleByView[currentView]}`);
  }, [currentView]);

  const getScrollBehavior = useCallback((): ScrollBehavior => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    return prefersReducedMotion ? 'auto' : 'smooth';
  }, []);

  const scrollToElement = useCallback(
    (sectionId: string, instant = false) => {
      const behavior: ScrollBehavior = instant ? 'auto' : getScrollBehavior();

      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior });
        return;
      }

      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior, block: 'start' });
      }
    },
    [getScrollBehavior],
  );

  // Sync browser Back/Forward navigation across #dashboard, #visualizer, and #practice
  useEffect(() => {
    const handlePopState = () => {
      setCurrentView(getViewFromHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleViewExitComplete = useCallback(() => {
    if (!pendingSectionScroll) {
      return;
    }

    const targetId = pendingSectionScroll;
    setPendingSectionScroll(null);
    window.requestAnimationFrame(() => {
      scrollToElement(targetId, targetId === 'top');
    });
  }, [pendingSectionScroll, scrollToElement]);

  const openDashboard = useCallback(() => {
    if (searchQuery) {
      setSearchQuery('');
    }
    setVisualizerOpenedFromPractice(false);
    setVisualizerOpenedFromCodingLab(false);
    setPendingSectionScroll('top');
    setCurrentView('dashboard');

    if (window.location.hash !== '#dashboard') {
      window.history.pushState({ view: 'dashboard' }, '', '#dashboard');
    }
  }, [searchQuery]);

  const openVisualizer = useCallback(
    (
      fromPractice = false,
      focus: TutorVisualFocus | null = null,
      fromCodingLab = false,
      comparison: CodeTraceVisualizerComparison | null = null,
    ) => {
      if (searchQuery) {
        setSearchQuery('');
      }
      setVisualizerOpenedFromPractice(fromPractice);
      setVisualizerOpenedFromCodingLab(fromCodingLab);
      setTutorVisualFocus(focus);
      setCodeTraceComparison(comparison);
      setPendingSectionScroll('top');
      setCurrentView('visualizer');

      if (window.location.hash !== '#visualizer') {
        window.history.pushState({ view: 'visualizer' }, '', '#visualizer');
      }
    },
    [searchQuery],
  );

  const openPractice = useCallback(() => {
    if (searchQuery) {
      setSearchQuery('');
    }
    setVisualizerOpenedFromPractice(false);
    setVisualizerOpenedFromCodingLab(false);
    setPendingSectionScroll('top');
    setCurrentView('practice');

    if (window.location.hash !== '#practice') {
      window.history.pushState({ view: 'practice' }, '', '#practice');
    }
  }, [searchQuery]);

  const openCodingLab = useCallback(() => {
    if (searchQuery) {
      setSearchQuery('');
    }
    setVisualizerOpenedFromPractice(false);
    setVisualizerOpenedFromCodingLab(false);
    setPendingSectionScroll('top');
    setCurrentView('coding-lab');

    if (window.location.hash !== '#coding-lab') {
      window.history.pushState({ view: 'coding-lab' }, '', '#coding-lab');
    }
  }, [searchQuery]);

  const returnToHome = useCallback(
    (targetSection: string = 'top') => {
      if (
        window.location.hash === '#dashboard' ||
        window.location.hash === '#visualizer' ||
        window.location.hash === '#practice' ||
        window.location.hash === '#coding-lab'
      ) {
        window.history.pushState(
          { view: 'landing' },
          '',
          window.location.pathname + window.location.search,
        );
      }

      if (currentView !== 'landing') {
        setPendingSectionScroll(targetSection);
        setCurrentView('landing');
        return;
      }

      scrollToElement(targetSection);
    },
    [currentView, scrollToElement],
  );

  const handleNavigateSection = useCallback(
    (sectionId: string) => {
      if (sectionId === 'top') {
        returnToHome('top');
        return;
      }

      if (sectionId === 'coding-lab') {
        openCodingLab();
        return;
      }

      if (sectionId === 'learning-space') {
        if (currentView === 'dashboard') {
          scrollToElement('dashboard-module');
          return;
        }
        if (
          currentView === 'visualizer' ||
          currentView === 'practice' ||
          currentView === 'coding-lab'
        ) {
          openDashboard();
          return;
        }
      }

      if (currentView !== 'landing') {
        returnToHome(sectionId);
        return;
      }

      scrollToElement(sectionId);
    },
    [currentView, openCodingLab, openDashboard, returnToHome, scrollToElement],
  );

  const handleSearchSubmit = useCallback(() => {
    if (
      currentView === 'visualizer' ||
      currentView === 'practice' ||
      currentView === 'coding-lab'
    ) {
      openDashboard();
      return;
    }
    if (currentView === 'dashboard') {
      scrollToElement('dashboard-module');
      return;
    }
    scrollToElement('learning-space');
  }, [currentView, openDashboard, scrollToElement]);

  const handleSelectPracticeMode = useCallback((mode: PracticeModeId) => {
    if (inFlightRequestRef.current) {
      return;
    }
    setLastFailedAction(null);
    setActivePracticeMode(mode);
  }, []);

  // AI Tutoring Engine handlers (server-side Gemini route + authoritative local limits)
  const handlePracticeDraftChange = useCallback((value: string) => {
    const mode = activeModeRef.current;
    setRunsByMode((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        draftText: value,
      },
    }));
  }, []);

  const executeTutorTurn = useCallback(
    async (action: 'submit' | 'show_solution') => {
      const targetMode = activeModeRef.current;
      const targetLanguage = languageRef.current;
      const snapshot = runsByModeRef.current[targetMode];

      if (
        inFlightRequestRef.current ||
        snapshot.isSubmitting ||
        snapshot.runCompleted ||
        snapshot.turnNumber >= snapshot.maxTurns
      ) {
        return;
      }

      inFlightRequestRef.current = true;
      setPendingAction(action);
      setLastFailedAction(null);
      const submittedDraft = snapshot.draftText;
      const activeRunId = snapshot.runId;
      const activeRunNumber = snapshot.runNumber;

      setRunsByMode((prev) => ({
        ...prev,
        [targetMode]: {
          ...prev[targetMode],
          isSubmitting: true,
          errorMessage: null,
        },
      }));

      try {
        const response = await requestTutorTurn({
          runId: activeRunId,
          runNumber: activeRunNumber,
          mode: targetMode,
          language: targetLanguage,
          action,
          learnerMessage: action === 'submit' ? submittedDraft : undefined,
          accessToken: supabaseAccessToken,
        });

        if (response.persistence) {
          reportServerPersistence(
            response.persistence,
            response.runCompleted
              ? 'Practice run and assessment saved'
              : 'Practice turn saved',
          );
        }

        const nowLabel = formatTurnTime(new Date());

        setRunsByMode((prevRuns) => {
          const prev = prevRuns[targetMode];
          // Ignore stale response if learner started a new run mid-request
          if (prev.runId !== activeRunId) {
            return prevRuns;
          }

          // Maintain authoritative local controls independently from AI output
          const authoritativeTurn = Math.min(prev.turnNumber + 1, prev.maxTurns);
          const isHintResponse =
            response.hintLevel > 0 || response.status === 'hint';

          const nextClarificationUsed =
            prev.clarificationUsed ||
            (authoritativeTurn === 1 &&
              response.status === 'clarification' &&
              !isHintResponse);

          const nextHintsUsed = isHintResponse
            ? Math.min(
                Math.max(prev.hintsUsed + 1, response.hintLevel),
                prev.maxHints,
              )
            : prev.hintsUsed;

          const nextShowSolutionUsed =
            prev.showSolutionUsed ||
            action === 'show_solution' ||
            response.status === 'solution' ||
            Boolean(response.showSolutionUsed);

          const authoritativeCompleted =
            authoritativeTurn >= prev.maxTurns ||
            action === 'show_solution' ||
            response.status === 'correct' ||
            response.status === 'solution' ||
            response.runCompleted;

          const nextDetectedMisconceptions =
            response.detectedMisconceptions ?? prev.detectedMisconceptions;
          const nextCorrectedMisconceptions =
            response.correctedMisconceptions ?? prev.correctedMisconceptions;

          let authoritativeAssessment: RunAssessment | null = null;
          if (authoritativeCompleted && response.assessment) {
            let enforcedLevel: AssessmentLevel;
            if (nextShowSolutionUsed || response.status !== 'correct') {
              enforcedLevel = 'Getting Started';
            } else if (nextHintsUsed === 0) {
              enforcedLevel = 'Demonstrated Understanding';
            } else {
              enforcedLevel = 'Developing';
            }

            authoritativeAssessment = {
              ...response.assessment,
              runNumber: prev.runNumber,
              mode: targetMode,
              level: enforcedLevel,
              detectedMisconceptions:
                response.assessment.detectedMisconceptions ??
                nextDetectedMisconceptions,
              correctedMisconceptions:
                response.assessment.correctedMisconceptions ??
                nextCorrectedMisconceptions,
              evidenceSummary: {
                turnsUsed: authoritativeTurn,
                hintsUsed: nextHintsUsed,
                clarificationUsed: nextClarificationUsed,
                showSolutionUsed: nextShowSolutionUsed,
              },
            };
          }

          const isEmptySubmission =
            action === 'submit' && submittedDraft.trim().length === 0;

          const learnerEntry: TutorConversationEntry = {
            id: `${activeRunId}-learner-${authoritativeTurn}`,
            role: 'learner',
            turnNumber: authoritativeTurn,
            content:
              action === 'show_solution'
                ? 'Requested the worked solution.'
                : isEmptySubmission
                  ? '(Submitted an empty response)'
                  : submittedDraft.trim(),
            timestamp: nowLabel,
            isEmptySubmission,
            isShowSolutionRequest: action === 'show_solution',
          };

          const tutorEntry: TutorConversationEntry = {
            id: `${activeRunId}-tutor-${authoritativeTurn}`,
            role: 'tutor',
            turnNumber: authoritativeTurn,
            content: response.message,
            timestamp: nowLabel,
            status: response.status,
            hintLevel:
              response.hintLevel > 0
                ? (Math.min(nextHintsUsed, prev.maxHints) as 1 | 2)
                : 0,
            missingConcepts: response.missingConcepts,
            detectedMisconceptions: response.detectedMisconceptions,
            visualFocus: response.visualFocus,
            solution: response.solution,
          };

          if (authoritativeCompleted && authoritativeAssessment) {
            const checkpointsMet = authoritativeAssessment.understood.length;
            const checkpointsTotal = Math.max(
              1,
              authoritativeAssessment.understood.length +
                authoritativeAssessment.needsImprovement.length,
            );
            const detectedIds = (
              authoritativeAssessment.detectedMisconceptions ?? []
            ).map((m) => m.id);
            const correctedIds = (
              authoritativeAssessment.correctedMisconceptions ?? []
            ).map((m) => m.id);
            const sessionPayload = {
              sessionId: activeRunId,
              subjectId: 'algorithms',
              topicId: 'binary-search',
              mode: targetMode,
              language: targetLanguage,
              runNumber: prev.runNumber,
              turnsUsed: authoritativeTurn,
              hintsUsed: nextHintsUsed,
              clarificationUsed: nextClarificationUsed,
              showSolutionUsed: nextShowSolutionUsed,
              assessmentLevel: authoritativeAssessment.level,
              checkpointsMet,
              checkpointsTotal,
              detectedMisconceptionIds: detectedIds,
              correctedMisconceptionIds: correctedIds,
            };

            if (authProvider === 'firebase') {
              void persistPracticeSession(sessionPayload);
            } else if (!isAuthenticated) {
              const todayIso = formatIsoDate();
              setGuestSessions((existing) => [
                {
                  ...sessionPayload,
                  userId: 'guest',
                  status: 'completed',
                  createdAtIso: new Date().toISOString(),
                },
                ...existing,
              ]);
              setGuestTopicMastery((existingMap) => {
                const prevMastery = existingMap['binary-search'];
                const unresolved = new Set(
                  prevMastery?.activeMisconceptions ?? [],
                );
                detectedIds.forEach((id) => unresolved.add(id));
                correctedIds.forEach((id) => unresolved.delete(id));
                const { masteryScore, masteryLevel } = computeMasteryScore({
                  previousScore: prevMastery?.masteryScore ?? 0,
                  assessmentLevel: authoritativeAssessment.level,
                  checkpointsMet,
                  checkpointsTotal,
                  codingPassed: prevMastery?.codingPassed ?? false,
                });
                const { reviewIntervalDays, nextReviewAt } =
                  computeNextSpacedRepetition(
                    authoritativeAssessment.level,
                    prevMastery?.reviewIntervalDays ?? 1,
                    todayIso,
                  );
                return {
                  ...existingMap,
                  'binary-search': {
                    topicId: 'binary-search',
                    subjectId: 'algorithms',
                    userId: 'guest',
                    masteryScore,
                    masteryLevel,
                    sessionsCompleted: (prevMastery?.sessionsCompleted ?? 0) + 1,
                    codingPassed: prevMastery?.codingPassed ?? false,
                    activeMisconceptions: Array.from(unresolved).slice(0, 10),
                    nextReviewAt,
                    reviewIntervalDays,
                  },
                };
              });
            }
          }

          return {
            ...prevRuns,
            [targetMode]: {
              ...prev,
              draftText: action === 'submit' ? '' : prev.draftText,
              turnNumber: authoritativeTurn,
              hintsUsed: nextHintsUsed,
              clarificationUsed: nextClarificationUsed,
              showSolutionUsed: nextShowSolutionUsed,
              runCompleted: authoritativeCompleted,
              conversation: [...prev.conversation, learnerEntry, tutorEntry],
              assessment: authoritativeAssessment,
              detectedMisconceptions: nextDetectedMisconceptions,
              correctedMisconceptions: nextCorrectedMisconceptions,
              isSubmitting: false,
              errorMessage: null,
            },
          };
        });
      } catch (error) {
        const message =
          error instanceof TutorClientError
            ? error.message
            : 'The AI tutor could not respond right now. Please try again.';

        setLastFailedAction(action);
        setRunsByMode((prevRuns) => {
          const prev = prevRuns[targetMode];
          if (prev.runId !== activeRunId) {
            return prevRuns;
          }
          return {
            ...prevRuns,
            [targetMode]: {
              ...prev,
              isSubmitting: false,
              errorMessage: message,
            },
          };
        });
      } finally {
        inFlightRequestRef.current = false;
        setPendingAction(null);
      }
    },
    [
      authProvider,
      isAuthenticated,
      persistPracticeSession,
      reportServerPersistence,
      supabaseAccessToken,
    ],
  );

  const handleRetryLastAction = useCallback(() => {
    const actionToRetry = lastFailedAction ?? 'submit';
    void executeTutorTurn(actionToRetry);
  }, [executeTutorTurn, lastFailedAction]);

  const handlePracticeStartNewRun = useCallback(() => {
    if (inFlightRequestRef.current) {
      return;
    }
    const mode = activeModeRef.current;
    setLastFailedAction(null);
    setTutorVisualFocus(null);
    setRunsByMode((prev) => ({
      ...prev,
      [mode]: createFreshPracticeRunState(prev[mode].runNumber + 1, mode),
    }));
  }, []);

  const handleDismissPracticeError = useCallback(() => {
    const mode = activeModeRef.current;
    setLastFailedAction(null);
    setRunsByMode((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        errorMessage: null,
      },
    }));
  }, []);

  // Coding Lab handlers (isolated from Official Challenge & Practice runs)
  const handleCodingLanguageChange = useCallback((nextLang: CodingLanguage) => {
    setCodingLanguage(nextLang);
    setCodingExecution(null);
    setCodingReview(null);
    setCodingError(null);
    setCodingProgress((prev) => ({ ...prev, language: nextLang }));
  }, []);

  const handleCodingModeChange = useCallback((nextMode: CodingLabMode) => {
    setCodingMode(nextMode);
    setCodingExecution(null);
    setCodingReview(null);
    setCodingError(null);
    setCodingProgress((prev) => ({ ...prev, mode: nextMode }));
  }, []);

  const handleCodingCodeChange = useCallback(
    (nextCode: string) => {
      const key = getCodingLabDraftKey(codingLanguage, codingMode);
      setCodingCodeByKey((prev) => ({ ...prev, [key]: nextCode }));
    },
    [codingLanguage, codingMode],
  );

  const handleResetCodingCode = useCallback(() => {
    const key = getCodingLabDraftKey(codingLanguage, codingMode);
    setCodingCodeByKey((prev) => ({
      ...prev,
      [key]: getStarterCode(codingLanguage, codingMode),
    }));
    setCodingExecution(null);
    setCodingReview(null);
    setCodingError(null);
  }, [codingLanguage, codingMode]);

  const handleRunCodingCode = useCallback(async () => {
    if (isCodingExecuting || isCodingReviewing) return;
    setIsCodingExecuting(true);
    setCodingError(null);
    try {
      const result = await executeCodingLabCode({
        language: codingLanguage,
        mode: codingMode,
        action: 'run',
        code: activeCodingCode,
        accessToken: supabaseAccessToken,
      });
      setCodingExecution(result);
      setCodingProgress((prev) => ({
        ...prev,
        language: codingLanguage,
        mode: codingMode,
        attempts: prev.attempts + 1,
        passedTestCases: result.passedCount,
        failedTestCases: result.totalCount - result.passedCount,
        totalTestCases: result.totalCount,
      }));
    } catch (error) {
      setCodingError(
        error instanceof CodingLabClientError
          ? error.message
          : 'Unable to run your code right now. Please try again.',
      );
    } finally {
      setIsCodingExecuting(false);
    }
  }, [
    activeCodingCode,
    codingLanguage,
    codingMode,
    isCodingExecuting,
    isCodingReviewing,
    supabaseAccessToken,
  ]);

  const handleCodingReviewRequest = useCallback(
    async (revealSolution = false) => {
      if (isCodingExecuting || isCodingReviewing) return;
      setIsCodingReviewing(true);
      setCodingError(null);
      try {
        const response = await requestCodingLabReview({
          language: codingLanguage,
          mode: codingMode,
          code: activeCodingCode,
          revealSolution,
          accessToken: supabaseAccessToken,
        });
        if (response.persistence) {
          reportServerPersistence(
            response.persistence,
            'Coding submission and review saved',
          );
        }
        setCodingExecution(response.execution);
        setCodingReview(response.review);
        setCodingProgress((prev) => ({
          ...prev,
          language: codingLanguage,
          mode: codingMode,
          attempts: prev.attempts + 1,
          passedTestCases: response.execution.passedCount,
          failedTestCases:
            response.execution.totalCount - response.execution.passedCount,
          totalTestCases: response.execution.totalCount,
          latestReview: response.review,
          completed: prev.completed || response.execution.allPassed,
        }));

        const codingRecord = {
          topicId: 'binary-search',
          subjectId: 'algorithms',
          language: codingLanguage,
          mode: codingMode,
          code: activeCodingCode,
          passedCount: response.execution.passedCount,
          totalCount: response.execution.totalCount,
          allPassed: response.execution.allPassed,
          infiniteLoopDetected: response.execution.infiniteLoopDetected,
          hasAiReview: true,
          reviewSummary: response.review.nextStep.slice(0, 500),
        };
        if (authProvider === 'firebase') {
          void persistCodingSubmission(codingRecord);
        } else if (!isAuthenticated) {
          const todayIso = formatIsoDate();
          setGuestCodingSubmissions((existing) => [
            {
              ...codingRecord,
              submissionId: `guest_code_${Date.now()}`,
              userId: 'guest',
              createdAtIso: new Date().toISOString(),
            },
            ...existing,
          ]);
          setGuestTopicMastery((existingMap) => {
            const prevMastery = existingMap['binary-search'];
            const nextCodingPassed = Boolean(
              prevMastery?.codingPassed || codingRecord.allPassed,
            );
            const { masteryScore, masteryLevel } = computeMasteryScore({
              previousScore: prevMastery?.masteryScore ?? 0,
              codingPassed: nextCodingPassed,
            });
            return {
              ...existingMap,
              'binary-search': {
                topicId: 'binary-search',
                subjectId: 'algorithms',
                userId: 'guest',
                masteryScore,
                masteryLevel,
                sessionsCompleted: prevMastery?.sessionsCompleted ?? 0,
                codingPassed: nextCodingPassed,
                activeMisconceptions: prevMastery?.activeMisconceptions ?? [],
                nextReviewAt: prevMastery?.nextReviewAt ?? todayIso,
                reviewIntervalDays: prevMastery?.reviewIntervalDays ?? 1,
              },
            };
          });
        }
      } catch (error) {
        // Still execute tests safely even if AI review encounters rate-limit/network issue
        try {
          const fallbackExec = await executeCodingLabCode({
            language: codingLanguage,
            mode: codingMode,
            action: 'submit',
            code: activeCodingCode,
            accessToken: supabaseAccessToken,
          });
          if (fallbackExec.persistence) {
            reportServerPersistence(
              fallbackExec.persistence,
              'Coding submission saved',
            );
          }
          setCodingExecution(fallbackExec);
          setCodingProgress((prev) => ({
            ...prev,
            language: codingLanguage,
            mode: codingMode,
            attempts: prev.attempts + 1,
            passedTestCases: fallbackExec.passedCount,
            failedTestCases:
              fallbackExec.totalCount - fallbackExec.passedCount,
            totalTestCases: fallbackExec.totalCount,
            completed: prev.completed || fallbackExec.allPassed,
          }));
        } catch {
          // Ignore secondary failure and display primary message
        }
        setCodingError(
          error instanceof CodingLabClientError
            ? error.message
            : 'AI Code Review is unavailable right now. Please try again.',
        );
      } finally {
        setIsCodingReviewing(false);
      }
    },
    [
      activeCodingCode,
      authProvider,
      codingLanguage,
      codingMode,
      isAuthenticated,
      isCodingExecuting,
      isCodingReviewing,
      persistCodingSubmission,
      reportServerPersistence,
      supabaseAccessToken,
    ],
  );

  const handleSelectTutorLanguage = useCallback(
    (nextLang: TutorLanguage) => {
      setTutorLanguage(nextLang);
      if (isAuthenticated) {
        void persistLanguagePreference(nextLang);
      }
    },
    [isAuthenticated, persistLanguagePreference],
  );

  const handleCompleteConceptCheck = useCallback(
    (result: {
      topic: CurriculumTopic;
      answers: Record<string, number>;
      correctCount: number;
      totalCount: number;
      assessmentLevel: AssessmentLevel;
      missedMisconceptionTags: string[];
    }) => {
      const sessionId = `check_${result.topic.id}_${Date.now()}`;
      const payload = {
        sessionId,
        subjectId: result.topic.subjectId,
        topicId: result.topic.id,
        mode: 'explain_reasoning' as PracticeModeId,
        language: tutorLanguage,
        runNumber: 1,
        turnsUsed: 1,
        hintsUsed: 0,
        clarificationUsed: false,
        showSolutionUsed: false,
        assessmentLevel: result.assessmentLevel,
        checkpointsMet: result.correctCount,
        checkpointsTotal: result.totalCount,
        detectedMisconceptionIds: result.missedMisconceptionTags,
        correctedMisconceptionIds: [],
      };

      if (authProvider === 'supabase') {
        void submitServerConceptCheck({
          topicId: result.topic.id,
          answers: result.answers,
        });
      } else if (authProvider === 'firebase') {
        void persistPracticeSession(payload);
      } else {
        const todayIso = formatIsoDate();
        setGuestSessions((existing) => [
          {
            ...payload,
            userId: 'guest',
            status: 'completed',
            createdAtIso: new Date().toISOString(),
          },
          ...existing,
        ]);
        setGuestTopicMastery((existingMap) => {
          const prevMastery = existingMap[result.topic.id];
          const { masteryScore, masteryLevel } = computeMasteryScore({
            previousScore: prevMastery?.masteryScore ?? 0,
            assessmentLevel: result.assessmentLevel,
            checkpointsMet: result.correctCount,
            checkpointsTotal: result.totalCount,
            codingPassed: prevMastery?.codingPassed ?? false,
          });
          const { reviewIntervalDays, nextReviewAt } =
            computeNextSpacedRepetition(
              result.assessmentLevel,
              prevMastery?.reviewIntervalDays ?? 1,
              todayIso,
            );
          return {
            ...existingMap,
            [result.topic.id]: {
              topicId: result.topic.id,
              subjectId: result.topic.subjectId,
              userId: 'guest',
              masteryScore,
              masteryLevel,
              sessionsCompleted: (prevMastery?.sessionsCompleted ?? 0) + 1,
              codingPassed: prevMastery?.codingPassed ?? false,
              activeMisconceptions: result.missedMisconceptionTags.slice(0, 10),
              nextReviewAt,
              reviewIntervalDays,
            },
          };
        });
      }
    },
    [
      authProvider,
      persistPracticeSession,
      submitServerConceptCheck,
      tutorLanguage,
    ],
  );

  const activeSessions = isAuthenticated ? persistedSessions : guestSessions;
  const activeCodingSubmissions = isAuthenticated
    ? persistedCodingSubmissions
    : guestCodingSubmissions;
  const activeTopicMastery = isAuthenticated
    ? persistedTopicMastery
    : guestTopicMastery;

  const learnerAnalytics = useMemo(
    () =>
      buildLearnerAnalyticsSummary({
        profile: isAuthenticated ? profile : null,
        sessions: activeSessions,
        codingSubmissions: activeCodingSubmissions,
        topicMastery: activeTopicMastery,
      }),
    [
      activeCodingSubmissions,
      activeSessions,
      activeTopicMastery,
      isAuthenticated,
      profile,
    ],
  );

  const officialChallengeRun = runsByMode.full_trace;

  const dashboardLearningStatus = useMemo(() => {
    if (officialChallengeRun.runCompleted && officialChallengeRun.assessment) {
      return `Completed · ${officialChallengeRun.assessment.level}`;
    }
    const persistedBinary = activeTopicMastery['binary-search'];
    if (persistedBinary && persistedBinary.masteryLevel !== 'Not Started') {
      return `${persistedBinary.masteryLevel} · ${persistedBinary.masteryScore}%`;
    }
    if (officialChallengeRun.turnNumber > 0) {
      return 'In Progress';
    }
    return 'Not Started';
  }, [
    activeTopicMastery,
    officialChallengeRun.assessment,
    officialChallengeRun.runCompleted,
    officialChallengeRun.turnNumber,
  ]);

  const filteredModules = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) {
      return LEARNING_MODULES;
    }

    return LEARNING_MODULES.filter((module) => {
      const searchableText = [
        module.title,
        module.description,
        module.topic,
        module.level,
        module.learningMode,
        ...module.keywords,
      ]
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalized);
    });
  }, [searchQuery]);

  const userDisplayName =
    profile?.displayName ??
    supabaseUser?.displayName ??
    user?.displayName ??
    supabaseUser?.email ??
    user?.email ??
    null;

  const workspaceFallback = (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-[1080px] px-5 py-16 sm:px-8"
    >
      <p className="font-mono text-[13px] text-[#6B7280]">
        Loading learning workspace...
      </p>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col bg-[#FFFFFF] text-[#111827]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-md focus:bg-[#465685] focus:px-3.5 focus:py-2 focus:text-[13px] focus:font-medium focus:text-white"
        >
          Skip to main content
        </a>

        <div className="sr-only" role="status" aria-live="polite">
          {routeAnnouncement}
        </div>

        <Navbar
          currentView={currentView}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={handleSearchSubmit}
          userDisplayName={userDisplayName}
          isSigningIn={isSigningIn}
          authError={isAuthModalOpen ? null : authError}
          onSignIn={() => {
            clearAuthError();
            setIsAuthModalOpen(true);
          }}
          onSignOut={() => void signOutUser()}
          onDismissAuthError={clearAuthError}
          onNavigateSection={handleNavigateSection}
        />

        {(persistenceError || saveConfirmation) && (
          <div
            role={persistenceError ? 'alert' : 'status'}
            aria-live={persistenceError ? 'assertive' : 'polite'}
            className={`border-b ${
              persistenceError
                ? 'border-rose-200 bg-rose-50/80 text-rose-900'
                : 'border-[#E5E7EB] bg-[#F8F9FB] text-[#374151]'
            }`}
          >
            <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-4 px-5 py-2 sm:px-8">
              <p className="text-[12.5px] leading-[1.45]">
                {persistenceError ?? saveConfirmation}
              </p>
              {persistenceError && (
                <button
                  type="button"
                  onClick={clearPersistenceError}
                  className="shrink-0 text-[12px] font-medium text-rose-800 hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        <AuthModal
          isOpen={isAuthModalOpen}
          supabaseAuthConfigured={supabaseAuthConfigured}
          isSigningIn={isSigningIn}
          authError={authError}
          infoMessage={authInfoMessage}
          onClose={() => setIsAuthModalOpen(false)}
          onSignInEmail={signInWithEmail}
          onSignUpEmail={signUpWithEmail}
          onSignInGoogle={signInWithGoogle}
          onClearError={clearAuthError}
        />

        <main id="main-content" className="flex-1">
          <Suspense fallback={workspaceFallback}>
            <AnimatePresence
              mode="wait"
              onExitComplete={handleViewExitComplete}
            >
              {currentView === 'landing' && (
                <motion.div
                  key="landing-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <HeroSection
                    onStartLearning={openDashboard}
                    onExploreHowItWorks={() =>
                      handleNavigateSection('how-it-works')
                    }
                  />

                  <LearningSpace
                    modules={filteredModules}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    onSelectModule={openDashboard}
                    highlightModule={false}
                  />

                  <HowItWorks />
                </motion.div>
              )}

              {currentView === 'dashboard' && (
                <motion.div
                  key="dashboard-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <LearningDashboard
                    onBackToHome={() => returnToHome('top')}
                    onOpenVisualizer={() => openVisualizer(false, null)}
                    onOpenPractice={openPractice}
                    onOpenCodingLab={openCodingLab}
                    searchQuery={searchQuery}
                    onClearSearch={() => setSearchQuery('')}
                    learningStatus={dashboardLearningStatus}
                    isSignedIn={isAuthenticated}
                    isSyncingData={isSyncingData}
                    analytics={learnerAnalytics}
                    sessions={activeSessions}
                    codingSubmissions={activeCodingSubmissions}
                    topicMastery={activeTopicMastery}
                    onSignIn={() => {
                      clearAuthError();
                      setIsAuthModalOpen(true);
                    }}
                    onCompleteConceptCheck={handleCompleteConceptCheck}
                  />
                </motion.div>
              )}

              {currentView === 'visualizer' && (
                <motion.div
                  key="visualizer-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <BinarySearchVisualizer
                    onBackToDashboard={openDashboard}
                    onOpenPractice={openPractice}
                    openedFromPractice={visualizerOpenedFromPractice}
                    onOpenCodingLab={openCodingLab}
                    openedFromCodingLab={visualizerOpenedFromCodingLab}
                    codeTraceComparison={codeTraceComparison}
                    onClearCodeTraceComparison={() =>
                      setCodeTraceComparison(null)
                    }
                    tutorVisualFocus={tutorVisualFocus}
                    onClearTutorVisualFocus={() => setTutorVisualFocus(null)}
                  />
                </motion.div>
              )}

              {currentView === 'practice' && (
                <motion.div
                  key="practice-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <PracticeWorkspace
                    runState={practiceRun}
                    activeMode={activePracticeMode}
                    language={tutorLanguage}
                    pendingAction={pendingAction}
                    onSelectMode={handleSelectPracticeMode}
                    onSelectLanguage={handleSelectTutorLanguage}
                    onDraftChange={handlePracticeDraftChange}
                    onSubmitAttempt={() => executeTutorTurn('submit')}
                    onRequestSolution={() => executeTutorTurn('show_solution')}
                    onRetryLastAction={handleRetryLastAction}
                    onStartNewRun={handlePracticeStartNewRun}
                    onDismissError={handleDismissPracticeError}
                    onBackToDashboard={openDashboard}
                    onOpenVisualizer={() => openVisualizer(true, null)}
                    onOpenVisualizerWithFocus={(focus) =>
                      openVisualizer(true, focus)
                    }
                  />
                </motion.div>
              )}

              {currentView === 'coding-lab' && (
                <motion.div
                  key="coding-lab-view"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: EASE_OUT }}
                >
                  <CodingLab
                    language={codingLanguage}
                    mode={codingMode}
                    code={activeCodingCode}
                    execution={codingExecution}
                    review={codingReview}
                    progress={codingProgress}
                    isExecuting={isCodingExecuting}
                    isReviewing={isCodingReviewing}
                    errorMessage={codingError}
                    onSelectLanguage={handleCodingLanguageChange}
                    onSelectMode={handleCodingModeChange}
                    onCodeChange={handleCodingCodeChange}
                    onRunCode={handleRunCodingCode}
                    onSubmitSolution={() => handleCodingReviewRequest(false)}
                    onRequestReview={(reveal) =>
                      handleCodingReviewRequest(Boolean(reveal))
                    }
                    onResetCode={handleResetCodingCode}
                    onDismissError={() => setCodingError(null)}
                    onBackToDashboard={openDashboard}
                    onOpenVisualizerCompare={(comparison) =>
                      openVisualizer(false, null, true, comparison)
                    }
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </Suspense>
        </main>

        <Footer onNavigateSection={handleNavigateSection} />
      </div>
    </MotionConfig>
  );
}
