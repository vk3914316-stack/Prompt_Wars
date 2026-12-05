import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import {
  COMPLEXITY_CHECK_QUESTIONS,
  HALVING_PRESETS,
} from '../data/practiceModes';

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function ComplexityExplainer() {
  const [presetIndex, setPresetIndex] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<string, number>
  >({});

  const preset = HALVING_PRESETS[presetIndex];
  const currentStage = preset.stages[stageIndex];
  const lastStageIndex = preset.stages.length - 1;
  const remainingPercent = Math.max(
    4,
    (currentStage.remainingElements / preset.size) * 100,
  );

  const handleSelectPreset = (nextIdx: number) => {
    setPresetIndex(nextIdx);
    setStageIndex(0);
  };

  return (
    <section
      id="complexity-explainer"
      aria-labelledby="complexity-explainer-heading"
      className="bg-[#FFFFFF] py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <div className="max-w-[680px]">
          <p className="font-mono text-[13px] font-medium tracking-[-0.01em] text-[#465685]">
            Concept Card · Efficiency &amp; Memory
          </p>
          <h2
            id="complexity-explainer-heading"
            className="mt-3 font-display text-[clamp(1.625rem,3vw,2.25rem)] font-semibold leading-[1.16] tracking-[-0.025em] text-[#111827]"
          >
            Why Binary Search is O(log n) time and O(1) space
          </h2>
          <p className="mt-3.5 text-[15.5px] leading-[1.68] text-[#4B5563]">
            Every comparison with{' '}
            <span className="font-mono text-[14px] text-[#111827]">
              array[mid]
            </span>{' '}
            cuts the active search range in half while updating only three
            integer pointers in place.
          </p>
        </div>

        {/* Two Core Complexity Summaries */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#ECEEF2] pb-3.5">
              <h3 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[#111827]">
                Time Complexity
              </h3>
              <span className="font-mono text-[16px] font-semibold text-[#465685]">
                O(log n)
              </span>
            </div>
            <p className="mt-3.5 text-[14.5px] leading-[1.68] text-[#4B5563]">
              Because the array is sorted, one midpoint check eliminates either
              the entire left half or the entire right half. Repeated halving
              reaches a single element in logarithmic steps—doubling the array
              size adds at most one extra comparison.
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#ECEEF2] pb-3.5">
              <h3 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[#111827]">
                Iterative Auxiliary Space
              </h3>
              <span className="font-mono text-[16px] font-semibold text-[#465685]">
                O(1)
              </span>
            </div>
            <p className="mt-3.5 text-[14.5px] leading-[1.68] text-[#4B5563]">
              Iterative Binary Search never copies subarrays or adds recursive
              call frames. Whether the array has 9 elements or 1,024 elements,
              it only stores three constant index variables:{' '}
              <span className="font-mono text-[13.5px] text-[#111827]">
                low
              </span>
              ,{' '}
              <span className="font-mono text-[13.5px] text-[#111827]">
                high
              </span>
              , and{' '}
              <span className="font-mono text-[13.5px] text-[#111827]">
                mid
              </span>
              .
            </p>
          </div>
        </div>

        {/* Interactive Range-Halving Demonstration */}
        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-5 sm:p-8">
          <div className="flex flex-col gap-4 border-b border-[#ECEEF2] pb-5 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="font-mono text-[12px] font-medium text-[#465685]">
                Interactive halving demonstration
              </p>
              <h3 className="mt-1 font-display text-[18px] font-semibold tracking-[-0.015em] text-[#111827]">
                Watch the search range shrink vs. constant pointer memory
              </h3>
            </div>

            <div
              role="group"
              aria-label="Choose sorted array size"
              className="flex flex-wrap items-center gap-1.5"
            >
              {HALVING_PRESETS.map((item, idx) => {
                const isActive = idx === presetIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPreset(idx)}
                    aria-pressed={isActive}
                    className={`min-h-[38px] rounded-md px-3 py-1.5 font-mono text-[12px] tabular-nums transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? 'border border-[#465685]/40 bg-[#FFFFFF] font-semibold text-[#465685]'
                        : 'border border-transparent text-[#4B5563] hover:bg-[#FFFFFF]/80 hover:text-[#111827]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-5 lg:col-span-8">
              <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-[12.5px] tabular-nums">
                <span className="font-semibold text-[#111827]">
                  {currentStage.step === 0
                    ? 'Initial search range'
                    : `After comparison ${currentStage.step} of ${lastStageIndex}`}
                </span>
                <span className="text-[#465685]">
                  {currentStage.remainingElements}{' '}
                  {currentStage.remainingElements === 1
                    ? 'element'
                    : 'elements'}{' '}
                  active (of {preset.size})
                </span>
              </div>

              <div className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[#ECEEF2]">
                <motion.div
                  animate={{ width: `${remainingPercent}%` }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                  className="h-full rounded-full bg-[#465685]"
                />
              </div>

              <p className="mt-4 text-[14.5px] leading-[1.65] text-[#4B5563]">
                {currentStage.note}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#ECEEF2] pt-4">
                <button
                  type="button"
                  onClick={() => setStageIndex((prev) => Math.max(prev - 1, 0))}
                  disabled={stageIndex === 0}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-1.5 text-[13.5px] font-medium text-[#111827] transition-colors hover:bg-[#F8F9FB] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStageIndex((prev) => Math.min(prev + 1, lastStageIndex))
                  }
                  disabled={stageIndex >= lastStageIndex}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#465685] px-3.5 py-1.5 text-[13.5px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <span>Halve Range</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setStageIndex(0)}
                  disabled={stageIndex === 0}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13.5px] font-medium text-[#4B5563] transition-colors hover:bg-[#F8F9FB] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Constant Iterative Auxiliary Space Callout */}
            <div className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-5 lg:col-span-4">
              <p className="font-mono text-[12px] font-medium text-[#6B7280]">
                Auxiliary memory used
              </p>
              <p className="mt-1.5 font-mono text-[20px] font-semibold tabular-nums text-[#111827]">
                {currentStage.pointersTracked} variables · O(1)
              </p>
              <dl className="mt-4 space-y-2 border-t border-[#ECEEF2] pt-3.5 font-mono text-[12px] tabular-nums">
                <div className="flex items-center justify-between">
                  <dt className="text-[#6B7280]">Pointer 1</dt>
                  <dd className="font-medium text-[#111827]">low</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6B7280]">Pointer 2</dt>
                  <dd className="font-medium text-[#111827]">high</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6B7280]">Pointer 3</dt>
                  <dd className="font-medium text-[#465685]">mid</dd>
                </div>
              </dl>
              <p className="mt-3.5 text-[12.5px] leading-[1.55] text-[#6B7280]">
                Unchanged whether n = 9 or n = 1,024.
              </p>
            </div>
          </div>
        </div>

        {/* Short Understanding Check */}
        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 sm:p-8">
          <p className="font-mono text-[12px] font-medium text-[#465685]">
            Quick understanding check
          </p>
          <h3 className="mt-1.5 font-display text-[18px] font-semibold tracking-[-0.015em] text-[#111827]">
            Verify your intuition on O(log n) time and O(1) space
          </h3>

          <ol className="mt-6 divide-y divide-[#ECEEF2]">
            {COMPLEXITY_CHECK_QUESTIONS.map((item, qIdx) => {
              const selectedIdx = selectedAnswers[item.id];
              const hasAnswered = selectedIdx !== undefined;
              const isCorrect = selectedIdx === item.correctIndex;

              return (
                <li
                  key={item.id}
                  className="py-5 first:pt-0 last:pb-0"
                >
                  <p className="text-[15px] font-medium leading-[1.55] text-[#111827]">
                    <span className="mr-2 font-mono text-[12.5px] text-[#465685]">
                      0{qIdx + 1}
                    </span>
                    {item.question}
                  </p>

                  <div className="mt-3.5 space-y-2">
                    {item.options.map((option, optIdx) => {
                      const isChosen = selectedIdx === optIdx;
                      const isRightOption = optIdx === item.correctIndex;

                      let buttonStyle =
                        'border-[#E5E7EB] bg-[#FFFFFF] text-[#374151] hover:bg-[#F8F9FB]';
                      if (hasAnswered && isChosen && isRightOption) {
                        buttonStyle =
                          'border-[#465685] bg-[#EEF1F7] text-[#111827] font-medium';
                      } else if (hasAnswered && isChosen && !isRightOption) {
                        buttonStyle =
                          'border-[#DC2626]/45 bg-[#FEF2F2] text-[#991B1B]';
                      } else if (hasAnswered && isRightOption) {
                        buttonStyle =
                          'border-[#465685]/40 bg-[#F8F9FB] text-[#111827]';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setSelectedAnswers((prev) => ({
                              ...prev,
                              [item.id]: optIdx,
                            }))
                          }
                          aria-pressed={isChosen}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-[14px] leading-[1.5] transition-colors duration-150 cursor-pointer ${buttonStyle}`}
                        >
                          <span>{option}</span>
                          {hasAnswered && isChosen && (
                            <span className="shrink-0">
                              {isRightOption ? (
                                <Check
                                  className="h-4 w-4 text-[#465685]"
                                  aria-label="Correct"
                                />
                              ) : (
                                <X
                                  className="h-4 w-4 text-[#B91C1C]"
                                  aria-label="Incorrect"
                                />
                              )}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {hasAnswered && (
                    <p
                      role="status"
                      className={`mt-3 text-[13.5px] leading-[1.6] ${
                        isCorrect ? 'text-[#37456E]' : 'text-[#4B5563]'
                      }`}
                    >
                      <span className="font-mono text-[12px] font-semibold">
                        {isCorrect ? 'Correct · ' : 'Not quite · '}
                      </span>
                      {item.explanation}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
