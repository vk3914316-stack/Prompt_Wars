import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  buildLearnerAnalyticsSummary,
  formatMisconceptionLabel,
} from '../src/services/learningAnalytics.ts';
import type {
  PersistedCodingSubmission,
  PersistedPracticeSession,
  PersistedTopicMastery,
} from '../src/services/learnerDomain.ts';
import { Navbar } from '../src/components/Navbar.tsx';
import { CurriculumExplorer } from '../src/components/CurriculumExplorer.tsx';
import { LearnerAnalyticsPanel } from '../src/components/LearnerAnalyticsPanel.tsx';
import { ErrorBoundary } from '../src/components/ErrorBoundary.tsx';
import { AuthModal } from '../src/components/AuthModal.tsx';

const noop = () => {};

describe('Learning Analytics & Spaced Repetition Engine', () => {
  it('computes honest zeroed analytics for a new guest learner and recommends starting Binary Search', () => {
    const summary = buildLearnerAnalyticsSummary({
      profile: null,
      sessions: [],
      codingSubmissions: [],
      topicMastery: {},
      todayIso: '2026-12-05',
    });

    assert.equal(summary.overallMasteryPercent, 0);
    assert.equal(summary.topicsStarted, 0);
    assert.equal(summary.completedSessionsCount, 0);
    assert.equal(summary.averageAccuracyPercent, null);
    assert.equal(summary.weakConcepts.length, 0);
    assert.ok(summary.recommendations.some((r) => r.target === 'practice'));
  });

  it('surfaces misconceptions, spaced-repetition due dates, and accuracy trends', () => {
    const sessions: PersistedPracticeSession[] = [
      {
        sessionId: 'sess_2',
        userId: 'u1',
        subjectId: 'algorithms',
        topicId: 'binary-search',
        mode: 'full_trace',
        language: 'en',
        runNumber: 2,
        turnsUsed: 2,
        hintsUsed: 1,
        clarificationUsed: false,
        showSolutionUsed: false,
        assessmentLevel: 'Developing',
        checkpointsMet: 3,
        checkpointsTotal: 4,
        detectedMisconceptionIds: ['boundary_includes_mid'],
        correctedMisconceptionIds: [],
        status: 'completed',
        createdAtIso: '2026-12-05T10:00:00.000Z',
      },
      {
        sessionId: 'sess_1',
        userId: 'u1',
        subjectId: 'algorithms',
        topicId: 'binary-search',
        mode: 'full_trace',
        language: 'en',
        runNumber: 1,
        turnsUsed: 3,
        hintsUsed: 2,
        clarificationUsed: false,
        showSolutionUsed: false,
        assessmentLevel: 'Getting Started',
        checkpointsMet: 2,
        checkpointsTotal: 4,
        detectedMisconceptionIds: ['boundary_includes_mid'],
        correctedMisconceptionIds: [],
        status: 'completed',
        createdAtIso: '2026-12-03T10:00:00.000Z',
      },
    ];

    const codingSubmissions: PersistedCodingSubmission[] = [
      {
        submissionId: 'code_1',
        userId: 'u1',
        topicId: 'binary-search',
        language: 'java',
        mode: 'guided',
        code: 'class Main {}',
        passedCount: 6,
        totalCount: 6,
        allPassed: true,
        infiniteLoopDetected: false,
        hasAiReview: true,
        reviewSummary: 'Clean binary search.',
        createdAtIso: '2026-12-05T11:00:00.000Z',
      },
    ];

    const topicMastery: Record<string, PersistedTopicMastery> = {
      'binary-search': {
        topicId: 'binary-search',
        subjectId: 'algorithms',
        userId: 'u1',
        masteryScore: 82,
        masteryLevel: 'Developing',
        sessionsCompleted: 2,
        codingPassed: true,
        activeMisconceptions: ['boundary_includes_mid'],
        nextReviewAt: '2026-12-04',
        reviewIntervalDays: 2,
      },
    };

    const summary = buildLearnerAnalyticsSummary({
      profile: {
        uid: 'u1',
        displayName: 'Alex',
        email: 'alex@example.com',
        preferredLanguage: 'en',
        streakDays: 3,
        lastActiveDate: '2026-12-05',
        totalSessions: 2,
        totalCodingAttempts: 1,
      },
      sessions,
      codingSubmissions,
      topicMastery,
      todayIso: '2026-12-05',
    });

    assert.equal(summary.overallMasteryPercent, 82);
    assert.equal(summary.averageAccuracyPercent, 63); // avg of 50% and 75%
    assert.equal(summary.codingPassedCount, 1);
    assert.equal(summary.streakDays, 3);
    assert.equal(summary.weakConcepts[0].id, 'boundary_includes_mid');
    assert.equal(
      formatMisconceptionLabel('boundary_includes_mid'),
      'Excluding mid via mid + 1 / mid - 1 to prevent infinite loops',
    );
    assert.ok(summary.recommendations.some((r) => r.target === 'visualizer'));
    assert.ok(summary.recommendations.some((r) => r.id.startsWith('rec-spaced-')));
  });
});

describe('Frontend Component & WCAG 2.2 AA Accessibility Rendering', () => {
  it('renders Navbar with primary nav landmark, Google Sign-In/Sign-Out states, and role="alert" error banner', () => {
    const guestHtml = renderToStaticMarkup(
      React.createElement(Navbar, {
        currentView: 'dashboard',
        searchQuery: '',
        onSearchChange: noop,
        onSearchSubmit: noop,
        userDisplayName: null,
        isSigningIn: false,
        authError: 'Sign-in popup was closed.',
        onSignIn: noop,
        onSignOut: noop,
        onDismissAuthError: noop,
        onNavigateSection: noop,
      }),
    );

    assert.match(guestHtml, /aria-label="Primary navigation"/);
    assert.match(guestHtml, />Sign In</);
    assert.match(guestHtml, /role="alert"/);
    assert.match(guestHtml, /aria-live="assertive"/);
    assert.match(guestHtml, /Sign-in popup was closed\./);

    const signedInHtml = renderToStaticMarkup(
      React.createElement(Navbar, {
        currentView: 'coding-lab',
        searchQuery: '',
        onSearchChange: noop,
        onSearchSubmit: noop,
        userDisplayName: 'Priya Sharma',
        isSigningIn: false,
        authError: null,
        onSignIn: noop,
        onSignOut: noop,
        onDismissAuthError: noop,
        onNavigateSection: noop,
      }),
    );

    assert.match(signedInHtml, />Priya</);
    assert.match(signedInHtml, />Sign Out</);
    assert.match(signedInHtml, /aria-current="page"/);
  });

  it('renders CurriculumExplorer with ARIA tablist, Concept Card details, and radiogroup Concept Checks', () => {
    const html = renderToStaticMarkup(
      React.createElement(CurriculumExplorer, {
        searchQuery: '',
        topicMastery: {},
        selectedTopicId: 'binary-search',
        onSelectTopicId: noop,
        onOpenVisualizer: noop,
        onOpenPractice: noop,
        onOpenCodingLab: noop,
        onCompleteConceptCheck: noop,
      }),
    );

    assert.match(html, /role="tablist"/);
    assert.match(html, /role="tab"/);
    assert.match(html, /aria-selected="true"/);
    assert.match(html, /Concept Card · Binary Search/);
    assert.match(html, /Core invariant:/);
    assert.match(html, /role="radiogroup"/);
    assert.match(html, /<fieldset/);
    assert.match(html, /<legend/);
    assert.match(html, /Check Understanding/);
  });

  it('renders LearnerAnalyticsPanel with semantic tables, accessible chart role="img", and guest CTA', () => {
    const analytics = buildLearnerAnalyticsSummary({
      profile: null,
      sessions: [
        {
          sessionId: 's1',
          userId: 'guest',
          subjectId: 'algorithms',
          topicId: 'binary-search',
          mode: 'full_trace',
          language: 'en',
          runNumber: 1,
          turnsUsed: 1,
          hintsUsed: 0,
          clarificationUsed: false,
          showSolutionUsed: false,
          assessmentLevel: 'Demonstrated Understanding',
          checkpointsMet: 4,
          checkpointsTotal: 4,
          detectedMisconceptionIds: [],
          correctedMisconceptionIds: [],
          status: 'completed',
          createdAtIso: '2026-12-05T12:00:00.000Z',
        },
      ],
      codingSubmissions: [],
      topicMastery: {},
      todayIso: '2026-12-05',
    });

    const html = renderToStaticMarkup(
      React.createElement(LearnerAnalyticsPanel, {
        isSignedIn: false,
        isSyncingData: false,
        analytics,
        sessions: [],
        codingSubmissions: [],
        onSignIn: noop,
        onOpenVisualizer: noop,
        onOpenPractice: noop,
        onOpenCodingLab: noop,
        onSelectTopic: noop,
      }),
    );

    assert.match(html, /Sign in with Google to save history/);
    assert.match(html, /<table/);
    assert.match(html, /scope="col"/);
    assert.match(html, /role="img"/);
    assert.match(html, /Checkpoint accuracy across last 1 sessions: 100%/);
    assert.match(html, /Start Practice Run/);
  });

  it('maps ErrorBoundary runtime and Firestore permission errors into safe user-facing alert copy', () => {
    const normalHtml = renderToStaticMarkup(
      React.createElement(
        ErrorBoundary,
        null,
        React.createElement('p', null, 'Workspace ready'),
      ),
    );
    assert.match(normalHtml, /Workspace ready/);

    const genericState = ErrorBoundary.getDerivedStateFromError(
      new Error('Unexpected render crash'),
    );
    assert.equal(genericState.hasError, true);
    assert.doesNotMatch(genericState.message, /Unexpected render crash/);

    const firestoreState = ErrorBoundary.getDerivedStateFromError(
      new Error('{"error":"PERMISSION_DENIED","operationType":"write"}'),
    );
    assert.equal(firestoreState.hasError, true);
    assert.match(firestoreState.message, /account permission check/i);
  });

  it('renders AuthModal with accessible dialog semantics, email/password tabs, Google fallback, and Guest Mode CTA', () => {
    const html = renderToStaticMarkup(
      React.createElement(AuthModal, {
        isOpen: true,
        supabaseAuthConfigured: false,
        isSigningIn: false,
        authError: null,
        infoMessage: null,
        onClose: noop,
        onSignInEmail: async () => false,
        onSignUpEmail: async () => ({ ok: false }),
        onSignInGoogle: async () => {},
        onClearError: noop,
      }),
    );

    assert.match(html, /role="dialog"/);
    assert.match(html, /aria-modal="true"/);
    assert.match(html, /role="tablist"/);
    assert.match(html, />Sign In</);
    assert.match(html, />Create Account</);
    assert.match(html, /Continue with Google/);
    assert.match(html, /Continue in Guest Mode/);
  });
});
