import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Eye,
  Lightbulb,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  CodeReviewFeedback,
  CodeTraceVisualizerComparison,
  CodingExecutionResponse,
  CodingLabMode,
  CodingLabSessionProgress,
  CodingLanguage,
} from '../types/codingLab';
import {
  CODING_LAB_MODES,
  CODING_LAB_MODE_ORDER,
} from '../data/codingLabContent';
import { CodeEditor } from './CodeEditor';

interface CodingLabProps {
  language: CodingLanguage;
  mode: CodingLabMode;
  code: string;
  execution: CodingExecutionResponse | null;
  review: CodeReviewFeedback | null;
  progress: CodingLabSessionProgress;
  isExecuting: boolean;
  isReviewing: boolean;
  errorMessage: string | null;
  onSelectLanguage: (language: CodingLanguage) => void;
  onSelectMode: (mode: CodingLabMode) => void;
  onCodeChange: (nextCode: string) => void;
  onRunCode: () => void;
  onSubmitSolution: () => void;
  onRequestReview: (revealSolution?: boolean) => void;
  onResetCode: () => void;
  onDismissError: () => void;
  onBackToDashboard: () => void;
  onOpenVisualizerCompare: (
    comparison: CodeTraceVisualizerComparison | null,
  ) => void;
}

const MODE_SHORT_LABEL: Record<CodingLabMode, string> = {
  guided: 'Guided',
  independent: 'Independent',
  debug: 'Debug',
};

export function CodingLab({
  language,
  mode,
  code,
  execution,
  review,
  progress,
  isExecuting,
  isReviewing,
  errorMessage,
  onSelectLanguage,
  onSelectMode,
  onCodeChange,
  onRunCode,
  onSubmitSolution,
  onRequestReview,
  onResetCode,
  onDismissError,
  onBackToDashboard,
  onOpenVisualizerCompare,
}: CodingLabProps) {
  const [revealedHintsByMode, setRevealedHintsByMode] = useState<
    Record<CodingLabMode, number>
  >({
    guided: 1,
    independent: 1,
    debug: 0,
  });
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const lastActionTimestampRef = useRef<number>(0);

  const modeInfo = CODING_LAB_MODES[mode];
  const revealedHintCount = revealedHintsByMode[mode];
  const totalHintsForMode = modeInfo.guidanceSteps.length;
  const isBusy = isExecuting || isReviewing;

  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const fileLabel = language === 'java' ? 'Main.java' : 'binary_search.py';

  // Immediate synchronous guard against rapid double-clicks before React state updates
  const runWithClickGuard = (fn: () => void) => {
    const now = Date.now();
    if (isBusy || now - lastActionTimestampRef.current < 250) {
      return;
    }
    lastActionTimestampRef.current = now;
    fn();
  };

  const handleRevealNextHint = () => {
    setRevealedHintsByMode((prev) => ({
      ...prev,
      [mode]: Math.min(prev[mode] + 1, totalHintsForMode),
    }));
  };

  const handleCompareInVisualizer = () => {
    if (execution && execution.traceForOfficialProblem.length > 0) {
      onOpenVisualizerCompare({
        language,
        allPassed: execution.allPassed,
        steps: execution.traceForOfficialProblem,
      });
      return;
    }
    onOpenVisualizerCompare(null);
  };

  const progressStatusLabel = progress.completed
    ? 'Completed'
    : progress.attempts > 0
      ? 'In Progress'
      : 'Not Started';

  return (
    <div id="top" className="min-h-[calc(100vh-4rem)] bg-[#F8F9FB]">
      {/* Slim Workspace Utility Bar */}
      <div className="border-b border-[#E5E7EB] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="group inline-flex min-h-[38px] items-center gap-2 whitespace-nowrap text-[13.5px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] cursor-pointer"
          >
            <ArrowLeft
              className="h-4 w-4 text-[#6B7280] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-[#111827]"
              aria-hidden="true"
            />
            <span>Back to Learning Dashboard</span>
          </button>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#4B5563]">
              <ShieldCheck
                className="h-3.5 w-3.5 text-[#465685]"
                aria-hidden="true"
              />
              Safe Educational Evaluator
            </span>
            <span aria-hidden="true" className="text-[#D1D5DB]">
              ·
            </span>
            <span>Isolated AST interpreter · No shell or eval</span>
          </div>
        </div>
      </div>

      {/* Balanced 3-Column Developer Workspace (Stacks vertically on mobile) */}
      <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start justify-between gap-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13.5px] text-[#991B1B]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-[#991B1B]">{errorMessage}</p>
                <p className="mt-0.5 text-[12.5px] text-[#B91C1C]">
                  Your code in the editor has been preserved.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="shrink-0 whitespace-nowrap text-[12.5px] font-medium text-[#991B1B] underline underline-offset-2 hover:text-[#7F1D1D] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[270px_minmax(0,1fr)] xl:grid-cols-[290px_minmax(0,1fr)_395px] xl:items-start">
          {/* LEFT PANE: Title, Objective, Language, Modes & Task Instructions */}
          <aside
            aria-labelledby="coding-lab-heading"
            className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
          >
            <p className="font-mono text-[11.5px] font-medium text-[#465685]">
              Binary Search · Practice Lab
            </p>
            <h1
              id="coding-lab-heading"
              className="mt-1.5 font-display text-[21px] font-semibold leading-[1.2] tracking-[-0.025em] text-[#111827] text-balance"
            >
              Binary Search Coding Lab
            </h1>

            <div className="mt-3.5">
              <h2 className="text-[12px] font-semibold text-[#6B7280]">
                Learning objective
              </h2>
              <p className="mt-1 text-[13.5px] leading-[1.6] text-[#4B5563]">
                Implement iterative Binary Search on a sorted zero-based array
                to locate a target in{' '}
                <span className="font-mono text-[12.5px] text-[#111827]">
                  O(log n)
                </span>{' '}
                time, or return{' '}
                <span className="font-mono text-[12.5px] text-[#111827]">
                  -1
                </span>{' '}
                when absent.
              </p>
            </div>

            {/* Language Selector */}
            <div className="mt-5 border-t border-[#ECEEF2] pt-4">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="coding-lab-language"
                  className="text-[12px] font-semibold text-[#6B7280]"
                >
                  Language
                </label>
                <span className="font-mono text-[11.5px] text-[#6B7280]">
                  {fileLabel}
                </span>
              </div>
              <div
                role="group"
                aria-label="Programming language"
                className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-1"
              >
                {(['java', 'python'] as const).map((langOption) => {
                  const isSelected = language === langOption;
                  return (
                    <button
                      key={langOption}
                      type="button"
                      id={
                        langOption === language
                          ? 'coding-lab-language'
                          : undefined
                      }
                      aria-pressed={isSelected}
                      disabled={isBusy}
                      onClick={() => onSelectLanguage(langOption)}
                      className={`min-h-[36px] rounded-md px-3 py-1.5 font-mono text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        isSelected
                          ? 'bg-[#FFFFFF] text-[#111827] shadow-[0_1px_2px_rgba(17,24,39,0.06)]'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {langOption === 'java' ? 'Java' : 'Python'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Learning Modes */}
            <div className="mt-5 border-t border-[#ECEEF2] pt-4">
              <h2 className="text-[12px] font-semibold text-[#6B7280]">
                Learning mode
              </h2>
              <div
                role="tablist"
                aria-label="Coding Lab learning modes"
                className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-[#F3F4F6] p-1"
              >
                {CODING_LAB_MODE_ORDER.map((modeId) => {
                  const isSelected = mode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      disabled={isBusy}
                      onClick={() => onSelectMode(modeId)}
                      className={`min-h-[36px] rounded-md px-2 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                        isSelected
                          ? 'bg-[#465685] text-[#FFFFFF]'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {MODE_SHORT_LABEL[modeId]}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 text-[13px] leading-[1.55] text-[#4B5563]">
                {modeInfo.summary}
              </p>
            </div>

            {/* Task Instructions & Official Reference */}
            <div className="mt-5 border-t border-[#ECEEF2] pt-4">
              <h2 className="text-[12px] font-semibold text-[#6B7280]">
                Task instructions
              </h2>

              <dl className="mt-2.5 space-y-1.5 rounded-lg bg-[#F8F9FB] px-3 py-2.5 font-mono text-[12px] leading-[1.55] text-[#111827]">
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="text-[#6B7280]">Array:</dt>
                  <dd className="tabular-nums">
                    [3, 8, 12, 17, 23, 31, 38, 42, 56]
                  </dd>
                </div>
                <div className="flex items-baseline gap-x-4 tabular-nums">
                  <div className="flex gap-x-1.5">
                    <dt className="text-[#6B7280]">Target:</dt>
                    <dd className="font-semibold text-[#111827]">31</dd>
                  </div>
                  <div className="flex gap-x-1.5">
                    <dt className="text-[#6B7280]">Expected:</dt>
                    <dd className="font-semibold text-[#465685]">5</dd>
                  </div>
                </div>
              </dl>

              {revealedHintCount > 0 && (
                <ol className="mt-3 space-y-2 text-[12.5px] leading-[1.55] text-[#4B5563]">
                  {modeInfo.guidanceSteps
                    .slice(0, revealedHintCount)
                    .map((step, idx) => (
                      <li key={idx} className="flex items-baseline gap-2">
                        <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[#465685]">
                          0{idx + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                </ol>
              )}

              {revealedHintCount < totalHintsForMode && (
                <button
                  type="button"
                  onClick={handleRevealNextHint}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-[12.5px] font-medium text-[#465685] transition-colors hover:text-[#37456E] cursor-pointer"
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {mode === 'debug'
                      ? `Show debug hint (${revealedHintCount + 1}/${totalHintsForMode})`
                      : `Show next hint (${revealedHintCount + 1}/${totalHintsForMode})`}
                  </span>
                </button>
              )}
            </div>

            {/* Visualizer Comparison Entry */}
            <div className="mt-5 border-t border-[#ECEEF2] pt-4">
              <button
                type="button"
                onClick={handleCompareInVisualizer}
                className="group inline-flex min-h-[38px] w-full items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-2 text-[12.5px] font-medium text-[#111827] transition-colors hover:border-[#465685] hover:text-[#465685] cursor-pointer"
              >
                <span className="truncate">
                  {execution && execution.traceForOfficialProblem.length > 0
                    ? `Compare ${execution.traceForOfficialProblem.length} step${execution.traceForOfficialProblem.length === 1 ? '' : 's'} in Visualizer`
                    : 'Open Binary Search Visualizer'}
                </span>
                <ArrowRight
                  className="ml-2 h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </aside>

          {/* CENTER PANE: Dominant Focal Anchor — Code Editor & Execution Controls */}
          <section
            aria-label="Code editor workspace"
            className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] shadow-[0_2px_6px_rgba(17,24,39,0.04)]"
          >
            {/* Editor Top Chrome */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEF2] bg-[#F8F9FB] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Code2
                  className="h-4 w-4 shrink-0 text-[#465685]"
                  aria-hidden="true"
                />
                <span className="truncate font-mono text-[13px] font-semibold text-[#111827]">
                  {fileLabel}
                </span>
                <span aria-hidden="true" className="text-[#D1D5DB]">
                  ·
                </span>
                <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-[#6B7280]">
                  {lineCount} lines
                </span>
                <span
                  aria-hidden="true"
                  className="hidden text-[#D1D5DB] sm:inline"
                >
                  ·
                </span>
                <span className="hidden whitespace-nowrap font-mono text-[12px] tabular-nums text-[#6B7280] sm:inline">
                  Ln {cursorPos.line}, Col {cursorPos.col}
                </span>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={onResetCode}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[12.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#ECEEF2] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Code</span>
              </button>
            </div>

            {/* Primary Syntax-Highlighted Editor */}
            <CodeEditor
              code={code}
              language={language}
              onChange={onCodeChange}
              errorLine={execution?.compileErrorLine ?? null}
              disabled={isBusy}
              onRunShortcut={() => runWithClickGuard(onRunCode)}
              onCursorChange={setCursorPos}
            />

            {/* Editor Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEEF2] bg-[#F8F9FB] px-4 py-3">
              <div
                aria-live="polite"
                className="flex items-center gap-2 text-[12px] text-[#6B7280]"
              >
                {isBusy ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin text-[#465685]"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-[#465685]">
                      {isExecuting
                        ? 'Running 4 visible test cases...'
                        : 'Running all 6 tests and AI review...'}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-[11.5px] text-[#6B7280]">
                    Ctrl/Cmd + Enter to run · Tab to indent
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runWithClickGuard(onRunCode)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2 text-[13.5px] font-medium text-[#111827] transition-colors duration-150 hover:border-[#465685] hover:text-[#465685] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                >
                  {isExecuting ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{isExecuting ? 'Running...' : 'Run Code'}</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runWithClickGuard(onSubmitSolution)}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#465685] px-4 py-2 text-[13.5px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                >
                  {isReviewing ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {isReviewing ? 'Submitting...' : 'Submit Solution'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT PANE: Test Results Table, AI Code Review & Learning Progress */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-2 xl:col-span-1">
            {/* 1. Test Results Table Panel */}
            <section
              aria-labelledby="test-results-heading"
              className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2
                  id="test-results-heading"
                  className="font-display text-[15.5px] font-semibold text-[#111827]"
                >
                  Test Results
                </h2>
                {execution && !isExecuting && (
                  <span
                    className={`font-mono text-[12px] font-semibold tabular-nums ${
                      execution.allPassed ? 'text-[#15803D]' : 'text-[#4B5563]'
                    }`}
                  >
                    {execution.passedCount}/{execution.totalCount} passed
                  </span>
                )}
              </div>

              {isExecuting ? (
                <div className="mt-4 space-y-2.5" aria-live="polite">
                  <div className="h-8 w-full animate-pulse rounded bg-[#F3F4F6]" />
                  <div className="h-8 w-full animate-pulse rounded bg-[#F3F4F6]" />
                  <div className="h-8 w-full animate-pulse rounded bg-[#F3F4F6]" />
                  <div className="h-8 w-full animate-pulse rounded bg-[#F3F4F6]" />
                </div>
              ) : !execution ? (
                <div className="mt-3 rounded-lg bg-[#F8F9FB] px-3.5 py-4 text-[13px] leading-[1.6] text-[#4B5563]">
                  <p className="font-medium text-[#111827]">
                    No test results yet
                  </p>
                  <p className="mt-1">
                    Click{' '}
                    <span className="font-medium text-[#111827]">Run Code</span>{' '}
                    to evaluate 4 visible cases, or{' '}
                    <span className="font-medium text-[#111827]">
                      Submit Solution
                    </span>{' '}
                    to verify all 6 cases (including 2 hidden edge cases) with
                    AI review.
                  </p>
                </div>
              ) : (
                <div className="mt-3.5 space-y-3">
                  {execution.compileError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] leading-[1.55] text-[#991B1B]"
                    >
                      <p className="font-semibold">
                        Evaluator Error
                        {execution.compileErrorLine
                          ? ` · Line ${execution.compileErrorLine}`
                          : ''}
                      </p>
                      <p className="mt-1 font-mono text-[12px]">
                        {execution.compileError}
                      </p>
                    </div>
                  )}

                  {execution.infiniteLoopDetected && (
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] leading-[1.55] text-[#92400E]">
                      <p className="font-semibold">
                        Infinite-loop protection triggered
                      </p>
                      <p className="mt-0.5">
                        A loop exceeded the safety iteration cap. Ensure{' '}
                        <span className="font-mono">low</span> or{' '}
                        <span className="font-mono">high</span> moves strictly
                        past <span className="font-mono">mid</span> each step.
                      </p>
                    </div>
                  )}

                  {execution.timedOut && !execution.infiniteLoopDetected && (
                    <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-[12.5px] leading-[1.55] text-[#92400E]">
                      Execution timed out under evaluator safety limits.
                    </div>
                  )}

                  {execution.visibleResults.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#E5E7EB] font-mono text-[11px] font-semibold text-[#6B7280]">
                            <th scope="col" className="py-2 pr-2 font-medium">
                              Test Case
                            </th>
                            <th
                              scope="col"
                              className="px-2 py-2 text-right font-medium"
                            >
                              Expected
                            </th>
                            <th
                              scope="col"
                              className="px-2 py-2 text-right font-medium"
                            >
                              Actual
                            </th>
                            <th
                              scope="col"
                              className="py-2 pl-2 text-right font-medium"
                            >
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECEEF2] text-[12.5px]">
                          {execution.visibleResults.map((result) => (
                            <tr key={result.id} className="align-top">
                              <td className="py-2.5 pr-2">
                                <p className="font-medium text-[#111827]">
                                  {result.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-[#6B7280] tabular-nums">
                                  target={result.target}
                                  {result.isHidden ? ' · hidden' : ''}
                                </p>
                                {result.runtimeError && (
                                  <p className="mt-1 font-mono text-[11px] leading-[1.45] text-[#B91C1C]">
                                    {result.runtimeError}
                                  </p>
                                )}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#4B5563]">
                                {result.expected}
                              </td>
                              <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                                {result.actual === null ? 'Err' : result.actual}
                              </td>
                              <td className="py-2.5 pl-2 text-right">
                                {result.passed ? (
                                  <span className="inline-flex items-center justify-end gap-1 font-mono text-[11.5px] font-semibold text-[#15803D]">
                                    <Check
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>PASS</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center justify-end gap-1 font-mono text-[11.5px] font-semibold text-[#B91C1C]">
                                    <X
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>FAIL</span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {!execution.hiddenSummary.revealed && (
                    <div className="flex items-center gap-2 border-t border-[#ECEEF2] pt-2.5 text-[12px] text-[#6B7280]">
                      <Lock
                        className="h-3.5 w-3.5 shrink-0 text-[#6B7280]"
                        aria-hidden="true"
                      />
                      <span>
                        {execution.hiddenSummary.totalHidden} hidden edge-case
                        tests run on Submit Solution.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2. AI Code Review Panel */}
            <section
              aria-labelledby="ai-review-heading"
              className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="ai-review-heading"
                  className="font-display text-[15.5px] font-semibold text-[#111827]"
                >
                  AI Code Review
                </h2>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => runWithClickGuard(() => onRequestReview(false))}
                  className="inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-md border border-[#E5E7EB] bg-[#F8F9FB] px-2.5 py-1 text-[12px] font-medium text-[#465685] transition-colors hover:border-[#465685] hover:bg-[#FFFFFF] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
                >
                  {isReviewing ? 'Reviewing...' : 'Review Code'}
                </button>
              </div>

              {isReviewing ? (
                <div className="mt-3.5 space-y-2.5" aria-live="polite">
                  <p className="text-[13px] text-[#4B5563]">
                    Analyzing your Binary Search logic against all 6 test
                    cases...
                  </p>
                  <div className="h-3 w-4/5 animate-pulse rounded bg-[#ECEEF2]" />
                  <div className="h-3 w-full animate-pulse rounded bg-[#ECEEF2]" />
                  <div className="h-3 w-2/3 animate-pulse rounded bg-[#ECEEF2]" />
                </div>
              ) : !review ? (
                <p className="mt-3 text-[13px] leading-[1.6] text-[#6B7280]">
                  Click{' '}
                  <span className="font-medium text-[#111827]">
                    Submit Solution
                  </span>{' '}
                  or{' '}
                  <span className="font-medium text-[#111827]">
                    Review Code
                  </span>{' '}
                  for beginner-friendly feedback grounded in verified test
                  results.
                </p>
              ) : (
                <div className="mt-3.5 space-y-4 text-[13px] leading-[1.6]">
                  <div className="flex items-center justify-between border-b border-[#ECEEF2] pb-2.5 font-mono text-[11.5px] text-[#6B7280] tabular-nums">
                    <span>
                      Verified: {review.verifiedTestSummary.passedCount}/
                      {review.verifiedTestSummary.totalCount} passed
                    </span>
                    <span
                      className={
                        review.verifiedTestSummary.allPassed
                          ? 'font-semibold text-[#15803D]'
                          : 'font-semibold text-[#465685]'
                      }
                    >
                      {review.verifiedTestSummary.allPassed
                        ? 'All checks passed'
                        : 'Guidance ready'}
                    </span>
                  </div>

                  {/* 1. What you did correctly */}
                  <div>
                    <h3 className="text-[12px] font-semibold text-[#15803D]">
                      What you did correctly
                    </h3>
                    <ul className="mt-1.5 space-y-1 text-[#111827]">
                      {review.whatIsCorrect.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#15803D]"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 2. What needs improvement */}
                  {review.whatNeedsImprovement.length > 0 && (
                    <div>
                      <h3 className="text-[12px] font-semibold text-[#B91C1C]">
                        What needs improvement
                      </h3>
                      <ul className="mt-1.5 space-y-1 text-[#111827]">
                        {review.whatNeedsImprovement.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span
                              aria-hidden="true"
                              className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#B91C1C]"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 3. Why the logic is incorrect (or why it works when all passed) */}
                  <div className="rounded-lg bg-[#F8F9FB] px-3.5 py-3">
                    <h3 className="text-[12px] font-semibold text-[#111827]">
                      {review.verifiedTestSummary.allPassed
                        ? 'Why your logic works'
                        : 'Why the logic is incorrect'}
                    </h3>
                    {review.specificLineOrLogic && (
                      <p className="mt-1 font-mono text-[12px] text-[#465685]">
                        {review.specificLineOrLogic}
                      </p>
                    )}
                    <p className="mt-1 text-[#4B5563]">
                      {review.conceptualExplanation}
                    </p>
                  </div>

                  {/* 4. Suggested next step */}
                  <div className="rounded-lg border border-[#465685]/20 bg-[#465685]/[0.04] px-3.5 py-3">
                    <h3 className="text-[12px] font-semibold text-[#465685]">
                      Suggested next step
                    </h3>
                    <p className="mt-1 font-medium text-[#111827]">
                      {review.nextStep}
                    </p>
                  </div>

                  {/* 5. Deterministic Complexity Analysis */}
                  {review.complexityAnalysis && (
                    <div className="border-t border-[#ECEEF2] pt-3">
                      <h3 className="text-[12px] font-semibold text-[#111827]">
                        Complexity Analysis
                      </h3>
                      <dl className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11.5px] tabular-nums">
                        <div className="rounded-md bg-[#F8F9FB] px-2.5 py-2">
                          <dt className="text-[#6B7280]">Time</dt>
                          <dd className="mt-0.5 font-medium text-[#111827]">
                            {review.complexityAnalysis.estimatedTime}
                          </dd>
                        </div>
                        <div className="rounded-md bg-[#F8F9FB] px-2.5 py-2">
                          <dt className="text-[#6B7280]">Space</dt>
                          <dd className="mt-0.5 font-medium text-[#111827]">
                            {review.complexityAnalysis.estimatedSpace}
                          </dd>
                        </div>
                        <div className="rounded-md bg-[#F8F9FB] px-2.5 py-2">
                          <dt className="text-[#6B7280]">Peak Steps</dt>
                          <dd className="mt-0.5 font-medium text-[#111827]">
                            {review.complexityAnalysis.maxIterationsObserved}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-2 text-[12.5px] text-[#4B5563]">
                        {review.complexityAnalysis.summary}
                      </p>
                    </div>
                  )}

                  {/* Worked solution only if explicitly requested */}
                  {review.solutionIncluded && review.solutionCode ? (
                    <div className="border-t border-[#ECEEF2] pt-3">
                      <p className="text-[12px] font-semibold text-[#465685]">
                        Worked solution ({language === 'java' ? 'Java' : 'Python'})
                      </p>
                      <pre className="mt-2 overflow-x-auto rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] p-3 font-mono text-[12px] leading-[1.6] text-[#111827]">
                        {review.solutionCode}
                      </pre>
                    </div>
                  ) : !review.verifiedTestSummary.allPassed ? (
                    <div className="border-t border-[#ECEEF2] pt-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runWithClickGuard(() => onRequestReview(true))
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 text-[12px] font-medium text-[#6B7280] underline decoration-[#D1D5DB] underline-offset-4 transition-colors hover:text-[#111827] hover:decoration-[#465685] disabled:opacity-50 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reveal worked solution</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            {/* 3. Learning Progress */}
            <section
              aria-labelledby="learning-progress-heading"
              className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(17,24,39,0.03)]"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2
                  id="learning-progress-heading"
                  className="font-display text-[15.5px] font-semibold text-[#111827]"
                >
                  Learning Progress
                </h2>
                <span
                  className={`font-mono text-[12px] font-semibold ${
                    progress.completed
                      ? 'text-[#15803D]'
                      : progress.attempts > 0
                        ? 'text-[#465685]'
                        : 'text-[#6B7280]'
                  }`}
                >
                  {progressStatusLabel}
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-3 gap-3 border-t border-[#ECEEF2] pt-3.5">
                <div>
                  <dt className="text-[11.5px] text-[#6B7280]">Language</dt>
                  <dd className="mt-0.5 font-mono text-[13px] font-semibold text-[#111827]">
                    {progress.language === 'java' ? 'Java' : 'Python'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[#6B7280]">Attempts</dt>
                  <dd className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[#111827]">
                    {progress.attempts}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-[#6B7280]">Last run</dt>
                  <dd className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[#111827]">
                    {progress.totalTestCases > 0
                      ? `${progress.passedTestCases}/${progress.totalTestCases}`
                      : '—'}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
