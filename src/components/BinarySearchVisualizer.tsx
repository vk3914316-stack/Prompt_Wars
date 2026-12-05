import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  BINARY_SEARCH_STEPS,
  CONCEPT_CARD_COMPLEXITY,
  PRACTICE_ARRAY,
  PRACTICE_TARGET,
} from '../data/binarySearchSteps';
import type { TutorVisualFocus } from '../types/practice';
import type { CodeTraceVisualizerComparison } from '../types/codingLab';
import { ComplexityExplainer } from './ComplexityExplainer';

interface BinarySearchVisualizerProps {
  onBackToDashboard: () => void;
  onOpenPractice?: () => void;
  openedFromPractice?: boolean;
  onOpenCodingLab?: () => void;
  openedFromCodingLab?: boolean;
  codeTraceComparison?: CodeTraceVisualizerComparison | null;
  onClearCodeTraceComparison?: () => void;
  tutorVisualFocus?: TutorVisualFocus | null;
  onClearTutorVisualFocus?: () => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];
const AUTO_PLAY_INTERVAL_MS = 1650;
const LAST_STEP_INDEX = BINARY_SEARCH_STEPS.length - 1;

export function BinarySearchVisualizer({
  onBackToDashboard,
  onOpenPractice,
  openedFromPractice = false,
  onOpenCodingLab,
  openedFromCodingLab = false,
  codeTraceComparison = null,
  onClearCodeTraceComparison,
  tutorVisualFocus = null,
  onClearTutorVisualFocus,
}: BinarySearchVisualizerProps) {
  const [stepIndex, setStepIndex] = useState(() =>
    tutorVisualFocus
      ? Math.min(Math.max(tutorVisualFocus.stepIndex, 0), LAST_STEP_INDEX)
      : codeTraceComparison && codeTraceComparison.steps.length > 0
        ? 1
        : 0,
  );
  const [isPlaying, setIsPlaying] = useState(false);

  // Sync step index cleanly whenever tutor visual focus updates
  useEffect(() => {
    if (!tutorVisualFocus) {
      return;
    }
    const clamped = Math.min(
      Math.max(tutorVisualFocus.stepIndex, 0),
      LAST_STEP_INDEX,
    );
    setIsPlaying(false);
    setStepIndex(clamped);
  }, [tutorVisualFocus]);

  const currentStep = BINARY_SEARCH_STEPS[stepIndex];
  const isAtStart = stepIndex === 0;
  const isAtEnd = stepIndex >= LAST_STEP_INDEX || currentStep.isFound;
  const isTutorFocusActiveOnStep =
    tutorVisualFocus !== null && tutorVisualFocus.stepIndex === stepIndex;

  const handleNextStep = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.min(prev + 1, LAST_STEP_INDEX));
  }, []);

  const handlePreviousStep = useCallback(() => {
    setIsPlaying(false);
    setStepIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }

    if (stepIndex >= LAST_STEP_INDEX) {
      setStepIndex(0);
    }
    setIsPlaying(true);
  }, [isPlaying, stepIndex]);

  // Auto Play timer advancing strictly one iteration at a time and stopping on found
  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    if (stepIndex >= LAST_STEP_INDEX) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setStepIndex((prev) => {
        const next = Math.min(prev + 1, LAST_STEP_INDEX);
        if (next >= LAST_STEP_INDEX) {
          setIsPlaying(false);
        }
        return next;
      });
    }, AUTO_PLAY_INTERVAL_MS);

    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex]);

  // Keyboard shortcuts for smooth stepping when focus is not inside an input
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'ArrowRight' && !isAtEnd) {
        event.preventDefault();
        handleNextStep();
      } else if (event.key === 'ArrowLeft' && !isAtStart) {
        event.preventDefault();
        handlePreviousStep();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAtEnd, isAtStart, handleNextStep, handlePreviousStep]);

  const activeRangeStartPercent =
    (currentStep.low / PRACTICE_ARRAY.length) * 100;
  const activeRangeWidthPercent =
    ((currentStep.high - currentStep.low + 1) / PRACTICE_ARRAY.length) * 100;

  return (
    <div id="top" className="bg-[#FFFFFF]">
      {/* Header */}
      <section
        aria-labelledby="visualizer-heading"
        className="pt-10 pb-10 sm:pt-16 sm:pb-14 lg:pt-20 lg:pb-16"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex flex-wrap items-center justify-between gap-4"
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

            {openedFromPractice && onOpenPractice && (
              <button
                type="button"
                onClick={onOpenPractice}
                className="group inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                <span>Return to Practice Workspace</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            )}

            {openedFromCodingLab && onOpenCodingLab && (
              <button
                type="button"
                onClick={onOpenCodingLab}
                className="group inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                <span>Return to Coding Lab</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            )}
          </motion.div>

          <div className="mt-6 max-w-[740px] sm:mt-9">
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.04, ease: EASE_OUT }}
              className="font-mono text-[13px] font-medium tracking-[-0.01em] text-[#465685]"
            >
              Stage 02 · Interactive Visualizer
            </motion.p>

            <motion.h1
              id="visualizer-heading"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.07, ease: EASE_OUT }}
              className="mt-3.5 font-display text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#111827]"
            >
              Explore Binary Search
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.1, ease: EASE_OUT }}
              className="mt-4 max-w-[58ch] text-[16px] leading-[1.65] text-[#4B5563] sm:text-[17px]"
            >
              Watch how each comparison narrows the search range.
            </motion.p>

            <motion.dl
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.13, ease: EASE_OUT }}
              className="mt-7 flex flex-col gap-y-2.5 border-t border-[#ECEEF2] pt-5 font-mono text-[13px] leading-[1.6] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4"
            >
              <div className="inline-flex items-baseline gap-2">
                <dt className="text-[#6B7280]">Target:</dt>
                <dd className="font-semibold tabular-nums text-[#465685]">
                  {PRACTICE_TARGET}
                </dd>
              </div>

              <span
                aria-hidden="true"
                className="hidden text-[#D1D5DB] sm:inline"
              >
                ·
              </span>

              <div className="inline-flex flex-wrap items-baseline gap-2">
                <dt className="text-[#6B7280]">Array:</dt>
                <dd className="font-medium tabular-nums text-[#111827]">
                  [{PRACTICE_ARRAY.join(', ')}]
                </dd>
              </div>
            </motion.dl>
          </div>
        </div>
      </section>

      {/* Interactive Array Stage + Controls + Explanation */}
      <section
        aria-label="Binary Search step-by-step visualization"
        className="border-y border-[#ECEEF2] bg-[#F8F9FB] py-10 sm:py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          {/* Primary Visualizer Surface */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.14, ease: EASE_OUT }}
            className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-9"
          >
            {/* Stage Status Bar */}
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#ECEEF2] pb-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-[19px] font-semibold tracking-[-0.02em] text-[#111827] sm:text-[21px]">
                  {currentStep.label}
                </h2>
                <span className="font-mono text-[12.5px] tabular-nums text-[#6B7280]">
                  {stepIndex === 0
                    ? `0 of ${LAST_STEP_INDEX} iterations`
                    : `Iteration ${stepIndex} of ${LAST_STEP_INDEX}`}
                </span>
              </div>

              <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[13px] tabular-nums">
                <div className="inline-flex items-baseline gap-1.5">
                  <dt className="text-[#6B7280]">low:</dt>
                  <dd className="font-semibold text-[#111827]">
                    {currentStep.low}
                  </dd>
                </div>
                <div className="inline-flex items-baseline gap-1.5">
                  <dt className="text-[#6B7280]">mid:</dt>
                  <dd className="font-semibold text-[#465685]">
                    {currentStep.mid !== null ? currentStep.mid : '—'}
                  </dd>
                </div>
                <div className="inline-flex items-baseline gap-1.5">
                  <dt className="text-[#6B7280]">high:</dt>
                  <dd className="font-semibold text-[#111827]">
                    {currentStep.high}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Tutor-synchronized Visual Learning Support Callout */}
            {tutorVisualFocus && (
              <div
                role="region"
                aria-label="Tutor visual focus"
                className="mt-5 rounded-lg border border-[#465685]/35 bg-[#EEF1F7]/65 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Crosshair
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#465685]"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-mono text-[12px] font-semibold text-[#465685]">
                        Tutor Visual Focus ·{' '}
                        {tutorVisualFocus.focusElement === 'range'
                          ? `Range [${tutorVisualFocus.low}..${tutorVisualFocus.high}]`
                          : `Spotlight on ${tutorVisualFocus.focusElement}`}
                      </p>
                      <p className="mt-1 text-[14px] font-medium text-[#111827]">
                        {tutorVisualFocus.title}
                      </p>
                      <p className="mt-1 text-[13.5px] leading-[1.6] text-[#4B5563]">
                        {tutorVisualFocus.explanation}
                      </p>
                    </div>
                  </div>
                  {onClearTutorVisualFocus && (
                    <button
                      type="button"
                      onClick={onClearTutorVisualFocus}
                      aria-label="Clear tutor visual focus"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium text-[#465685] transition-colors hover:bg-[#FFFFFF] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear focus</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Coding Lab Execution Trace Comparison */}
            {codeTraceComparison && (
              <div
                role="region"
                aria-label="Coding Lab execution trace comparison"
                className="mt-5 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[12px] font-semibold text-[#465685]">
                      Coding Lab Trace Comparison ·{' '}
                      {codeTraceComparison.language === 'java'
                        ? 'Java'
                        : 'Python'}
                    </p>
                    {stepIndex === 0 ? (
                      <p className="mt-1 text-[13.5px] leading-[1.6] text-[#4B5563]">
                        Advance to Iteration 1–3 below to compare your executed
                        code values against each canonical Binary Search step.
                      </p>
                    ) : (() => {
                      const learnerStep =
                        codeTraceComparison.steps[stepIndex - 1];
                      if (!learnerStep) {
                        return (
                          <p className="mt-1 text-[13.5px] leading-[1.6] text-[#4B5563]">
                            Your code stopped after{' '}
                            <span className="font-mono font-medium text-[#111827]">
                              {codeTraceComparison.steps.length}
                            </span>{' '}
                            iteration
                            {codeTraceComparison.steps.length === 1 ? '' : 's'}{' '}
                            and did not execute Iteration {stepIndex}.
                          </p>
                        );
                      }
                      const matchesCanonical =
                        learnerStep.low === currentStep.low &&
                        learnerStep.high === currentStep.high &&
                        learnerStep.mid === currentStep.mid;
                      return (
                        <div className="mt-1.5 space-y-1.5 text-[13px]">
                          <p className="font-mono text-[#111827] tabular-nums">
                            Canonical Iter {stepIndex}: low={currentStep.low},
                            high={currentStep.high}, mid={currentStep.mid},
                            arr[mid]=
                            {currentStep.mid !== null
                              ? PRACTICE_ARRAY[currentStep.mid]
                              : '—'}
                          </p>
                          <p className="font-mono text-[#4B5563] tabular-nums">
                            Your Code Iter {learnerStep.iteration}: low=
                            {learnerStep.low ?? '—'}, high=
                            {learnerStep.high ?? '—'}, mid=
                            {learnerStep.mid ?? '—'}
                            {learnerStep.arrayValue !== null
                              ? `, arr[mid]=${learnerStep.arrayValue}`
                              : ''}{' '}
                            ·{' '}
                            <span
                              className={
                                matchesCanonical
                                  ? 'font-semibold text-[#15803D]'
                                  : 'font-semibold text-[#B91C1C]'
                              }
                            >
                              {matchesCanonical
                                ? 'Matches canonical step'
                                : 'Differs from canonical step'}
                            </span>
                          </p>
                          <p className="text-[12.5px] text-[#6B7280]">
                            Recorded update: {learnerStep.note}
                          </p>
                        </div>
                      );
                    })()}
                  </div>

                  {onClearCodeTraceComparison && (
                    <button
                      type="button"
                      onClick={onClearCodeTraceComparison}
                      aria-label="Clear Coding Lab trace comparison"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium text-[#4B5563] transition-colors hover:bg-[#FFFFFF] hover:text-[#111827] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Dismiss</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Mobile scroll helper */}
            <p className="mt-4 font-mono text-[11.5px] text-[#6B7280] sm:hidden">
              Swipe horizontally to inspect all 9 indices (0–8)
            </p>

            {/* Horizontal 9-Element Array Visualization */}
            <div className="mt-4 overflow-x-auto pb-2 sm:mt-8">
              <div className="min-w-[500px] sm:min-w-0">
                {/* Top Status Row (Mid / Found indicator above cells) */}
                <div className="mb-2 grid grid-cols-9 gap-2 sm:gap-3">
                  {PRACTICE_ARRAY.map((_, index) => {
                    const isMid = currentStep.mid === index;
                    const isFoundCell = currentStep.isFound && isMid;

                    return (
                      <div
                        key={`top-${index}`}
                        className="flex h-5 items-end justify-center"
                      >
                        {isFoundCell ? (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-[#465685]">
                            <Check
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Found</span>
                          </span>
                        ) : isMid ? (
                          <span className="font-mono text-[11px] font-semibold text-[#465685]">
                            mid
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {/* Array Value Cells + Zero-Based Indices + Boundary Pointers */}
                <div
                  role="list"
                  aria-label="Sorted array elements"
                  className="grid grid-cols-9 gap-2 sm:gap-3"
                >
                  {PRACTICE_ARRAY.map((value, index) => {
                    const isInActiveRange =
                      index >= currentStep.low && index <= currentStep.high;
                    const isEliminated = !isInActiveRange;
                    const isLow = index === currentStep.low;
                    const isHigh = index === currentStep.high;
                    const isMid = index === currentStep.mid;
                    const isFoundCell = currentStep.isFound && isMid;

                    const boundaryLabels: string[] = [];
                    if (isLow) boundaryLabels.push('low');
                    if (isHigh) boundaryLabels.push('high');

                    let cellStyle =
                      'border border-[#D1D5DB] bg-[#FFFFFF] text-[#111827]';
                    let stateText = 'active search range';

                    const isTutorSpotlight =
                      isTutorFocusActiveOnStep &&
                      ((tutorVisualFocus?.focusElement === 'low' && isLow) ||
                        (tutorVisualFocus?.focusElement === 'high' && isHigh) ||
                        (tutorVisualFocus?.focusElement === 'mid' && isMid));

                    if (isFoundCell) {
                      cellStyle =
                        'border-2 border-[#465685] bg-[#465685] text-[#FFFFFF] ring-4 ring-[#EEF1F7]';
                      stateText = 'found target';
                    } else if (isMid) {
                      cellStyle = isTutorSpotlight
                        ? 'border-2 border-[#465685] bg-[#EEF1F7] text-[#37456E] ring-4 ring-[#465685]/20'
                        : 'border-2 border-[#465685] bg-[#EEF1F7] text-[#37456E]';
                      stateText = 'current middle element';
                    } else if (isEliminated) {
                      cellStyle =
                        'border border-dashed border-[#D1D5DB] bg-[#F8F9FB] text-[#6B7280] line-through decoration-[#9CA3AF]';
                      stateText = 'eliminated';
                    } else if (isLow || isHigh) {
                      cellStyle = isTutorSpotlight
                        ? 'border-2 border-[#465685] bg-[#FFFFFF] text-[#111827] ring-4 ring-[#465685]/20'
                        : 'border border-[#4B5563] bg-[#FFFFFF] text-[#111827]';
                      stateText = `${boundaryLabels.join(' and ')} boundary`;
                    }

                    return (
                      <motion.div
                        key={index}
                        role="listitem"
                        aria-label={`Index ${index}, value ${value}, ${stateText}`}
                        animate={{
                          scale: isFoundCell ? 1.03 : isMid ? 1.015 : 1,
                          opacity: isEliminated ? 0.72 : 1,
                        }}
                        transition={{ duration: 0.2, ease: EASE_OUT }}
                        className="flex flex-col items-center"
                      >
                        <div
                          className={`flex h-13 w-full items-center justify-center rounded-lg font-mono text-[15px] font-medium tabular-nums transition-colors duration-200 sm:h-16 sm:text-[18px] ${cellStyle}`}
                        >
                          {value}
                        </div>

                        <span
                          className={`mt-2 font-mono text-[11.5px] tabular-nums ${
                            isEliminated ? 'text-[#6B7280]' : 'text-[#4B5563]'
                          }`}
                        >
                          {index}
                        </span>

                        <div className="mt-1 flex min-h-[18px] items-center justify-center">
                          {boundaryLabels.length > 0 && (
                            <span
                              className={`font-mono text-[11px] leading-none whitespace-nowrap ${
                                isFoundCell
                                  ? 'font-semibold text-[#465685]'
                                  : 'font-semibold text-[#111827]'
                              }`}
                            >
                              {boundaryLabels.join(' · ')}
                            </span>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>

                {/* Active Search Range Track */}
                <div className="mt-4 pt-2">
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF2]">
                    <motion.div
                      animate={{
                        x: `${activeRangeStartPercent}%`,
                        scaleX: activeRangeWidthPercent / 100,
                      }}
                      transition={{ duration: 0.25, ease: EASE_OUT }}
                      className="h-full w-full origin-left rounded-full bg-[#465685]"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-4 font-mono text-[11.5px] tabular-nums text-[#6B7280]">
                    <span>
                      Active range: indices {currentStep.low}–{currentStep.high}
                    </span>
                    <span>
                      {currentStep.high - currentStep.low + 1}{' '}
                      {currentStep.high - currentStep.low + 1 === 1
                        ? 'element'
                        : 'elements'}{' '}
                      remaining
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet Unboxed Visual Legend (color + shape/pattern cues) */}
            <div
              aria-label="Visual state key"
              className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#ECEEF2] pt-5 text-[12px] text-[#4B5563]"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-[3px] border border-[#D1D5DB] bg-[#FFFFFF]"
                />
                <span>Active range</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-[3px] border border-[#4B5563] bg-[#FFFFFF]"
                />
                <span>low / high boundary</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-[3px] border-2 border-[#465685] bg-[#EEF1F7]"
                />
                <span>Current mid</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-[3px] border border-dashed border-[#9CA3AF] bg-[#F8F9FB]"
                />
                <span>Eliminated (crossed out)</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] bg-[#465685] text-white"
                >
                  <Check className="h-2.5 w-2.5" />
                </span>
                <span>Found target</span>
              </span>
            </div>

            {/* Interactive Controls */}
            <div className="mt-6 flex flex-col gap-4 border-t border-[#ECEEF2] pt-6 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePreviousStep}
                  disabled={isAtStart}
                  aria-label="Previous step"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F8F9FB] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={handleNextStep}
                  disabled={isAtEnd}
                  aria-label="Next step"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#465685] px-4 py-2 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <span>Next Step</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-pressed={isPlaying}
                  aria-label={isPlaying ? 'Pause auto play' : 'Start auto play'}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F8F9FB] whitespace-nowrap cursor-pointer"
                >
                  {isPlaying ? (
                    <>
                      <Pause
                        className="h-3.5 w-3.5 text-[#465685]"
                        aria-hidden="true"
                      />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play
                        className="h-3.5 w-3.5 text-[#465685]"
                        aria-hidden="true"
                      />
                      <span>Auto Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isAtStart && !isPlaying}
                  aria-label="Reset visualizer to initial state"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-[14px] font-medium text-[#4B5563] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Direct Step Jump Indicators */}
              <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
                <div
                  role="group"
                  aria-label="Jump to iteration step"
                  className="flex flex-wrap items-center gap-1.5 font-mono text-[12px] tabular-nums"
                >
                  {BINARY_SEARCH_STEPS.map((step) => {
                    const isCurrent = step.stepIndex === stepIndex;
                    const isCompleted = step.stepIndex < stepIndex;

                    return (
                      <button
                        key={step.stepIndex}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(step.stepIndex);
                        }}
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-label={`Jump to ${step.label}`}
                        className={`min-h-[40px] rounded-md px-3 py-1.5 whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                          isCurrent
                            ? 'border border-[#465685]/35 bg-[#EEF1F7] font-semibold text-[#465685]'
                            : isCompleted
                              ? 'text-[#111827] hover:bg-[#F8F9FB]'
                              : 'text-[#6B7280] hover:bg-[#F8F9FB] hover:text-[#111827]'
                        }`}
                      >
                        {step.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Explanation Panel */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: 0.18, ease: EASE_OUT }}
            aria-live="polite"
            className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8"
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-[12px] font-medium text-[#465685]">
                    Step explanation · {currentStep.label}
                  </p>
                  <span className="hidden font-mono text-[11.5px] text-[#6B7280] sm:inline">
                    Use ← / → arrow keys to step
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.p
                    key={currentStep.stepIndex}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: EASE_OUT }}
                    className="mt-3 text-[16px] leading-[1.68] text-[#111827]"
                  >
                    {currentStep.explanation}
                  </motion.p>
                </AnimatePresence>
              </div>

              <dl className="space-y-3 border-t border-[#ECEEF2] pt-5 font-mono text-[12.5px] tabular-nums lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                <div>
                  <dt className="text-[#6B7280]">Middle calculation:</dt>
                  <dd className="mt-0.5 font-medium text-[#111827]">
                    {currentStep.midFormula}
                  </dd>
                </div>

                <div>
                  <dt className="text-[#6B7280]">Comparison:</dt>
                  <dd className="mt-0.5 font-medium text-[#111827]">
                    {currentStep.comparisonSummary}
                  </dd>
                </div>

                <div>
                  <dt className="text-[#6B7280]">Boundary update:</dt>
                  <dd className="mt-0.5 font-medium text-[#465685]">
                    {currentStep.boundaryUpdate}
                  </dd>
                </div>
              </dl>
            </div>
          </motion.div>

          {/* Completion Summary (shown after Iteration 3 finds target 31) */}
          <AnimatePresence>
            {currentStep.isFound && (
              <motion.section
                key="completion-summary"
                aria-labelledby="completion-summary-heading"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="mt-6 rounded-xl border border-[#465685]/35 bg-[#FFFFFF] p-5 sm:p-9"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-mono text-[12px] font-medium text-[#465685]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Completion summary</span>
                    </p>
                    <h2
                      id="completion-summary-heading"
                      className="mt-2 font-display text-[21px] font-semibold tracking-[-0.02em] text-[#111827] sm:text-[23px]"
                    >
                      Target {PRACTICE_TARGET} located at index{' '}
                      {currentStep.mid} in {currentStep.inspectedCount}{' '}
                      comparisons
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex min-h-[44px] items-center gap-1.5 text-[13.5px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Replay from start</span>
                    </button>

                    {onOpenPractice && (
                      <button
                        type="button"
                        onClick={onOpenPractice}
                        className="group inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#465685] px-4 py-2 text-[13.5px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] whitespace-nowrap cursor-pointer"
                      >
                        <span>Continue to Practice</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </div>

                <dl className="mt-6 grid grid-cols-2 gap-y-5 gap-x-6 border-y border-[#ECEEF2] py-5 sm:grid-cols-4">
                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Target found:
                    </dt>
                    <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[#111827]">
                      {PRACTICE_TARGET}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Final index:
                    </dt>
                    <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[#111827]">
                      {currentStep.mid}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Middle elements inspected:
                    </dt>
                    <dd className="mt-1 font-mono text-[15px] font-semibold tabular-nums text-[#111827]">
                      {currentStep.inspectedCount}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Search result:
                    </dt>
                    <dd className="mt-1 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#465685]">
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Successful</span>
                    </dd>
                  </div>
                </dl>

                <p className="mt-5 max-w-[68ch] text-[15px] leading-[1.68] text-[#4B5563]">
                  Each iteration compares the middle element and eliminates
                  approximately half of the remaining search range. Instead of
                  checking every value sequentially, Binary Search narrowed nine
                  sorted elements down to index 5 in just three steps.
                </p>

                <dl className="mt-6 flex flex-col gap-y-2 border-t border-[#ECEEF2] pt-5 font-mono text-[12.5px] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
                  <div className="inline-flex items-baseline gap-1.5">
                    <dt className="text-[#6B7280]">Time complexity:</dt>
                    <dd className="font-medium text-[#111827]">
                      {CONCEPT_CARD_COMPLEXITY.timeComplexity}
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
                      Iterative auxiliary space:
                    </dt>
                    <dd className="font-medium text-[#111827]">
                      {CONCEPT_CARD_COMPLEXITY.spaceComplexity}
                    </dd>
                  </div>
                </dl>
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Focused Binary Search Complexity Explainer (O(log n) time, O(1) iterative space) */}
      <ComplexityExplainer />
    </div>
  );
}
