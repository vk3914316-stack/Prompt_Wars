import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Crosshair,
  Eye,
  Globe,
  HelpCircle,
  Lightbulb,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { LEARNING_OBJECTIVES } from '../data/learningContent';
import { PRACTICE_MODE_ORDER, PRACTICE_MODES } from '../data/practiceModes';
import type {
  PracticeModeId,
  PracticeRunState,
  TutorConversationEntry,
  TutorLanguage,
  TutorVisualFocus,
} from '../types/practice';
import { AssessmentResults } from './AssessmentResults';

interface PracticeWorkspaceProps {
  runState: PracticeRunState;
  activeMode: PracticeModeId;
  language: TutorLanguage;
  pendingAction: 'submit' | 'show_solution' | null;
  onSelectMode: (mode: PracticeModeId) => void;
  onSelectLanguage: (language: TutorLanguage) => void;
  onDraftChange: (value: string) => void;
  onSubmitAttempt: () => void;
  onRequestSolution: () => void;
  onRetryLastAction: () => void;
  onStartNewRun: () => void;
  onDismissError: () => void;
  onBackToDashboard: () => void;
  onOpenVisualizer: () => void;
  onOpenVisualizerWithFocus: (focus: TutorVisualFocus) => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

interface TutorLabelMeta {
  label: string;
  accent: boolean;
  icon: 'clarification' | 'hint' | 'solution' | 'summary' | 'redirect';
}

function getTutorLabelMeta(entry: TutorConversationEntry): TutorLabelMeta {
  if (entry.status === 'clarification') {
    return {
      label: 'Clarification',
      accent: true,
      icon: 'clarification',
    };
  }
  if (entry.hintLevel === 1) {
    return {
      label: 'Hint 1 of 2',
      accent: true,
      icon: 'hint',
    };
  }
  if (entry.hintLevel === 2) {
    return {
      label: 'Hint 2 of 2',
      accent: true,
      icon: 'hint',
    };
  }
  if (entry.status === 'solution') {
    return {
      label: 'Worked Solution',
      accent: true,
      icon: 'solution',
    };
  }
  if (entry.status === 'correct') {
    return {
      label: 'Learning Summary',
      accent: true,
      icon: 'summary',
    };
  }
  if (entry.status === 'off_topic') {
    return {
      label: 'Redirect to Exercise',
      accent: false,
      icon: 'redirect',
    };
  }
  return {
    label: 'Guidance',
    accent: false,
    icon: 'clarification',
  };
}

function TutorLabelIcon({ icon }: { icon: TutorLabelMeta['icon'] }) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  switch (icon) {
    case 'hint':
      return <Lightbulb className={cls} aria-hidden="true" />;
    case 'summary':
      return <Check className={cls} aria-hidden="true" />;
    case 'solution':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'redirect':
      return <Compass className={cls} aria-hidden="true" />;
    case 'clarification':
    default:
      return <HelpCircle className={cls} aria-hidden="true" />;
  }
}

export function PracticeWorkspace({
  runState,
  activeMode,
  language,
  pendingAction,
  onSelectMode,
  onSelectLanguage,
  onDraftChange,
  onSubmitAttempt,
  onRequestSolution,
  onRetryLastAction,
  onStartNewRun,
  onDismissError,
  onBackToDashboard,
  onOpenVisualizer,
  onOpenVisualizerWithFocus,
}: PracticeWorkspaceProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const conversationEndRef = useRef<HTMLDivElement>(null);
  const assessmentRef = useRef<HTMLDivElement>(null);

  const modeConfig = PRACTICE_MODES[activeMode];

  const {
    runNumber,
    draftText,
    turnNumber,
    maxTurns,
    hintsUsed,
    maxHints,
    runCompleted,
    conversation,
    assessment,
    isSubmitting,
    errorMessage,
  } = runState;

  const wordCount = countWords(draftText);
  const characterCount = draftText.length;

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

    if (runCompleted && assessment) {
      assessmentRef.current?.scrollIntoView({
        behavior,
        block: 'nearest',
      });
      return;
    }

    if (conversation.length > 0 || isSubmitting) {
      conversationEndRef.current?.scrollIntoView({
        behavior,
        block: 'nearest',
      });
    }
  }, [conversation.length, isSubmitting, runCompleted, assessment]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || runCompleted) {
      return;
    }
    onSubmitAttempt();
  };

  const handleTextareaKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isSubmitting && !runCompleted) {
        onSubmitAttempt();
      }
    }
  };

  const handleResetRun = () => {
    if (isSubmitting) {
      return;
    }
    onStartNewRun();
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const sessionStatusText = isSubmitting
    ? 'Reviewing'
    : runCompleted
      ? 'Run complete'
      : turnNumber === 0
        ? 'Ready'
        : 'In progress';

  return (
    <div id="top" className="bg-[#FFFFFF]">
      {/* Header */}
      <section
        aria-labelledby="practice-heading"
        className="pt-10 pb-8 sm:pt-16 sm:pb-10 lg:pt-20 lg:pb-12"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
            >
              <button
                type="button"
                onClick={onBackToDashboard}
                className="group inline-flex min-h-[44px] items-center gap-2 text-[14px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] cursor-pointer"
              >
                <ArrowLeft
                  className="h-4 w-4 text-[#6B7280] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-[#111827]"
                  aria-hidden="true"
                />
                <span>Back to Learning Dashboard</span>
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.04, ease: EASE_OUT }}
              className="flex items-center gap-4"
            >
              <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
                {modeConfig.code} · Run {runNumber}
              </span>
              <button
                type="button"
                onClick={handleResetRun}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-2 text-[13.5px] font-medium text-[#4B5563] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start New Run</span>
              </button>
            </motion.div>
          </div>

          <div className="mt-6 max-w-[680px] sm:mt-9">
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.05, ease: EASE_OUT }}
              className="font-mono text-[13px] font-medium tracking-[-0.01em] text-[#465685]"
            >
              Stage 03 · Practice Workspace
            </motion.p>

            <motion.h1
              id="practice-heading"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.08, ease: EASE_OUT }}
              className="mt-3.5 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#111827]"
            >
              Practice Binary Search
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.11, ease: EASE_OUT }}
              className="mt-4 max-w-[58ch] text-[16px] leading-[1.65] text-[#4B5563] sm:text-[17px]"
            >
              Walk through the algorithm in your own words. LearnMate identifies
              specific reasoning misconceptions and guides you with adaptive
              hints and visual checkpoints.
            </motion.p>
          </div>

          {/* Practice Modes Selector (Official Challenge clearly separated from additional practice modes) */}
          <div
            role="region"
            aria-label="Binary Search practice modes"
            className="mt-8 border-t border-[#ECEEF2] pt-6"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[12px] font-medium text-[#6B7280]">
                Select practice mode (each mode runs an isolated 3-turn / 2-hint
                session)
              </p>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {PRACTICE_MODE_ORDER.map((modeId, index) => {
                const item = PRACTICE_MODES[modeId];
                const isSelected = modeId === activeMode;

                return (
                  <div key={modeId} className="inline-flex items-center gap-2">
                    {index === 1 && (
                      <span
                        aria-hidden="true"
                        className="hidden h-5 w-px bg-[#E5E7EB] sm:inline-block"
                      />
                    )}
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => onSelectMode(modeId)}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-[13.5px] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                        isSelected
                          ? 'border-[#465685] bg-[#EEF1F7] font-semibold text-[#37456E]'
                          : 'border-[#E5E7EB] bg-[#FFFFFF] font-medium text-[#4B5563] hover:bg-[#F8F9FB] hover:text-[#111827]'
                      }`}
                    >
                      <span className="font-mono text-[11px] text-[#465685]">
                        {item.code}
                      </span>
                      <span>{item.shortLabel}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Practice Workspace */}
      <section
        aria-label="Binary Search practice problem and AI tutoring workspace"
        className="border-y border-[#ECEEF2] bg-[#F8F9FB] py-10 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
            {/* Left Section — Problem Panel (sticky on desktop so array & target stay visible) */}
            <motion.aside
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.12, ease: EASE_OUT }}
              aria-labelledby="problem-panel-heading"
              className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8 lg:sticky lg:top-24 lg:col-span-5"
            >
              <p className="font-mono text-[12px] font-medium text-[#465685]">
                {modeConfig.category === 'official'
                  ? 'Official Challenge · Practice problem'
                  : `${modeConfig.code} · Additional practice`}
              </p>

              <h2
                id="problem-panel-heading"
                className="mt-2.5 font-display text-[20px] font-semibold tracking-[-0.02em] text-[#111827] sm:text-[22px]"
              >
                {modeConfig.title}
              </h2>

              <p className="mt-3 text-[14.5px] leading-[1.65] text-[#4B5563]">
                {modeConfig.prompt}
              </p>

              {/* Supplied Array & Target Reference */}
              <div className="mt-6 rounded-lg border border-[#ECEEF2] bg-[#F8F9FB] p-4 sm:p-5">
                <dl className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#ECEEF2] pb-3.5 font-mono text-[13px] tabular-nums">
                  <div className="inline-flex items-baseline gap-2">
                    <dt className="text-[#6B7280]">Target:</dt>
                    <dd className="text-[15px] font-semibold text-[#465685]">
                      {modeConfig.target}
                      {activeMode === 'missing_target' ? ' (check presence)' : ''}
                    </dd>
                  </div>
                  <span className="text-[11.5px] text-[#6B7280]">
                    Zero-based indices (0–{modeConfig.array.length - 1})
                  </span>
                </dl>

                <div className="mt-3.5">
                  <p className="font-mono text-[12px] text-[#4B5563]">
                    Array: [{modeConfig.array.join(', ')}]
                  </p>

                  <div className="mt-3 overflow-x-auto pb-1">
                    <div
                      role="list"
                      aria-label="Practice array elements with zero-based indices"
                      className="grid min-w-[300px] grid-cols-9 gap-1"
                    >
                      {modeConfig.array.map((value, index) => (
                        <div
                          key={index}
                          role="listitem"
                          aria-label={`Index ${index}, value ${value}`}
                          className="flex flex-col items-center"
                        >
                          <span className="flex h-9 w-full items-center justify-center rounded border border-[#E5E7EB] bg-[#FFFFFF] font-mono text-[12.5px] font-medium tabular-nums text-[#111827]">
                            {value}
                          </span>
                          <span className="mt-1 font-mono text-[10.5px] tabular-nums text-[#6B7280]">
                            {index}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Mode-specific Prompt Context (Predict Next Step pointers or Find the Mistake trace) */}
                {modeConfig.contextHeading && modeConfig.contextLines && (
                  <div className="mt-4 border-t border-[#ECEEF2] pt-3.5">
                    <p className="font-mono text-[11.5px] font-semibold text-[#465685]">
                      {modeConfig.contextHeading}
                    </p>
                    <dl className="mt-2 space-y-1.5 font-mono text-[12px] tabular-nums">
                      {modeConfig.contextLines.map((line, idx) => (
                        <div
                          key={idx}
                          className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2"
                        >
                          <dt className="shrink-0 text-[#6B7280]">
                            {line.label}:
                          </dt>
                          <dd className="font-medium text-[#111827]">
                            {line.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>

              {/* Required Elements Checklist */}
              <div className="mt-6 border-t border-[#ECEEF2] pt-6">
                <h3 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                  Include in your explanation
                </h3>
                <ul className="mt-3 space-y-2.5 text-[14px] leading-[1.6] text-[#4B5563]">
                  {modeConfig.checklist.map((item, idx) => (
                    <li key={idx} className="flex items-baseline gap-3">
                      <span className="shrink-0 font-mono text-[11.5px] font-medium tabular-nums text-[#465685]">
                        0{idx + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Learning Objectives */}
              <div className="mt-6 border-t border-[#ECEEF2] pt-6">
                <h3 className="font-display text-[15px] font-semibold tracking-[-0.01em] text-[#111827]">
                  Learning Objectives
                </h3>
                <ol className="mt-3 space-y-2.5 text-[13.5px] leading-[1.6] text-[#4B5563]">
                  {LEARNING_OBJECTIVES.map((objective) => (
                    <li
                      key={objective.index}
                      className="flex items-baseline gap-3"
                    >
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#6B7280]">
                        {objective.index}
                      </span>
                      <span>{objective.text}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Link to Binary Search Visualizer */}
              <div className="mt-6 border-t border-[#ECEEF2] pt-5">
                <button
                  type="button"
                  onClick={onOpenVisualizer}
                  className="group inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
                >
                  <span>Open Binary Search Visualizer</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
                <p className="mt-1 text-[12.5px] leading-[1.5] text-[#6B7280]">
                  Your conversation and draft stay preserved if you switch to
                  review the steps.
                </p>
              </div>
            </motion.aside>

            {/* Right Section — Tutor Conversation & Your Attempt */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.16, ease: EASE_OUT }}
              className="space-y-6 lg:col-span-7"
            >
              {/* Tutoring Conversation Area */}
              <section
                aria-labelledby="tutor-conversation-heading"
                aria-busy={isSubmitting}
                className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8"
              >
                {/* Header, Language Switch & Clear Turn/Hint Counters */}
                <div className="border-b border-[#ECEEF2] pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-baseline gap-3">
                      <h2
                        id="tutor-conversation-heading"
                        className="font-display text-[18px] font-semibold tracking-[-0.015em] text-[#111827]"
                      >
                        Guided session
                      </h2>
                      <span className="font-mono text-[12px] font-medium text-[#465685]">
                        {sessionStatusText}
                      </span>
                    </div>

                    {/* Explanation Language Switch (English / Hindi) */}
                    <div
                      role="group"
                      aria-label="Tutor explanation language"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-0.5"
                    >
                      <Globe
                        className="ml-2 h-3.5 w-3.5 text-[#6B7280]"
                        aria-hidden="true"
                      />
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onSelectLanguage('en')}
                        aria-pressed={language === 'en'}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                          language === 'en'
                            ? 'bg-[#FFFFFF] text-[#111827] shadow-2xs'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onSelectLanguage('hi')}
                        aria-pressed={language === 'hi'}
                        className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                          language === 'hi'
                            ? 'bg-[#FFFFFF] text-[#111827] shadow-2xs'
                            : 'text-[#6B7280] hover:text-[#111827]'
                        }`}
                      >
                        हिन्दी
                      </button>
                    </div>
                  </div>

                  {/* Structured Session Metrics Strip */}
                  <dl
                    aria-label="Session progress counters"
                    className="mt-4 grid grid-cols-2 gap-4 border-t border-[#ECEEF2] pt-4 sm:gap-6"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2 font-mono text-[12px] tabular-nums">
                        <dt className="text-[#6B7280]">Turns used</dt>
                        <dd className="font-semibold text-[#111827]">
                          {turnNumber} of {maxTurns}
                        </dd>
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-2 grid grid-cols-3 gap-1.5"
                      >
                        {Array.from({ length: maxTurns }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1 rounded-full transition-colors duration-200 ${
                              idx < turnNumber ? 'bg-[#465685]' : 'bg-[#ECEEF2]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2 font-mono text-[12px] tabular-nums">
                        <dt className="text-[#6B7280]">Hints used</dt>
                        <dd className="font-semibold text-[#111827]">
                          {hintsUsed} of {maxHints}
                        </dd>
                      </div>
                      <div
                        aria-hidden="true"
                        className="mt-2 grid grid-cols-2 gap-1.5"
                      >
                        {Array.from({ length: maxHints }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1 rounded-full transition-colors duration-200 ${
                              idx < hintsUsed ? 'bg-[#465685]' : 'bg-[#ECEEF2]'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </dl>
                </div>

                {/* Conversation Thread */}
                <div aria-live="polite" className="mt-5 space-y-4">
                  {conversation.length === 0 && !isSubmitting ? (
                    <div className="rounded-lg border border-[#ECEEF2] bg-[#F8F9FB]/70 p-4 sm:p-5">
                      <p className="font-mono text-[12px] font-semibold text-[#465685]">
                        LearnMate Tutor
                      </p>
                      <p className="mt-2 text-[15px] leading-[1.68] text-[#4B5563]">
                        {modeConfig.prompt} You have up to {maxTurns} turns in
                        this run, with up to {maxHints} adaptive hints if you
                        get stuck.
                        {language === 'hi'
                          ? ' Tutor explanations will be delivered in simple Hindi while keeping technical terms (low, high, mid, array[mid]) intact.'
                          : ''}
                      </p>
                    </div>
                  ) : (
                    <ol className="space-y-4">
                      {conversation.map((entry) => {
                        const isTutor = entry.role === 'tutor';
                        const labelMeta = isTutor
                          ? getTutorLabelMeta(entry)
                          : null;
                        const activeMisconceptionsForTurn =
                          entry.detectedMisconceptions?.filter(
                            (m) => m.correctedOnTurn === undefined,
                          ) ?? [];

                        return (
                          <li
                            key={entry.id}
                            className={`rounded-lg border p-4 sm:p-5 ${
                              isTutor
                                ? labelMeta?.accent
                                  ? 'border-[#465685]/30 bg-[#FFFFFF]'
                                  : 'border-[#E5E7EB] bg-[#FFFFFF]'
                                : 'border-[#ECEEF2] bg-[#F8F9FB]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                                <span
                                  className={`font-mono text-[12px] font-semibold ${
                                    isTutor
                                      ? 'text-[#465685]'
                                      : 'text-[#111827]'
                                  }`}
                                >
                                  {isTutor ? 'LearnMate Tutor' : 'You'}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-[#D1D5DB]"
                                >
                                  ·
                                </span>
                                <span className="font-mono text-[11.5px] tabular-nums text-[#6B7280]">
                                  Turn {entry.turnNumber} of {maxTurns}
                                </span>
                                {labelMeta && (
                                  <>
                                    <span
                                      aria-hidden="true"
                                      className="text-[#D1D5DB]"
                                    >
                                      ·
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold ${
                                        labelMeta.accent
                                          ? 'text-[#465685]'
                                          : 'text-[#4B5563]'
                                      }`}
                                    >
                                      <TutorLabelIcon icon={labelMeta.icon} />
                                      <span>{labelMeta.label}</span>
                                    </span>
                                  </>
                                )}
                              </div>

                              <span className="font-mono text-[11.5px] tabular-nums text-[#6B7280]">
                                {entry.timestamp}
                              </span>
                            </div>

                            <p
                              className={`mt-3 whitespace-pre-wrap break-words text-[15px] leading-[1.68] ${
                                entry.isEmptySubmission ||
                                entry.isShowSolutionRequest
                                  ? 'italic text-[#6B7280]'
                                  : isTutor
                                    ? 'text-[#111827]'
                                    : 'text-[#374151]'
                              }`}
                            >
                              {entry.content}
                            </p>

                            {/* Detected Reasoning Misconception Focus (when present on a hint turn) */}
                            {isTutor &&
                              entry.status === 'hint' &&
                              activeMisconceptionsForTurn.length > 0 && (
                                <div className="mt-4 border-t border-[#ECEEF2] pt-3.5">
                                  <p className="font-mono text-[11.5px] font-medium text-[#465685]">
                                    Reasoning focus identified:
                                  </p>
                                  <ul className="mt-1.5 space-y-1 text-[13.5px] leading-[1.55] text-[#4B5563]">
                                    {activeMisconceptionsForTurn.map((m) => (
                                      <li
                                        key={m.id}
                                        className="flex items-baseline gap-2"
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="font-mono text-[11px] font-medium text-[#465685]"
                                        >
                                          –
                                        </span>
                                        <span>{m.label}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                            {/* Visual Learning Support Callout (Tutor -> Visualizer Sync) */}
                            {isTutor && entry.visualFocus && !entry.solution && (
                              <div className="mt-4 rounded-lg border border-[#465685]/25 bg-[#F8F9FB] p-3.5">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="flex items-start gap-2.5">
                                    <Crosshair
                                      className="mt-0.5 h-4 w-4 shrink-0 text-[#465685]"
                                      aria-hidden="true"
                                    />
                                    <div>
                                      <p className="font-mono text-[11.5px] font-semibold text-[#465685]">
                                        Visual support · low ={' '}
                                        {entry.visualFocus.low}, high ={' '}
                                        {entry.visualFocus.high}
                                        {entry.visualFocus.mid !== null
                                          ? `, mid = ${entry.visualFocus.mid}`
                                          : ''}
                                      </p>
                                      <p className="mt-0.5 text-[13px] leading-[1.55] text-[#4B5563]">
                                        {entry.visualFocus.title}
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenVisualizerWithFocus(
                                        entry.visualFocus!,
                                      )
                                    }
                                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#465685]/35 bg-[#FFFFFF] px-3 py-1.5 text-[12.5px] font-medium text-[#465685] transition-colors hover:bg-[#EEF1F7] whitespace-nowrap cursor-pointer"
                                  >
                                    <span>Inspect in Visualizer</span>
                                    <ArrowRight
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Missing Concepts (only when returned on partial/hint/clarification) */}
                            {isTutor &&
                              entry.missingConcepts &&
                              entry.missingConcepts.length > 0 &&
                              !entry.solution && (
                                <div className="mt-4 border-t border-[#ECEEF2] pt-3.5">
                                  <p className="font-mono text-[11.5px] font-medium text-[#6B7280]">
                                    Details to address next:
                                  </p>
                                  <ul className="mt-2 space-y-1.5 text-[13.5px] leading-[1.55] text-[#4B5563]">
                                    {entry.missingConcepts.map(
                                      (concept, idx) => (
                                        <li
                                          key={idx}
                                          className="flex items-baseline gap-2.5"
                                        >
                                          <span
                                            aria-hidden="true"
                                            className="font-mono text-[11px] font-medium text-[#465685]"
                                          >
                                            –
                                          </span>
                                          <span>{concept}</span>
                                        </li>
                                      ),
                                    )}
                                  </ul>
                                </div>
                              )}

                            {/* Worked Solution (only when permitted: Turn 3 reveal or explicit Show Solution) */}
                            {isTutor && entry.solution && (
                              <div className="mt-4 rounded-lg border border-[#ECEEF2] bg-[#F8F9FB] p-4 sm:p-5">
                                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ECEEF2] pb-3">
                                  <p className="font-mono text-[12px] font-semibold text-[#465685]">
                                    Worked Solution · Target{' '}
                                    {entry.solution.target}
                                  </p>
                                  <span className="font-mono text-[11.5px] tabular-nums text-[#6B7280]">
                                    Initial: low = {entry.solution.initialLow},
                                    high = {entry.solution.initialHigh}
                                  </span>
                                </div>

                                {entry.solution.summaryNote && (
                                  <p className="mt-3 text-[13.5px] leading-[1.6] text-[#111827]">
                                    {entry.solution.summaryNote}
                                  </p>
                                )}

                                <ol className="mt-3 divide-y divide-[#ECEEF2]">
                                  {entry.solution.iterations.map((iter) => (
                                    <li
                                      key={iter.iteration}
                                      className="py-3 first:pt-1 last:pb-1"
                                    >
                                      <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-[12px] tabular-nums">
                                        <span className="font-semibold text-[#111827]">
                                          Iteration {iter.iteration}
                                        </span>
                                        <span className="text-[#4B5563]">
                                          low = {iter.low}, high = {iter.high},
                                          mid = {iter.mid} (array[{iter.mid}] ={' '}
                                          {iter.value})
                                        </span>
                                      </div>
                                      <p className="mt-1 text-[13.5px] leading-[1.55] text-[#4B5563]">
                                        {iter.comparison} · {iter.update}
                                      </p>
                                    </li>
                                  ))}
                                </ol>

                                <dl className="mt-3 flex flex-col gap-y-1.5 border-t border-[#ECEEF2] pt-3 font-mono text-[12px] tabular-nums sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3.5">
                                  <div className="inline-flex items-baseline gap-1.5">
                                    <dt className="text-[#6B7280]">
                                      Result:
                                    </dt>
                                    <dd className="font-semibold text-[#111827]">
                                      {entry.solution.finalIndex === null
                                        ? 'Not found (absent)'
                                        : `Index ${entry.solution.finalIndex}`}
                                    </dd>
                                  </div>
                                  <span
                                    aria-hidden="true"
                                    className="hidden text-[#D1D5DB] sm:inline"
                                  >
                                    ·
                                  </span>
                                  <div className="inline-flex items-baseline gap-1.5">
                                    <dt className="text-[#6B7280]">
                                      Middle elements inspected:
                                    </dt>
                                    <dd className="font-semibold text-[#111827]">
                                      {entry.solution.middleElementsInspected}
                                    </dd>
                                  </div>
                                  <span
                                    aria-hidden="true"
                                    className="hidden text-[#D1D5DB] sm:inline"
                                  >
                                    ·
                                  </span>
                                  <div className="inline-flex items-baseline gap-1.5">
                                    <dt className="text-[#6B7280]">
                                      Complexity:
                                    </dt>
                                    <dd className="font-semibold text-[#111827]">
                                      {entry.solution.timeComplexity} time,{' '}
                                      {entry.solution.spaceComplexity} space
                                    </dd>
                                  </div>
                                </dl>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Loading State */}
                  <AnimatePresence>
                    {isSubmitting && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        role="status"
                        aria-live="polite"
                        className="flex items-center gap-3 rounded-lg border border-[#465685]/25 bg-[#F8F9FB] px-4 py-3.5 text-[14px] text-[#37456E]"
                      >
                        <Loader2
                          className="h-4 w-4 shrink-0 animate-spin text-[#465685]"
                          aria-hidden="true"
                        />
                        <span>
                          {pendingAction === 'show_solution'
                            ? 'Preparing the worked Binary Search solution...'
                            : 'LearnMate Tutor is reviewing your reasoning...'}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Friendly Error State with Retry */}
                  <AnimatePresence>
                    {errorMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18, ease: EASE_OUT }}
                        role="alert"
                        className="rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <AlertCircle
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-[14px] font-semibold text-[#991B1B]">
                                Tutor response unavailable
                              </p>
                              <p className="mt-1 text-[13.5px] leading-[1.55] text-[#7F1D1D]">
                                {errorMessage}
                              </p>
                              {!runCompleted && (
                                <div className="mt-3 flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={onRetryLastAction}
                                    disabled={isSubmitting}
                                    className="inline-flex min-h-[36px] items-center rounded-md border border-[#DC2626]/35 bg-[#FFFFFF] px-3 py-1.5 text-[13px] font-medium text-[#991B1B] transition-colors hover:bg-[#FEE2E2] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                                  >
                                    Try again
                                  </button>
                                  <span className="text-[12px] text-[#7F1D1D]">
                                    Your draft is preserved below.
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onDismissError}
                            aria-label="Dismiss error message"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#991B1B] transition-colors hover:bg-[#FEE2E2] cursor-pointer"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div ref={conversationEndRef} />
                </div>
              </section>

              {/* Assessment Results (shown strictly after run completes) or Response Composer */}
              {runCompleted && assessment ? (
                <div ref={assessmentRef}>
                  <AssessmentResults
                    assessment={assessment}
                    onStartNewRun={handleResetRun}
                    onOpenVisualizer={onOpenVisualizer}
                  />
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  aria-labelledby="attempt-heading"
                  aria-busy={isSubmitting}
                  className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <p className="font-mono text-[12px] font-medium text-[#465685]">
                        Your attempt · {modeConfig.shortLabel}
                      </p>
                      <h2
                        id="attempt-heading"
                        className="mt-2 font-display text-[20px] font-semibold tracking-[-0.02em] text-[#111827] sm:text-[22px]"
                      >
                        <label
                          htmlFor="practice-explanation"
                          className="cursor-pointer"
                        >
                          Explain your approach
                        </label>
                      </h2>
                    </div>

                    <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
                      {wordCount} {wordCount === 1 ? 'word' : 'words'} ·{' '}
                      {characterCount}{' '}
                      {characterCount === 1 ? 'character' : 'characters'}
                    </span>
                  </div>

                  <div className="mt-4">
                    <textarea
                      ref={textareaRef}
                      id="practice-explanation"
                      name="explanation"
                      rows={8}
                      disabled={runCompleted || isSubmitting}
                      value={draftText}
                      onChange={(event) => onDraftChange(event.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      aria-describedby="practice-input-hint"
                      placeholder={
                        runCompleted
                          ? 'This practice run is complete. Click Start New Run to begin a fresh 3-turn attempt.'
                          : modeConfig.placeholder
                      }
                      className="min-h-[196px] w-full resize-y rounded-lg border border-[#E5E7EB] bg-[#F8F9FB]/60 px-4 py-3.5 text-[15.5px] leading-[1.7] text-[#111827] placeholder:text-[#6B7280]/85 transition-colors duration-150 focus:border-[#465685] focus:bg-[#FFFFFF] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8F9FB] disabled:text-[#6B7280]"
                    />
                    <p
                      id="practice-input-hint"
                      className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#6B7280]"
                    >
                      <span>
                        Write in plain language using zero-based indices.
                      </span>
                      <span className="hidden font-mono text-[11.5px] sm:inline">
                        Ctrl+Enter / ⌘+Enter to submit
                      </span>
                    </p>
                  </div>

                  {/* Controls Bar */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#ECEEF2] pt-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={isSubmitting || runCompleted}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#465685] px-5 py-2.5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                      >
                        {isSubmitting && pendingAction === 'submit' ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Reviewing...</span>
                          </>
                        ) : (
                          <span>Submit Answer</span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={onRequestSolution}
                        disabled={isSubmitting || runCompleted}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F8F9FB] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                      >
                        {isSubmitting && pendingAction === 'show_solution' ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin text-[#465685]"
                              aria-hidden="true"
                            />
                            <span>Loading Solution...</span>
                          </>
                        ) : (
                          <>
                            <Eye
                              className="h-4 w-4 text-[#6B7280]"
                              aria-hidden="true"
                            />
                            <span>Show Solution</span>
                          </>
                        )}
                      </button>
                    </div>

                    {runCompleted ? (
                      <button
                        type="button"
                        onClick={handleResetRun}
                        className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Start New Run</span>
                      </button>
                    ) : (
                      <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
                        {maxTurns - turnNumber}{' '}
                        {maxTurns - turnNumber === 1 ? 'turn' : 'turns'}{' '}
                        remaining
                      </span>
                    )}
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}
