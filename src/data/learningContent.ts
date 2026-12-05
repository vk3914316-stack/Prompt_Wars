export interface LearningModule {
  id: string;
  title: string;
  description: string;
  topic: string;
  level: string;
  learningMode: string;
  keywords: string[];
}

export interface DashboardModule {
  id: string;
  title: string;
  description: string;
  topic: string;
  difficulty: string;
  estimatedTime: string;
  status: string;
  keywords: string[];
}

export interface MethodologyStep {
  index: string;
  title: string;
  description: string;
}

export interface LearningObjective {
  index: string;
  text: string;
}

export interface JourneyStage {
  id: 'understand' | 'explore' | 'practice';
  index: string;
  title: string;
  description: string;
  focusSummary: string;
}

export interface SortedArrayCell {
  index: number;
  value: number;
  pointer?: 'low' | 'mid' | 'high';
}

export const LEARNING_MODULES: LearningModule[] = [
  {
    id: 'binary-search',
    title: 'Binary Search',
    description:
      'Explore how Binary Search efficiently finds an element in a sorted array through guided steps and interactive visual learning.',
    topic: 'Algorithms',
    level: 'Beginner',
    learningMode: 'Interactive',
    keywords: [
      'binary search',
      'algorithms',
      'searching algorithms',
      'sorted array',
      'beginner',
      'interactive',
      'search',
      'divide and conquer',
    ],
  },
];

export const DASHBOARD_BINARY_SEARCH_MODULE: DashboardModule = {
  id: 'binary-search',
  title: 'Binary Search',
  description:
    'Learn how to find an element in a sorted array by repeatedly narrowing the search range.',
  topic: 'Searching Algorithms',
  difficulty: 'Beginner',
  estimatedTime: '10–15 minutes',
  status: 'Not Started',
  keywords: [
    'binary search',
    'searching algorithms',
    'algorithms',
    'sorted array',
    'beginner',
    'low',
    'mid',
    'high',
    'search',
  ],
};

export const SORTED_ARRAY_PREVIEW: SortedArrayCell[] = [
  { index: 0, value: 4, pointer: 'low' },
  { index: 1, value: 11 },
  { index: 2, value: 18 },
  { index: 3, value: 25, pointer: 'mid' },
  { index: 4, value: 33 },
  { index: 5, value: 42 },
  { index: 6, value: 57, pointer: 'high' },
];

export const LEARNING_OBJECTIVES: LearningObjective[] = [
  {
    index: '01',
    text: 'Explain why Binary Search requires a sorted array.',
  },
  {
    index: '02',
    text: 'Trace low, high and mid boundaries through each iteration.',
  },
  {
    index: '03',
    text: "Identify the target's final index or determine that it is absent.",
  },
];

export const LEARNING_JOURNEY_STAGES: JourneyStage[] = [
  {
    id: 'understand',
    index: '01',
    title: 'Understand',
    description: 'Learn the core concept.',
    focusSummary:
      'Starting point — build intuition for why sorted order lets you discard half of the remaining elements on every comparison.',
  },
  {
    id: 'explore',
    index: '02',
    title: 'Explore',
    description: 'Follow how the search range changes.',
    focusSummary:
      'Stage 2 — observe how low, mid, and high boundaries contract step by step until the search space converges.',
  },
  {
    id: 'practice',
    index: '03',
    title: 'Practice',
    description: 'Test your understanding with guided questions.',
    focusSummary:
      'Stage 3 — apply the boundary updates yourself and reason through edge cases with structured guidance.',
  },
];

export const HOW_IT_WORKS_STEPS: MethodologyStep[] = [
  {
    index: '01',
    title: 'Understand',
    description: 'Explore the concept.',
  },
  {
    index: '02',
    title: 'Practice',
    description: 'Attempt a problem yourself.',
  },
  {
    index: '03',
    title: 'Learn',
    description: 'Receive intelligent guidance and feedback.',
  },
];
