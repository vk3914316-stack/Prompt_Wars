import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  DASHBOARD_BINARY_SEARCH_MODULE,
  LEARNING_JOURNEY_STAGES,
  LEARNING_OBJECTIVES,
  JourneyStage,
} from '../data/learningContent';
import { SortedArrayDiagram } from './SortedArrayDiagram';
import { CurriculumExplorer } from './CurriculumExplorer';
import { LearnerAnalyticsPanel } from './LearnerAnalyticsPanel';
import type { CurriculumTopic } from '../data/curriculumCatalog';
import type { LearnerAnalyticsSummary } from '../services/learningAnalytics';
import type {
  PersistedCodingSubmission,
  PersistedPracticeSession,
  PersistedTopicMastery,
} from '../services/learnerPersistence';
import type { AssessmentLevel } from '../types/practice';

interface LearningDashboardProps {
  onBackToHome: () => void;
  onOpenVisualizer: () => void;
  onOpenPractice: () => void;
  onOpenCodingLab: () => void;
  searchQuery: string;
  onClearSearch: () => void;
  learningStatus?: string;
  isSignedIn?: boolean;
  isSyncingData?: boolean;
  analytics?: LearnerAnalyticsSummary;
  sessions?: readonly PersistedPracticeSession[];
  codingSubmissions?: readonly PersistedCodingSubmission[];
  topicMastery?: Record<string, PersistedTopicMastery>;
  onSignIn?: () => void;
  onCompleteConceptCheck?: (result: {
    topic: CurriculumTopic;
    answers: Record<string, number>;
    correctCount: number;
    totalCount: number;
    assessmentLevel: AssessmentLevel;
    missedMisconceptionTags: string[];
  }) => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LearningDashboard({
  onBackToHome,
  onOpenVisualizer,
  onOpenPractice,
  onOpenCodingLab,
  searchQuery,
  onClearSearch,
  learningStatus = DASHBOARD_BINARY_SEARCH_MODULE.status,
  isSignedIn = false,
  isSyncingData = false,
  analytics,
  sessions = [],
  codingSubmissions = [],
  topicMastery = {},
  onSignIn,
  onCompleteConceptCheck,
}: LearningDashboardProps) {
  const [selectedStageId, setSelectedStageId] =
    useState<JourneyStage['id']>('understand');
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);

  const handleSelectTopicAndScroll = (topicId: string) => {
    setSelectedTopicId(topicId);
    const el = document.getElementById('curriculum-engine');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const trimmedQuery = searchQuery.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const matchesSearch =
    !normalizedQuery ||
    [
      DASHBOARD_BINARY_SEARCH_MODULE.title,
      DASHBOARD_BINARY_SEARCH_MODULE.description,
      DASHBOARD_BINARY_SEARCH_MODULE.topic,
      DASHBOARD_BINARY_SEARCH_MODULE.difficulty,
      learningStatus,
      ...DASHBOARD_BINARY_SEARCH_MODULE.keywords,
    ]
      .join(' ')
      .toLowerCase()
      .includes(normalizedQuery);

  const selectedStage =
    LEARNING_JOURNEY_STAGES.find((stage) => stage.id === selectedStageId) ??
    LEARNING_JOURNEY_STAGES[0];

  return (
    <div id="top" className="bg-[#FFFFFF]">
      {/* A. Dashboard Header */}
      <section
        aria-labelledby="dashboard-heading"
        className="pt-10 pb-14 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
          >
            <button
              type="button"
              onClick={onBackToHome}
              className="group inline-flex min-h-[44px] items-center gap-2 text-[14px] font-medium text-[#4B5563] transition-colors duration-150 hover:text-[#111827] cursor-pointer"
            >
              <ArrowLeft
                className="h-4 w-4 text-[#6B7280] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-[#111827]"
                aria-hidden="true"
              />
              <span>Back to Home</span>
            </button>
          </motion.div>

          <div className="mt-7 max-w-[680px] sm:mt-10">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.04, ease: EASE_OUT }}
              className="font-mono text-[13px] font-medium tracking-[-0.01em] text-[#465685]"
            >
              Your Learning Space
            </motion.p>

            <motion.h1
              id="dashboard-heading"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.08, ease: EASE_OUT }}
              className="mt-4 font-display text-[clamp(2rem,4vw,3.125rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#111827]"
            >
              Learn by understanding.
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.12, ease: EASE_OUT }}
              className="mt-5 max-w-[58ch] text-[16px] leading-[1.65] text-[#4B5563] sm:text-[17px]"
            >
              Explore Binary Search through guided conceptual steps and active
              practice—designed so you understand how and why the algorithm
              works at every stage.
            </motion.p>
          </div>
        </div>
      </section>

      {/* B. Featured Learning Module */}
      <section
        id="dashboard-module"
        aria-labelledby="featured-module-heading"
        className="scroll-mt-20 border-y border-[#ECEEF2] bg-[#F8F9FB] py-14 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <h2
              id="featured-module-heading"
              className="font-display text-[20px] font-semibold tracking-[-0.02em] text-[#111827] sm:text-[22px]"
            >
              Featured learning module
            </h2>

            {trimmedQuery && (
              <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#6B7280]">
                <span>
                  Filtered by{' '}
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
          </div>

          <div className="mt-6 sm:mt-8">
            {matchesSearch ? (
              <motion.article
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, delay: 0.14, ease: EASE_OUT }}
                aria-labelledby="dashboard-binary-search-title"
                className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 sm:p-10"
              >
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
                  <div className="lg:col-span-6">
                    <p className="font-mono text-[12px] tracking-[-0.01em] text-[#465685]">
                      Module 01
                    </p>
                    <h3
                      id="dashboard-binary-search-title"
                      className="mt-2.5 font-display text-[24px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[28px]"
                    >
                      {DASHBOARD_BINARY_SEARCH_MODULE.title}
                    </h3>
                    <p className="mt-3.5 text-[15px] leading-[1.68] text-[#4B5563] sm:text-[16px]">
                      {DASHBOARD_BINARY_SEARCH_MODULE.description}
                    </p>
                    <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                      <button
                        type="button"
                        onClick={onOpenVisualizer}
                        className="group inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#465685] px-5 py-2.5 text-[14px] font-medium text-[#FFFFFF] transition-colors duration-150 hover:bg-[#37456E] whitespace-nowrap cursor-pointer"
                      >
                        <span>Explore Binary Search</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={onOpenPractice}
                        className="group inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#111827] transition-colors duration-150 hover:text-[#465685] whitespace-nowrap cursor-pointer"
                      >
                        <span>Practice problem</span>
                        <ArrowRight
                          className="h-4 w-4 text-[#6B7280] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#465685]"
                          aria-hidden="true"
                        />
                      </button>

                      <button
                        type="button"
                        onClick={onOpenCodingLab}
                        className="group inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] whitespace-nowrap cursor-pointer"
                      >
                        <span>Coding Lab</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <SortedArrayDiagram />
                  </div>
                </div>

                <dl className="mt-8 grid grid-cols-1 gap-y-4 border-t border-[#ECEEF2] pt-6 sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4">
                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Topic:
                    </dt>
                    <dd className="mt-1 text-[14px] font-medium text-[#111827]">
                      {DASHBOARD_BINARY_SEARCH_MODULE.topic}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Difficulty:
                    </dt>
                    <dd className="mt-1 text-[14px] font-medium text-[#111827]">
                      {DASHBOARD_BINARY_SEARCH_MODULE.difficulty}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Estimated learning time:
                    </dt>
                    <dd className="mt-1 font-mono text-[13.5px] font-medium tabular-nums text-[#111827]">
                      {DASHBOARD_BINARY_SEARCH_MODULE.estimatedTime}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-mono text-[12px] text-[#6B7280]">
                      Learning status:
                    </dt>
                    <dd className="mt-1 text-[14px] font-medium text-[#465685]">
                      {learningStatus}
                    </dd>
                  </div>
                </dl>
              </motion.article>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: EASE_OUT }}
                className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 sm:p-10"
              >
                <p className="font-display text-[17px] font-medium text-[#111827]">
                  No learning modules match &ldquo;{trimmedQuery}&rdquo;.
                </p>
                <p className="mt-2 text-[14px] leading-[1.6] text-[#4B5563]">
                  Binary Search is the current learning module in your space.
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

      {/* C. Learning Objectives */}
      <section
        id="learning-objectives"
        aria-labelledby="objectives-heading"
        className="bg-[#FFFFFF] py-14 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.16, ease: EASE_OUT }}
              className="lg:col-span-4"
            >
              <h2
                id="objectives-heading"
                className="font-display text-[22px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[24px]"
              >
                Learning Objectives
              </h2>
              <p className="mt-3 text-[15px] leading-[1.6] text-[#4B5563]">
                By the end of this module, you should be able to reason through
                these three outcomes clearly.
              </p>
            </motion.div>

            <ol className="divide-y divide-[#ECEEF2] border-t border-[#E5E7EB] lg:col-span-8">
              {LEARNING_OBJECTIVES.map((objective, idx) => (
                <motion.li
                  key={objective.index}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.32,
                    delay: 0.18 + idx * 0.04,
                    ease: EASE_OUT,
                  }}
                  className="flex items-baseline gap-5 py-5 sm:gap-6 sm:py-6"
                >
                  <span className="shrink-0 font-mono text-[13px] font-medium tabular-nums text-[#465685]">
                    {objective.index}
                  </span>
                  <p className="text-[15px] leading-[1.6] text-[#111827] sm:text-[16px]">
                    {objective.text}
                  </p>
                </motion.li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* D. Learning Journey */}
      <section
        id="learning-journey"
        aria-labelledby="journey-heading"
        className="border-t border-[#ECEEF2] bg-[#FFFFFF] py-14 sm:py-20 lg:py-24"
      >
        <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.2, ease: EASE_OUT }}
            className="max-w-[580px]"
          >
            <h2
              id="journey-heading"
              className="font-display text-[22px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[24px]"
            >
              Learning Journey
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-[#4B5563]">
              Three ordered stages guide you from core intuition to independent
              problem-solving. Begin with stage 01 to inspect the progression.
            </p>
          </motion.div>

          <ol
            aria-label="Binary Search learning journey stages"
            className="mt-10 grid grid-cols-1 divide-y divide-[#ECEEF2] border-y border-[#E5E7EB] md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            {LEARNING_JOURNEY_STAGES.map((stage, idx) => {
              const isExploreStage = stage.id === 'explore';
              const isPracticeStage = stage.id === 'practice';
              const isDirectLaunch = isExploreStage || isPracticeStage;
              const isSelected = stage.id === selectedStage.id;

              return (
                <li key={stage.id} className="flex">
                  <motion.button
                    type="button"
                    aria-current={
                      !isDirectLaunch && isSelected ? 'step' : undefined
                    }
                    aria-label={
                      isExploreStage
                        ? `${stage.index} ${stage.title}: ${stage.description} Open visualizer.`
                        : isPracticeStage
                          ? `${stage.index} ${stage.title}: ${stage.description} Open practice workspace.`
                          : `${stage.index} ${stage.title}: ${stage.description}`
                    }
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.32,
                      delay: 0.22 + idx * 0.04,
                      ease: EASE_OUT,
                    }}
                    onClick={() => {
                      if (isExploreStage) {
                        onOpenVisualizer();
                      } else if (isPracticeStage) {
                        onOpenPractice();
                      } else {
                        setSelectedStageId(stage.id);
                      }
                    }}
                    className={`group flex w-full flex-col items-start px-5 py-7 text-left transition-colors duration-150 sm:px-7 sm:py-8 cursor-pointer ${
                      isDirectLaunch
                        ? 'bg-[#FFFFFF] hover:bg-[#F8F9FB]'
                        : isSelected
                          ? 'bg-[#F8F9FB]'
                          : 'bg-[#FFFFFF] hover:bg-[#F8F9FB]/60'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span
                        className={`font-mono text-[13px] font-medium tabular-nums ${
                          isDirectLaunch || isSelected
                            ? 'text-[#465685]'
                            : 'text-[#6B7280]'
                        }`}
                      >
                        {stage.index}
                      </span>

                      {isExploreStage ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11.5px] font-medium text-[#465685]">
                          <span>Open visualizer</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      ) : isPracticeStage ? (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11.5px] font-medium text-[#465685]">
                          <span>Open practice</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      ) : (
                        <span className="whitespace-nowrap font-mono text-[11.5px] font-medium text-[#465685]">
                          Start here
                        </span>
                      )}
                    </div>

                    <span
                      className={`mt-4 font-display text-[19px] font-semibold tracking-[-0.015em] transition-colors duration-150 ${
                        isDirectLaunch
                          ? 'text-[#111827] group-hover:text-[#37456E]'
                          : isSelected
                            ? 'text-[#111827]'
                            : 'text-[#111827] group-hover:text-[#465685]'
                      }`}
                    >
                      {stage.title}
                    </span>

                    <span className="mt-2 text-[14.5px] leading-[1.6] text-[#4B5563]">
                      {stage.description}
                    </span>
                  </motion.button>
                </li>
              );
            })}
          </ol>

          <div
            aria-live="polite"
            className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8"
          >
            <p className="max-w-[60ch] text-[14.5px] leading-[1.65] text-[#4B5563]">
              <span className="font-medium text-[#111827]">
                {selectedStage.index}. {selectedStage.title}:
              </span>{' '}
              {selectedStage.focusSummary}
            </p>
            <div className="flex flex-wrap items-center gap-5 shrink-0">
              <button
                type="button"
                onClick={onOpenVisualizer}
                className="group inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap font-mono text-[12px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                <span>Stage 02: Visualizer</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onOpenPractice}
                className="group inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap font-mono text-[12px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                <span>Stage 03: Practice</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onOpenCodingLab}
                className="group inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap font-mono text-[12px] font-medium text-[#465685] transition-colors duration-150 hover:text-[#37456E] cursor-pointer"
              >
                <span>Coding Lab</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* E. Multi-Subject Curriculum Engine */}
      {onCompleteConceptCheck && (
        <CurriculumExplorer
          searchQuery={searchQuery}
          topicMastery={topicMastery}
          selectedTopicId={selectedTopicId}
          onSelectTopicId={setSelectedTopicId}
          onOpenVisualizer={onOpenVisualizer}
          onOpenPractice={onOpenPractice}
          onOpenCodingLab={onOpenCodingLab}
          onCompleteConceptCheck={onCompleteConceptCheck}
        />
      )}

      {/* F. Personalized Learning Analytics & Spaced Repetition */}
      {analytics && (
        <LearnerAnalyticsPanel
          isSignedIn={isSignedIn}
          isSyncingData={isSyncingData}
          analytics={analytics}
          sessions={sessions}
          codingSubmissions={codingSubmissions}
          onSignIn={onSignIn ?? (() => {})}
          onOpenVisualizer={onOpenVisualizer}
          onOpenPractice={onOpenPractice}
          onOpenCodingLab={onOpenCodingLab}
          onSelectTopic={handleSelectTopicAndScroll}
        />
      )}
    </div>
  );
}
