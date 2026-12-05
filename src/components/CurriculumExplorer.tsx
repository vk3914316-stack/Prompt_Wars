import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronRight, X } from 'lucide-react';
import {
  CURRICULUM_SUBJECTS,
  CURRICULUM_TOPICS,
  type CurriculumTopic,
  type SubjectId,
} from '../data/curriculumCatalog';
import type { PersistedTopicMastery } from '../services/learnerPersistence';
import type { AssessmentLevel } from '../types/practice';

interface CurriculumExplorerProps {
  searchQuery: string;
  topicMastery: Record<string, PersistedTopicMastery>;
  selectedTopicId: string | null;
  onSelectTopicId: (topicId: string | null) => void;
  onOpenVisualizer: () => void;
  onOpenPractice: () => void;
  onOpenCodingLab: () => void;
  onCompleteConceptCheck: (result: {
    topic: CurriculumTopic;
    answers: Record<string, number>;
    correctCount: number;
    totalCount: number;
    assessmentLevel: AssessmentLevel;
    missedMisconceptionTags: string[];
  }) => void;
}

const PAGE_SIZE = 4;

export function CurriculumExplorer({
  searchQuery,
  topicMastery,
  selectedTopicId,
  onSelectTopicId,
  onOpenVisualizer,
  onOpenPractice,
  onOpenCodingLab,
  onCompleteConceptCheck,
}: CurriculumExplorerProps) {
  const [activeSubject, setActiveSubject] = useState<'all' | SubjectId>('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [answersByTopic, setAnswersByTopic] = useState<
    Record<string, Record<string, number>>
  >({});
  const [submittedByTopic, setSubmittedByTopic] = useState<
    Record<string, boolean>
  >({});

  const filteredTopics = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return CURRICULUM_TOPICS.filter((topic) => {
      if (activeSubject !== 'all' && topic.subjectId !== activeSubject) {
        return false;
      }
      if (!normalized) {
        return true;
      }
      const text = [
        topic.title,
        topic.summary,
        topic.subjectLabel,
        topic.difficulty,
        ...topic.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return text.includes(normalized);
    });
  }, [activeSubject, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredTopics.length / PAGE_SIZE));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageTopics = filteredTopics.slice(
    safePageIndex * PAGE_SIZE,
    safePageIndex * PAGE_SIZE + PAGE_SIZE,
  );

  const selectedTopic = useMemo(
    () =>
      CURRICULUM_TOPICS.find((t) => t.id === selectedTopicId) ?? null,
    [selectedTopicId],
  );

  const handleSubjectChange = (subject: 'all' | SubjectId) => {
    setActiveSubject(subject);
    setPageIndex(0);
  };

  const handleSelectOption = (
    topicId: string,
    checkId: string,
    optionIndex: number,
  ) => {
    if (submittedByTopic[topicId]) {
      return;
    }
    setAnswersByTopic((prev) => ({
      ...prev,
      [topicId]: {
        ...(prev[topicId] ?? {}),
        [checkId]: optionIndex,
      },
    }));
  };

  const handleSubmitCheck = (topic: CurriculumTopic) => {
    const answers = answersByTopic[topic.id] ?? {};
    let correctCount = 0;
    const missedTags: string[] = [];

    for (const check of topic.conceptChecks) {
      if (answers[check.id] === check.correctIndex) {
        correctCount += 1;
      } else {
        missedTags.push(check.misconceptionTag);
      }
    }

    const totalCount = topic.conceptChecks.length;
    const assessmentLevel: AssessmentLevel =
      correctCount === totalCount
        ? 'Demonstrated Understanding'
        : correctCount >= Math.ceil(totalCount / 2)
          ? 'Developing'
          : 'Getting Started';

    setSubmittedByTopic((prev) => ({ ...prev, [topic.id]: true }));
    onCompleteConceptCheck({
      topic,
      answers,
      correctCount,
      totalCount,
      assessmentLevel,
      missedMisconceptionTags: missedTags,
    });
  };

  const handleRetryCheck = (topicId: string) => {
    setAnswersByTopic((prev) => ({ ...prev, [topicId]: {} }));
    setSubmittedByTopic((prev) => ({ ...prev, [topicId]: false }));
  };

  return (
    <section
      id="curriculum-engine"
      aria-labelledby="curriculum-heading"
      className="border-t border-[#ECEEF2] bg-[#FFFFFF] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[580px]">
            <p className="font-mono text-[12px] font-medium text-[#465685]">
              Multi-Subject Curriculum
            </p>
            <h2
              id="curriculum-heading"
              className="mt-2 font-display text-[22px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[24px]"
            >
              Structured Concept Cards &amp; Checks
            </h2>
            <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#4B5563]">
              Explore modular topics across Algorithms, Data Structures, and
              Algorithmic Complexity. Every topic pairs a concise Concept Card
              with a deterministic mastery check.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter curriculum by subject"
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F3F4F6] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubject === 'all'}
              onClick={() => handleSubjectChange('all')}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeSubject === 'all'
                  ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              All ({CURRICULUM_TOPICS.length})
            </button>
            {CURRICULUM_SUBJECTS.map((subject) => (
              <button
                key={subject.id}
                type="button"
                role="tab"
                aria-selected={activeSubject === subject.id}
                onClick={() => handleSubjectChange(subject.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  activeSubject === subject.id
                    ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                {subject.title.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Paginated Curriculum List */}
        {pageTopics.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#E5E7EB] bg-[#F8F9FB] p-6 text-[14px] text-[#4B5563]">
            No curriculum topics match the current filter. Try selecting All
            subjects or clearing your search.
          </div>
        ) : (
          <div className="mt-8 divide-y divide-[#ECEEF2] border-y border-[#E5E7EB]">
            {pageTopics.map((topic) => {
              const mastery = topicMastery[topic.id];
              const isSelected = selectedTopic?.id === topic.id;
              return (
                <div
                  key={topic.id}
                  className={`py-5 transition-colors ${
                    isSelected ? 'bg-[#F8F9FB] -mx-4 px-4 rounded-lg' : ''
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#6B7280]">
                        <span className="font-mono font-medium text-[#465685]">
                          {topic.moduleNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{topic.subjectLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{topic.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {topic.estimatedTime}
                        </span>
                        {mastery && mastery.masteryScore > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-medium tabular-nums text-[#111827]">
                              {mastery.masteryScore}% mastery
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1.5 font-display text-[17px] font-semibold tracking-[-0.015em] text-[#111827]">
                        {topic.title}
                      </h3>
                      <p className="mt-1 max-w-[66ch] text-[14px] leading-[1.58] text-[#4B5563]">
                        {topic.summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      {topic.id === 'binary-search' && (
                        <>
                          <button
                            type="button"
                            onClick={onOpenPractice}
                            className="inline-flex min-h-[40px] items-center gap-1 text-[13px] font-medium text-[#465685] transition-colors hover:text-[#37456E] whitespace-nowrap cursor-pointer"
                          >
                            <span>AI Tutor</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={onOpenCodingLab}
                            className="inline-flex min-h-[40px] items-center gap-1 text-[13px] font-medium text-[#4B5563] transition-colors hover:text-[#111827] whitespace-nowrap cursor-pointer"
                          >
                            <span>Coding Lab</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onSelectTopicId(isSelected ? null : topic.id)
                        }
                        aria-expanded={isSelected}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] px-3.5 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#D1D5DB] hover:bg-[#F8F9FB] whitespace-nowrap cursor-pointer"
                      >
                        <span>
                          {isSelected ? 'Close Concept Card' : 'Concept Card'}
                        </span>
                        <ChevronRight
                          className={`h-3.5 w-3.5 text-[#6B7280] transition-transform ${
                            isSelected ? 'rotate-90' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Concept Card & Deterministic Concept Check */}
                  {isSelected && (
                    <div className="mt-6 border-t border-[#E5E7EB] pt-6">
                      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                        {/* Concept Card Specification */}
                        <div className="space-y-5 lg:col-span-6">
                          <div>
                            <h4 className="font-display text-[15px] font-semibold text-[#111827]">
                              Concept Card · {topic.title}
                            </h4>
                            <p className="mt-2 text-[14px] leading-[1.6] text-[#111827]">
                              <span className="font-medium text-[#465685]">
                                Core invariant:{' '}
                              </span>
                              {topic.conceptCard.coreInvariant}
                            </p>
                          </div>

                          <dl className="grid grid-cols-1 gap-3 border-y border-[#ECEEF2] py-4 sm:grid-cols-3">
                            <div>
                              <dt className="font-mono text-[11.5px] text-[#6B7280]">
                                Prerequisite
                              </dt>
                              <dd className="mt-1 text-[13px] text-[#111827]">
                                {topic.conceptCard.prerequisite}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-mono text-[11.5px] text-[#6B7280]">
                                Time Complexity
                              </dt>
                              <dd className="mt-1 font-mono text-[13px] font-medium text-[#111827]">
                                {topic.conceptCard.timeComplexity}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-mono text-[11.5px] text-[#6B7280]">
                                Space Complexity
                              </dt>
                              <dd className="mt-1 font-mono text-[13px] font-medium text-[#111827]">
                                {topic.conceptCard.spaceComplexity}
                              </dd>
                            </div>
                          </dl>

                          <div>
                            <h5 className="font-mono text-[12px] font-medium text-[#6B7280]">
                              Step-by-step mental model
                            </h5>
                            <ol className="mt-2.5 space-y-2 text-[13.5px] leading-[1.55] text-[#374151]">
                              {topic.conceptCard.mentalModelSteps.map(
                                (step, idx) => (
                                  <li key={idx} className="flex gap-2.5">
                                    <span className="font-mono text-[12px] tabular-nums text-[#465685]">
                                      0{idx + 1}
                                    </span>
                                    <span>{step}</span>
                                  </li>
                                ),
                              )}
                            </ol>
                          </div>

                          <div className="rounded-lg border border-[#E5E7EB] bg-[#FFFFFF] p-4">
                            <p className="font-mono text-[12px] font-medium text-[#111827]">
                              {topic.conceptCard.traceExample.label}
                            </p>
                            <p className="mt-1 font-mono text-[12px] text-[#6B7280]">
                              {topic.conceptCard.traceExample.input}
                            </p>
                            <ul className="mt-2.5 space-y-1.5 font-mono text-[12px] text-[#374151]">
                              {topic.conceptCard.traceExample.steps.map(
                                (line, idx) => (
                                  <li key={idx}>{line}</li>
                                ),
                              )}
                            </ul>
                          </div>

                          {topic.hasInteractiveVisualizer && (
                            <div className="flex flex-wrap gap-3 pt-1">
                              <button
                                type="button"
                                onClick={onOpenVisualizer}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#465685] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#37456E] whitespace-nowrap cursor-pointer"
                              >
                                <span>Launch Interactive Visualizer</span>
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Interactive Deterministic Concept Check */}
                        <div className="lg:col-span-6">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-display text-[15px] font-semibold text-[#111827]">
                              Concept Check ({topic.conceptChecks.length} questions)
                            </h4>
                            {submittedByTopic[topic.id] && (
                              <button
                                type="button"
                                onClick={() => handleRetryCheck(topic.id)}
                                className="text-[12.5px] font-medium text-[#465685] hover:text-[#37456E] cursor-pointer"
                              >
                                Retry check
                              </button>
                            )}
                          </div>

                          <div className="mt-4 space-y-5">
                            {topic.conceptChecks.map((check, qIdx) => {
                              const selectedOption =
                                answersByTopic[topic.id]?.[check.id];
                              const isSubmitted = Boolean(
                                submittedByTopic[topic.id],
                              );
                              const isCorrect =
                                selectedOption === check.correctIndex;

                              return (
                                <fieldset
                                  key={check.id}
                                  className="border-b border-[#ECEEF2] pb-4 last:border-b-0"
                                >
                                  <legend className="text-[13.5px] font-medium leading-[1.5] text-[#111827]">
                                    <span className="mr-1.5 font-mono text-[12px] text-[#465685]">
                                      Q{qIdx + 1}.
                                    </span>
                                    {check.question}
                                  </legend>
                                  <div
                                    role="radiogroup"
                                    aria-label={`Question ${qIdx + 1}`}
                                    className="mt-2.5 space-y-2"
                                  >
                                    {check.options.map((opt, optIdx) => {
                                      const checked = selectedOption === optIdx;
                                      const showCorrect =
                                        isSubmitted &&
                                        optIdx === check.correctIndex;
                                      const showWrong =
                                        isSubmitted &&
                                        checked &&
                                        optIdx !== check.correctIndex;

                                      return (
                                        <label
                                          key={optIdx}
                                          className={`flex min-h-[40px] items-start gap-2.5 rounded-lg border px-3 py-2 text-[13px] leading-[1.45] transition-colors ${
                                            showCorrect
                                              ? 'border-emerald-300 bg-emerald-50/70 text-[#111827]'
                                              : showWrong
                                                ? 'border-rose-300 bg-rose-50/70 text-[#111827]'
                                                : checked
                                                  ? 'border-[#465685] bg-[#EEF1F7]/60 text-[#111827]'
                                                  : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#374151] hover:border-[#D1D5DB]'
                                          } ${isSubmitted ? 'cursor-default' : 'cursor-pointer'}`}
                                        >
                                          <input
                                            type="radio"
                                            name={`${topic.id}-${check.id}`}
                                            checked={checked}
                                            disabled={isSubmitted}
                                            onChange={() =>
                                              handleSelectOption(
                                                topic.id,
                                                check.id,
                                                optIdx,
                                              )
                                            }
                                            className="mt-0.5 h-4 w-4 accent-[#465685]"
                                          />
                                          <span className="flex-1">{opt}</span>
                                          {showCorrect && (
                                            <Check
                                              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                                              aria-label="Correct option"
                                            />
                                          )}
                                          {showWrong && (
                                            <X
                                              className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                                              aria-label="Incorrect option"
                                            />
                                          )}
                                        </label>
                                      );
                                    })}
                                  </div>
                                  {isSubmitted && (
                                    <p
                                      className={`mt-2 text-[12.5px] leading-[1.5] ${
                                        isCorrect
                                          ? 'text-emerald-800'
                                          : 'text-[#4B5563]'
                                      }`}
                                    >
                                      <span className="font-medium">
                                        {isCorrect ? 'Verified: ' : 'Concept note: '}
                                      </span>
                                      {check.explanation}
                                    </p>
                                  )}
                                </fieldset>
                              );
                            })}
                          </div>

                          {!submittedByTopic[topic.id] && (
                            <div className="mt-4 flex items-center justify-between gap-3">
                              <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
                                {Object.keys(answersByTopic[topic.id] ?? {}).length}{' '}
                                / {topic.conceptChecks.length} answered
                              </span>
                              <button
                                type="button"
                                disabled={
                                  Object.keys(answersByTopic[topic.id] ?? {})
                                    .length < topic.conceptChecks.length
                                }
                                onClick={() => handleSubmitCheck(topic)}
                                className="inline-flex min-h-[40px] items-center rounded-lg bg-[#465685] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#37456E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
                              >
                                Check Understanding
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <nav
            aria-label="Curriculum pagination"
            className="mt-5 flex items-center justify-between gap-4 text-[13px] text-[#4B5563]"
          >
            <span className="font-mono text-[12px] tabular-nums text-[#6B7280]">
              Showing {safePageIndex * PAGE_SIZE + 1}–
              {Math.min(
                (safePageIndex + 1) * PAGE_SIZE,
                filteredTopics.length,
              )}{' '}
              of {filteredTopics.length} topics
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-[38px] items-center rounded-md border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-[12.5px] font-medium text-[#111827] transition-colors hover:bg-[#F8F9FB] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePageIndex >= totalPages - 1}
                onClick={() =>
                  setPageIndex((p) => Math.min(totalPages - 1, p + 1))
                }
                className="inline-flex min-h-[38px] items-center rounded-md border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-[12.5px] font-medium text-[#111827] transition-colors hover:bg-[#F8F9FB] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                Next
              </button>
            </div>
          </nav>
        )}
      </div>
    </section>
  );
}
