import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { LearnerAnalyticsSummary } from '../services/learningAnalytics';
import type {
  PersistedCodingSubmission,
  PersistedPracticeSession,
} from '../services/learnerPersistence';

interface LearnerAnalyticsPanelProps {
  isSignedIn: boolean;
  isSyncingData: boolean;
  analytics: LearnerAnalyticsSummary;
  sessions: readonly PersistedPracticeSession[];
  codingSubmissions: readonly PersistedCodingSubmission[];
  onSignIn: () => void;
  onOpenVisualizer: () => void;
  onOpenPractice: () => void;
  onOpenCodingLab: () => void;
  onSelectTopic: (topicId: string) => void;
}

const HISTORY_PAGE_SIZE = 5;

export function LearnerAnalyticsPanel({
  isSignedIn,
  isSyncingData,
  analytics,
  sessions,
  codingSubmissions,
  onSignIn,
  onOpenVisualizer,
  onOpenPractice,
  onOpenCodingLab,
  onSelectTopic,
}: LearnerAnalyticsPanelProps) {
  const [historyTab, setHistoryTab] = useState<'practice' | 'coding'>('practice');
  const [historyPage, setHistoryPage] = useState(0);

  const activeListLength =
    historyTab === 'practice' ? sessions.length : codingSubmissions.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / HISTORY_PAGE_SIZE));
  const safePage = Math.min(historyPage, totalPages - 1);

  const visibleSessions = sessions.slice(
    safePage * HISTORY_PAGE_SIZE,
    safePage * HISTORY_PAGE_SIZE + HISTORY_PAGE_SIZE,
  );
  const visibleCoding = codingSubmissions.slice(
    safePage * HISTORY_PAGE_SIZE,
    safePage * HISTORY_PAGE_SIZE + HISTORY_PAGE_SIZE,
  );

  const handleRecommendationAction = (
    target: 'visualizer' | 'practice' | 'coding-lab' | 'topic',
    topicId?: string,
  ) => {
    if (target === 'visualizer') {
      onOpenVisualizer();
    } else if (target === 'practice') {
      onOpenPractice();
    } else if (target === 'coding-lab') {
      onOpenCodingLab();
    } else if (target === 'topic' && topicId) {
      onSelectTopic(topicId);
    }
  };

  return (
    <section
      id="learning-analytics"
      aria-labelledby="analytics-heading"
      className="border-t border-[#ECEEF2] bg-[#F8F9FB] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-[1080px] px-5 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[12px] font-medium text-[#465685]">
              Learning Analytics &amp; Mastery
            </p>
            <h2
              id="analytics-heading"
              className="mt-2 font-display text-[22px] font-semibold tracking-[-0.025em] text-[#111827] sm:text-[24px]"
            >
              Measured Progress &amp; Next Steps
            </h2>
          </div>

          {!isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D1D5DB] bg-[#FFFFFF] px-4 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#465685] hover:text-[#465685] whitespace-nowrap cursor-pointer"
            >
              <span>Sign in with Google to save history</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 4-column KPI Strip (tabular numerals, single elevation) */}
        <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <dt className="font-mono text-[12px] text-[#6B7280]">
              Overall mastery
            </dt>
            <dd className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[#111827]">
              {isSyncingData ? '—' : `${analytics.overallMasteryPercent}%`}
            </dd>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              {analytics.topicsStarted} of {analytics.totalTopics} topics started
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <dt className="font-mono text-[12px] text-[#6B7280]">
              Completed sessions
            </dt>
            <dd className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[#111827]">
              {isSyncingData ? '—' : analytics.completedSessionsCount}
            </dd>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              {analytics.averageAccuracyPercent !== null
                ? `${analytics.averageAccuracyPercent}% avg checkpoint accuracy`
                : 'Complete a guided run to measure accuracy'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <dt className="font-mono text-[12px] text-[#6B7280]">
              Coding Lab verified
            </dt>
            <dd className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[#111827]">
              {isSyncingData ? '—' : analytics.codingPassedCount}
            </dd>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              {analytics.codingAttemptsCount} total submission
              {analytics.codingAttemptsCount === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-5">
            <dt className="font-mono text-[12px] text-[#6B7280]">
              Active streak
            </dt>
            <dd className="mt-2 font-mono text-[26px] font-semibold tabular-nums tracking-[-0.02em] text-[#465685]">
              {isSyncingData
                ? '—'
                : `${analytics.streakDays} day${analytics.streakDays === 1 ? '' : 's'}`}
            </dd>
            <p className="mt-1 text-[12.5px] text-[#6B7280]">
              {isSignedIn ? 'Synced to your account' : 'Current guest session'}
            </p>
          </div>
        </dl>

        {/* Recommendations & Weak Concepts */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 lg:col-span-7">
            <h3 className="font-display text-[16px] font-semibold text-[#111827]">
              Recommended Next Steps
            </h3>
            <ul className="mt-4 divide-y divide-[#ECEEF2]">
              {analytics.recommendations.map((rec) => (
                <li
                  key={rec.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#111827]">
                      {rec.title}
                    </p>
                    <p className="mt-1 text-[13px] leading-[1.55] text-[#4B5563]">
                      {rec.rationale}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleRecommendationAction(rec.target, rec.topicId)
                    }
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8F9FB] px-3.5 py-1.5 text-[12.5px] font-medium text-[#465685] transition-colors hover:border-[#465685] hover:bg-[#FFFFFF] whitespace-nowrap cursor-pointer"
                  >
                    <span>{rec.actionLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6 lg:col-span-5">
            <h3 className="font-display text-[16px] font-semibold text-[#111827]">
              Weakness &amp; Misconception Focus
            </h3>
            {analytics.weakConcepts.length === 0 ? (
              <p className="mt-3 text-[13.5px] leading-[1.6] text-[#4B5563]">
                No unresolved misconceptions recorded yet. As you complete
                guided practice runs and concept checks, recurring reasoning
                gaps will surface here with targeted study links.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#ECEEF2]">
                {analytics.weakConcepts.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-baseline justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="text-[13.5px] text-[#111827]">
                      {item.label}
                    </span>
                    <span className="shrink-0 font-mono text-[12px] tabular-nums text-[#6B7280]">
                      {item.count}x flagged
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {analytics.accuracyTrend.length > 0 && (
              <div className="mt-6 border-t border-[#ECEEF2] pt-5">
                <p className="font-mono text-[11.5px] text-[#6B7280]">
                  Recent checkpoint accuracy trend
                </p>
                <div
                  role="img"
                  aria-label={`Checkpoint accuracy across last ${analytics.accuracyTrend.length} sessions: ${analytics.accuracyTrend.map((p) => `${p.accuracyPercent}%`).join(', ')}`}
                  className="mt-3 flex h-20 items-end gap-2"
                >
                  {analytics.accuracyTrend.map((point) => (
                    <div
                      key={point.sessionId}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <span className="font-mono text-[10.5px] tabular-nums text-[#6B7280]">
                        {point.accuracyPercent}%
                      </span>
                      <div className="flex h-12 w-full items-end rounded-sm bg-[#EEF1F7]">
                        <div
                          className="w-full rounded-sm bg-[#465685]"
                          style={{
                            height: `${Math.max(10, point.accuracyPercent)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Topic-Wise Performance Table */}
        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
          <h3 className="font-display text-[16px] font-semibold text-[#111827]">
            Topic Mastery &amp; Spaced Repetition Schedule
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-[#E5E7EB] font-mono text-[11.5px] text-[#6B7280]">
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Topic
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-medium">
                    Subject
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right font-medium">
                    Mastery
                  </th>
                  <th scope="col" className="py-2.5 px-3 font-medium">
                    Level
                  </th>
                  <th scope="col" className="py-2.5 pl-3 text-right font-medium">
                    Next Review
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2]">
                {analytics.topicRows.map((row) => (
                  <tr key={row.topicId} className="hover:bg-[#F8F9FB]">
                    <td className="py-3 pr-4 font-medium text-[#111827]">
                      <button
                        type="button"
                        onClick={() => onSelectTopic(row.topicId)}
                        className="text-left hover:text-[#465685] hover:underline cursor-pointer"
                      >
                        {row.title}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-[#4B5563]">
                      {row.subjectLabel}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111827]">
                      {row.masteryScore}%
                    </td>
                    <td className="py-3 px-3 text-[#374151]">
                      {row.masteryLevel}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-[12px] tabular-nums text-[#4B5563]">
                      {row.isDueForReview
                        ? `Due now (${row.nextReviewAt})`
                        : row.nextReviewAt ?? 'Not scheduled'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Paginated Learning History */}
        <div className="mt-6 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-[16px] font-semibold text-[#111827]">
              Learning History
            </h3>
            <div
              role="tablist"
              aria-label="Learning history type"
              className="flex items-center gap-1 rounded-lg bg-[#F3F4F6] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'practice'}
                onClick={() => {
                  setHistoryTab('practice');
                  setHistoryPage(0);
                }}
                className={`min-h-[34px] rounded-md px-3 py-1 text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  historyTab === 'practice'
                    ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Practice ({sessions.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'coding'}
                onClick={() => {
                  setHistoryTab('coding');
                  setHistoryPage(0);
                }}
                className={`min-h-[34px] rounded-md px-3 py-1 text-[12.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  historyTab === 'coding'
                    ? 'bg-[#FFFFFF] text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Coding Lab ({codingSubmissions.length})
              </button>
            </div>
          </div>

          {historyTab === 'practice' ? (
            visibleSessions.length === 0 ? (
              <div className="mt-4 flex flex-col items-start gap-3 border-t border-[#ECEEF2] pt-4 text-[13.5px] text-[#4B5563]">
                <p>
                  No completed practice sessions recorded yet. Finish a guided
                  Binary Search run or Concept Check to start building your
                  learning history.
                </p>
                <button
                  type="button"
                  onClick={onOpenPractice}
                  className="inline-flex min-h-[38px] items-center rounded-lg bg-[#465685] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#37456E] cursor-pointer"
                >
                  Start Practice Run
                </button>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] font-mono text-[11.5px] text-[#6B7280]">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Topic / Mode
                      </th>
                      <th scope="col" className="py-2 px-3 font-medium">
                        Assessment
                      </th>
                      <th scope="col" className="py-2 px-3 text-right font-medium">
                        Checkpoints
                      </th>
                      <th scope="col" className="py-2 px-3 text-right font-medium">
                        Hints
                      </th>
                      <th scope="col" className="py-2 pl-3 text-right font-medium">
                        Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF2]">
                    {visibleSessions.map((session) => (
                      <tr key={session.sessionId}>
                        <td className="py-2.5 pr-3 font-medium text-[#111827]">
                          {session.topicId} · {session.mode.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-3 text-[#374151]">
                          {session.assessmentLevel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#111827]">
                          {session.checkpointsMet}/{session.checkpointsTotal}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                          {session.hintsUsed}
                        </td>
                        <td className="py-2.5 pl-3 text-right font-mono text-[12px] tabular-nums text-[#6B7280]">
                          {session.createdAtIso.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : visibleCoding.length === 0 ? (
            <div className="mt-4 flex flex-col items-start gap-3 border-t border-[#ECEEF2] pt-4 text-[13.5px] text-[#4B5563]">
              <p>
                No Coding Lab submissions recorded yet. Run or submit a Java or
                Python Binary Search solution to track verified test passes.
              </p>
              <button
                type="button"
                onClick={onOpenCodingLab}
                className="inline-flex min-h-[38px] items-center rounded-lg bg-[#465685] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#37456E] cursor-pointer"
              >
                Open Coding Lab
              </button>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#E5E7EB] font-mono text-[11.5px] text-[#6B7280]">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Language / Mode
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-medium">
                      Tests Passed
                    </th>
                    <th scope="col" className="py-2 px-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="py-2 pl-3 text-right font-medium">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEF2]">
                  {visibleCoding.map((sub) => (
                    <tr key={sub.submissionId}>
                      <td className="py-2.5 pr-3 font-medium capitalize text-[#111827]">
                        {sub.language} · {sub.mode}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#111827]">
                        {sub.passedCount}/{sub.totalCount}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[12px] text-[#374151]">
                        {sub.allPassed ? 'PASS' : 'IN PROGRESS'}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono text-[12px] tabular-nums text-[#6B7280]">
                        {sub.createdAtIso.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[#ECEEF2] pt-4 text-[12.5px] text-[#6B7280]">
              <span className="font-mono tabular-nums">
                Page {safePage + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
                  className="inline-flex min-h-[34px] items-center rounded-md border border-[#E5E7EB] px-3 py-1 font-medium text-[#111827] hover:bg-[#F8F9FB] disabled:opacity-45 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() =>
                    setHistoryPage((p) => Math.min(totalPages - 1, p + 1))
                  }
                  className="inline-flex min-h-[34px] items-center rounded-md border border-[#E5E7EB] px-3 py-1 font-medium text-[#111827] hover:bg-[#F8F9FB] disabled:opacity-45 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
