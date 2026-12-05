import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { LearningModule } from '../data/learningContent';

interface LearningSpaceProps {
  modules: LearningModule[];
  searchQuery: string;
  onClearSearch: () => void;
  onSelectModule: (moduleId: string) => void;
  highlightModule: boolean;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LearningSpace({
  modules,
  searchQuery,
  onClearSearch,
  onSelectModule,
  highlightModule,
}: LearningSpaceProps) {
  const trimmedQuery = searchQuery.trim();

  return (
    <section
      id="learning-space"
      aria-labelledby="learning-space-heading"
      className="scroll-mt-16 border-y border-[#ECEEF2] bg-[#F8F9FB] py-20 sm:py-24 lg:py-28"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: EASE_OUT }}
          className="flex flex-wrap items-baseline justify-between gap-4"
        >
          <h2
            id="learning-space-heading"
            className="font-display text-[24px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[28px]"
          >
            Your learning space
          </h2>

          {trimmedQuery && (
            <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#6B7280]">
              <span>
                Showing results for{' '}
                <span className="font-medium text-[#111827]">
                  &ldquo;{trimmedQuery}&rdquo;
                </span>
              </span>
              <button
                type="button"
                onClick={onClearSearch}
                className="inline-flex min-h-[36px] items-center font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </motion.div>

        <div className="mt-8 sm:mt-10">
          {modules.length > 0 ? (
            modules.map((module) => (
              <motion.article
                key={module.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectModule(module.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelectModule(module.id);
                  }
                }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, ease: EASE_OUT }}
                aria-label={`Open ${module.title} learning dashboard`}
                className={`group rounded-xl border bg-[#FFFFFF] p-6 transition-[border-color,box-shadow] duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#465685] sm:p-10 ${
                  highlightModule
                    ? 'border-[#465685]/60 ring-4 ring-[#EEF1F7]'
                    : 'border-[#E5E7EB] hover:border-[#465685]/45'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <p className="font-mono text-[12px] tracking-[-0.01em] text-[#6B7280]">
                    Featured module
                  </p>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13.5px] font-medium text-[#465685] transition-colors duration-150 group-hover:text-[#37456E]">
                    <span>Open learning space</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>

                <h3
                  id={`module-${module.id}-title`}
                  className="mt-3 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#111827] transition-colors duration-150 group-hover:text-[#37456E] sm:text-[26px]"
                >
                  {module.title}
                </h3>

                <p className="mt-3.5 max-w-[62ch] text-[15px] leading-[1.68] text-[#4B5563] sm:text-[16px]">
                  {module.description}
                </p>

                <dl className="mt-8 flex flex-col gap-y-2.5 border-t border-[#ECEEF2] pt-6 font-mono text-[12.5px] leading-[1.5] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                  <div className="inline-flex items-baseline gap-1.5">
                    <dt className="text-[#6B7280]">Topic:</dt>
                    <dd className="font-medium text-[#111827]">{module.topic}</dd>
                  </div>

                  <span
                    aria-hidden="true"
                    className="hidden text-[#D1D5DB] sm:inline"
                  >
                    ·
                  </span>

                  <div className="inline-flex items-baseline gap-1.5">
                    <dt className="text-[#6B7280]">Level:</dt>
                    <dd className="font-medium text-[#111827]">{module.level}</dd>
                  </div>

                  <span
                    aria-hidden="true"
                    className="hidden text-[#D1D5DB] sm:inline"
                  >
                    ·
                  </span>

                  <div className="inline-flex items-baseline gap-1.5">
                    <dt className="text-[#6B7280]">Learning mode:</dt>
                    <dd className="font-medium text-[#111827]">
                      {module.learningMode}
                    </dd>
                  </div>
                </dl>
              </motion.article>
            ))
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: EASE_OUT }}
              className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 sm:p-10"
            >
              <p className="font-display text-[17px] font-medium text-[#111827]">
                No learning modules match &ldquo;{trimmedQuery}&rdquo;.
              </p>
              <p className="mt-2 text-[14px] leading-[1.6] text-[#4B5563]">
                Binary Search is currently the featured module in this initial
                learning space.
              </p>
              <button
                type="button"
                onClick={onClearSearch}
                className="mt-5 inline-flex min-h-[44px] items-center rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:bg-[#F8F9FB] hover:text-[#37456E] cursor-pointer"
              >
                Reset search
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </section>
  );
}
