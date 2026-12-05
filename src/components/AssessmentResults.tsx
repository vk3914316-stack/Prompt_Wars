import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { PRACTICE_MODES } from '../data/practiceModes';
import type { RunAssessment } from '../types/practice';

interface AssessmentResultsProps {
  assessment: RunAssessment;
  onStartNewRun: () => void;
  onOpenVisualizer: () => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AssessmentResults({
  assessment,
  onStartNewRun,
  onOpenVisualizer,
}: AssessmentResultsProps) {
  const {
    runNumber,
    mode = 'full_trace',
    level,
    explanation,
    understood,
    needsImprovement,
    detectedMisconceptions = [],
    correctedMisconceptions = [],
    recommendation,
    evidenceSummary,
  } = assessment;

  const { turnsUsed, hintsUsed, clarificationUsed, showSolutionUsed } =
    evidenceSummary;

  const modeConfig = PRACTICE_MODES[mode];
  const totalCheckpoints = understood.length + needsImprovement.length;
  const prioritizeVisualizer = recommendation.action === 'visualizer';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_OUT }}
      aria-labelledby="assessment-results-heading"
      className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8"
    >
      {/* Header & Understanding Level */}
      <div className="border-b border-[#ECEEF2] pb-6">
        <p className="font-mono text-[12px] font-medium tabular-nums text-[#465685]">
          Run {runNumber} · {modeConfig.shortLabel} · Session Learning Insights
        </p>

        <h2
          id="assessment-results-heading"
          className="mt-2 font-display text-[23px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[26px]"
        >
          {level}
        </h2>

        <p className="mt-3 text-[15px] leading-[1.68] text-[#4B5563]">
          {explanation}
        </p>

        {/* Scannable Session Evidence Grid */}
        <dl
          aria-label="Session evidence summary"
          className="mt-5 grid grid-cols-2 gap-4 border-t border-[#ECEEF2] pt-4 font-mono text-[12px] tabular-nums sm:grid-cols-4"
        >
          <div>
            <dt className="text-[#6B7280]">Turns used</dt>
            <dd className="mt-0.5 font-semibold text-[#111827]">
              {turnsUsed} of 3
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">Hints used</dt>
            <dd className="mt-0.5 font-semibold text-[#111827]">
              {hintsUsed} of 2
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">Clarification</dt>
            <dd className="mt-0.5 font-semibold text-[#111827]">
              {clarificationUsed ? 'Used' : 'Not used'}
            </dd>
          </div>

          <div>
            <dt className="text-[#6B7280]">Worked solution</dt>
            <dd className="mt-0.5 font-semibold text-[#111827]">
              {showSolutionUsed ? 'Revealed' : 'Not used'}
            </dd>
          </div>
        </dl>
      </div>

      {/* Concepts Understood */}
      <div className="mt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-[#111827]">
            Correctly understood concepts
          </h3>
          <span className="font-mono text-[12px] tabular-nums text-[#465685]">
            {understood.length} of {totalCheckpoints}
          </span>
        </div>

        {understood.length > 0 ? (
          <ul className="mt-3.5 space-y-3">
            {understood.map((item) => (
              <li key={item.id} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-[#EEF1F7] text-[#465685]"
                >
                  <Check className="h-3 w-3" />
                </span>
                <div>
                  <p className="text-[14.5px] font-medium leading-[1.55] text-[#111827]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[13.5px] leading-[1.55] text-[#4B5563]">
                    {item.evidence}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2.5 text-[14px] leading-[1.6] text-[#6B7280]">
            No Binary Search checkpoints were demonstrated independently before
            the worked solution was revealed.
          </p>
        )}
      </div>

      {/* Detected & Corrected Misconceptions (grounded strictly in actual learner responses) */}
      {detectedMisconceptions.length > 0 && (
        <div className="mt-6 border-t border-[#ECEEF2] pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-[#111827]">
              Misconceptions observed during this session
            </h3>
            <span className="font-mono text-[12px] tabular-nums text-[#4B5563]">
              {correctedMisconceptions.length} of{' '}
              {detectedMisconceptions.length} corrected
            </span>
          </div>

          <ul className="mt-3.5 space-y-3">
            {detectedMisconceptions.map((item) => {
              const isCorrected = item.correctedOnTurn !== undefined;
              return (
                <li
                  key={item.id}
                  className="rounded-lg border border-[#ECEEF2] bg-[#F8F9FB]/75 p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      {isCorrected ? (
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#465685]"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#6B7280]"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <p className="text-[14px] font-medium leading-[1.5] text-[#111827]">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-[1.55] text-[#4B5563]">
                          {item.detail}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`font-mono text-[11.5px] tabular-nums ${
                        isCorrected
                          ? 'font-semibold text-[#465685]'
                          : 'text-[#6B7280]'
                      }`}
                    >
                      {isCorrected
                        ? `Detected Turn ${item.detectedOnTurn} · Corrected Turn ${item.correctedOnTurn}`
                        : `Detected Turn ${item.detectedOnTurn} · Needs review`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Concepts That Need More Practice */}
      <div className="mt-6 border-t border-[#ECEEF2] pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-[15.5px] font-semibold tracking-[-0.01em] text-[#111827]">
            Concepts that need more practice
          </h3>
          <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
            {needsImprovement.length} of {totalCheckpoints}
          </span>
        </div>

        {needsImprovement.length > 0 ? (
          <ul className="mt-3.5 space-y-3">
            {needsImprovement.map((item) => (
              <li key={item.id} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-[#D1D5DB] bg-[#F8F9FB] text-[#6B7280]"
                >
                  <Minus className="h-3 w-3" />
                </span>
                <div>
                  <p className="text-[14.5px] font-medium leading-[1.55] text-[#111827]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[13.5px] leading-[1.55] text-[#4B5563]">
                    {item.evidence}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2.5 text-[14px] leading-[1.6] text-[#4B5563]">
            All six Binary Search checkpoints were demonstrated independently in
            this run.
          </p>
        )}
      </div>

      {/* Recommended Next Activity (Single Focused Recommendation) */}
      <div className="mt-6 rounded-lg border border-[#465685]/25 bg-[#F8F9FB] p-5 sm:p-6">
        <p className="font-mono text-[12px] font-semibold text-[#465685]">
          Recommended next activity
        </p>

        <h3 className="mt-1.5 font-display text-[17px] font-semibold tracking-[-0.015em] text-[#111827]">
          {recommendation.title}
        </h3>

        <p className="mt-2 text-[14.5px] leading-[1.65] text-[#4B5563]">
          {recommendation.description}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#ECEEF2] pt-5">
          {prioritizeVisualizer ? (
            <>
              <button
                type="button"
                onClick={onOpenVisualizer}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#465685] px-5 py-2.5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] whitespace-nowrap cursor-pointer"
              >
                <span>Open Binary Search Visualizer</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onStartNewRun}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F8F9FB] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw
                  className="h-3.5 w-3.5 text-[#6B7280]"
                  aria-hidden="true"
                />
                <span>Start New Run</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onStartNewRun}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#465685] px-5 py-2.5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start New Run</span>
              </button>
              <button
                type="button"
                onClick={onOpenVisualizer}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2.5 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:bg-[#F8F9FB] whitespace-nowrap cursor-pointer"
              >
                <span>Open Binary Search Visualizer</span>
                <ArrowRight
                  className="h-4 w-4 text-[#6B7280]"
                  aria-hidden="true"
                />
              </button>
            </>
          )}
        </div>
      </div>
    </motion.section>
  );
}
