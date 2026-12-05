import type { PracticeModeId, WorkedSolution } from '../types/practice.ts';

export const BINARY_SEARCH_ARRAY: readonly number[] = [
  3, 8, 12, 17, 23, 31, 38, 42, 56,
];

export interface PracticeModeContextLine {
  label: string;
  value: string;
}

export interface PracticeModeConfig {
  id: PracticeModeId;
  code: string;
  shortLabel: string;
  category: 'official' | 'practice';
  title: string;
  subtitle: string;
  array: number[];
  target: number;
  prompt: string;
  checklist: readonly string[];
  placeholder: string;
  contextHeading?: string;
  contextLines?: readonly PracticeModeContextLine[];
  workedSolution: WorkedSolution;
}

export const OFFICIAL_WORKED_SOLUTION: WorkedSolution = {
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
  initialLow: 0,
  initialHigh: 8,
  iterations: [
    {
      iteration: 1,
      low: 0,
      high: 8,
      mid: 4,
      value: 23,
      comparison: '23 < 31 (target is greater)',
      update: 'low = mid + 1 = 5, high remains 8',
    },
    {
      iteration: 2,
      low: 5,
      high: 8,
      mid: 6,
      value: 38,
      comparison: '38 > 31 (target is smaller)',
      update: 'high = mid - 1 = 5, low remains 5',
    },
    {
      iteration: 3,
      low: 5,
      high: 5,
      mid: 5,
      value: 31,
      comparison: '31 == 31 (match found)',
      update: 'Target found at index 5',
    },
  ],
  finalIndex: 5,
  targetFound: true,
  middleElementsInspected: 3,
  timeComplexity: 'O(log n)',
  spaceComplexity: 'O(1)',
};

export const MISSING_TARGET_WORKED_SOLUTION: WorkedSolution = {
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 25,
  initialLow: 0,
  initialHigh: 8,
  iterations: [
    {
      iteration: 1,
      low: 0,
      high: 8,
      mid: 4,
      value: 23,
      comparison: '23 < 25 (target is greater)',
      update: 'low = mid + 1 = 5, high remains 8',
    },
    {
      iteration: 2,
      low: 5,
      high: 8,
      mid: 6,
      value: 38,
      comparison: '38 > 25 (target is smaller)',
      update: 'high = mid - 1 = 5, low remains 5',
    },
    {
      iteration: 3,
      low: 5,
      high: 5,
      mid: 5,
      value: 31,
      comparison: '31 > 25 (target is smaller)',
      update: 'high = mid - 1 = 4, low remains 5 -> low > high (loop terminates)',
    },
  ],
  finalIndex: null,
  targetFound: false,
  middleElementsInspected: 3,
  timeComplexity: 'O(log n)',
  spaceComplexity: 'O(1)',
  summaryNote:
    'Because low (5) becomes greater than high (4), the condition low <= high fails and Binary Search terminates, confirming that 25 is absent.',
};

export const PRACTICE_MODES: Record<PracticeModeId, PracticeModeConfig> = {
  full_trace: {
    id: 'full_trace',
    code: 'Official',
    shortLabel: 'Official Challenge',
    category: 'official',
    title: 'Full Binary Search Trace',
    subtitle: 'Official Binary Search practice problem',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    prompt: 'Explain how Binary Search locates the target.',
    checklist: [
      'Initial low and high values.',
      'Mid index and corresponding array element in every iteration.',
      'Boundary updates after each comparison.',
      'Final index.',
      'Number of middle elements inspected.',
    ],
    placeholder:
      'Start with the initial low and high indices, then walk through each mid calculation, array[mid] comparison, boundary update, final index, and total middle elements inspected...',
    workedSolution: OFFICIAL_WORKED_SOLUTION,
  },
  predict_next: {
    id: 'predict_next',
    code: 'Mode A',
    shortLabel: 'Predict Next Step',
    category: 'practice',
    title: 'Predict the Next Step',
    subtitle: 'Determine the next boundary update and midpoint from a live state',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    prompt:
      'Given the current Iteration 1 state below, explain what happens next: how should low or high update, why does that half get eliminated, and what is the next mid index and element?',
    checklist: [
      'Compare array[4] = 23 with target 31.',
      'State which boundary updates (low = mid + 1 = 5 while high stays 8).',
      'Explain why indices 0 through 4 can be eliminated.',
      'Calculate the next midpoint mid = floor((5 + 8) / 2) = 6 and identify array[6] = 38.',
    ],
    contextHeading: 'Current state · Iteration 1',
    contextLines: [
      { label: 'Active range', value: 'low = 0, high = 8' },
      { label: 'Current midpoint', value: 'mid = floor((0 + 8) / 2) = 4' },
      { label: 'Element inspected', value: 'array[4] = 23 vs target 31' },
    ],
    placeholder:
      'Explain how array[4] = 23 compares with 31, which boundary updates and to what index, and what the next mid index and element will be...',
    workedSolution: {
      ...OFFICIAL_WORKED_SOLUTION,
      summaryNote:
        'Because 23 < 31 in a sorted array, indices 0..4 are eliminated, low updates to mid + 1 = 5 (high stays 8), and the next midpoint is mid = floor((5 + 8) / 2) = 6 with array[6] = 38.',
    },
  },
  find_mistake: {
    id: 'find_mistake',
    code: 'Mode B',
    shortLabel: 'Find the Mistake',
    category: 'practice',
    title: 'Find the Mistake',
    subtitle: 'Spot and repair a single boundary error in a Binary Search trace',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    prompt:
      'Inspect the flawed student trace below for target 31. Identify the exact mistake, explain why it is wrong, and state the corrected boundary update and next midpoint.',
    checklist: [
      'Identify the mistake in Iteration 1: setting high = mid - 1 = 3 (searching the left half) when 23 < 31.',
      'Explain why 31 must be in the right half because the array is sorted.',
      'Give the correct update: low = mid + 1 = 5 while high remains 8.',
      'State the corrected next midpoint: mid = 6 with array[6] = 38.',
    ],
    contextHeading: 'Flawed trace to inspect (Target = 31)',
    contextLines: [
      { label: 'Start', value: 'low = 0, high = 8' },
      {
        label: 'Step 1',
        value: 'mid = floor((0 + 8) / 2) = 4, array[4] = 23',
      },
      {
        label: 'Step 2 (inspect)',
        value: 'Since 23 < 31, set high = mid - 1 = 3 (new range 0..3)',
      },
    ],
    placeholder:
      'Point out which step is wrong, explain why moving high to 3 is incorrect when 23 < 31, and show the corrected boundary update and next mid...',
    workedSolution: {
      ...OFFICIAL_WORKED_SOLUTION,
      summaryNote:
        'Mistake: Step 2 moved high = mid - 1 = 3 instead of low = mid + 1 = 5. Because 23 < 31 and the array is sorted, 31 can only appear to the right of index 4, so low becomes 5 (high remains 8) and the next midpoint is mid = 6 (array[6] = 38).',
    },
  },
  explain_reasoning: {
    id: 'explain_reasoning',
    code: 'Mode C',
    shortLabel: 'Explain Reasoning',
    category: 'practice',
    title: 'Explain Your Reasoning',
    subtitle: 'Articulate why Binary Search safely discards half of the range',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    prompt:
      'In your own words, explain why Binary Search can safely eliminate half of [3, 8, 12, 17, 23, 31, 38, 42, 56] after comparing a single middle element with 31.',
    checklist: [
      'Explain why the array must be sorted in ascending order.',
      'Explain what comparing array[mid] with 31 tells us about every element on the discarded side.',
      'Use an example from the array (such as array[4] = 23 < 31 eliminating indices 0..4).',
      'Explain why moving low = mid + 1 or high = mid - 1 excludes mid itself and avoids rechecking it.',
    ],
    placeholder:
      'Explain why sorted order guarantees that every value on one side of array[mid] can be ruled out immediately, using an example from [3, 8, 12, 17, 23, 31, 38, 42, 56]...',
    workedSolution: {
      ...OFFICIAL_WORKED_SOLUTION,
      summaryNote:
        'Because the array is sorted in ascending order, if array[mid] < 31 (like array[4] = 23 < 31), every element at or left of mid is also smaller than 31 and cannot match. Moving low = mid + 1 discards that entire half safely in one comparison.',
    },
  },
  missing_target: {
    id: 'missing_target',
    code: 'Mode D',
    shortLabel: 'Missing Target',
    category: 'practice',
    title: 'Missing Target Termination',
    subtitle: 'Trace an absent target in the supplied array until low > high',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 25,
    prompt:
      'Trace Binary Search on the supplied array [3, 8, 12, 17, 23, 31, 38, 42, 56] when searching for target 25, and explain how Binary Search knows the target is absent.',
    checklist: [
      'Start with low = 0 and high = 8.',
      'Trace all 3 midpoint checks: array[4] = 23 (< 25), array[6] = 38 (> 25), array[5] = 31 (> 25).',
      'Show the final boundary update high = mid - 1 = 4 while low = 5.',
      'Explain that low > high (low <= high is false) terminates the search and confirms 25 is absent.',
    ],
    placeholder:
      'Trace low, high, and mid for target 25, showing each comparison until low crosses high and explaining why the search terminates...',
    workedSolution: MISSING_TARGET_WORKED_SOLUTION,
  },
};

export const PRACTICE_MODE_ORDER: readonly PracticeModeId[] = [
  'full_trace',
  'predict_next',
  'find_mistake',
  'explain_reasoning',
  'missing_target',
];

export interface HalvingStage {
  step: number;
  remainingElements: number;
  pointersTracked: number;
  note: string;
}

export interface HalvingPreset {
  id: string;
  label: string;
  size: number;
  maxComparisons: number;
  stages: HalvingStage[];
}

export function buildHalvingStages(size: number): HalvingStage[] {
  const stages: HalvingStage[] = [
    {
      step: 0,
      remainingElements: size,
      pointersTracked: 3,
      note: `Start with all ${size} sorted elements active between low and high.`,
    },
  ];

  let remaining = size;
  let step = 1;
  while (remaining > 1) {
    const nextRemaining = Math.floor((remaining - 1) / 2);
    const worstCaseHalf = Math.floor(remaining / 2);
    remaining = Math.max(1, worstCaseHalf);
    stages.push({
      step,
      remainingElements: remaining,
      pointersTracked: 3,
      note:
        remaining === 1
          ? `Comparison ${step} narrows the active range down to 1 final candidate element.`
          : `Comparison ${step} checks the midpoint and discards roughly half (${nextRemaining + 1} or more elements eliminated), leaving at most ${remaining}.`,
    });
    step += 1;
  }

  return stages;
}

export const HALVING_PRESETS: readonly HalvingPreset[] = [
  {
    id: 'n9',
    label: 'n = 9 (Supplied array)',
    size: 9,
    maxComparisons: 4,
    stages: [
      {
        step: 0,
        remainingElements: 9,
        pointersTracked: 3,
        note: 'Initial range [0..8]: 9 active elements tracked by only low, high, and mid.',
      },
      {
        step: 1,
        remainingElements: 4,
        pointersTracked: 3,
        note: 'Iteration 1 inspects array[4] = 23 (< 31) and eliminates indices 0..4, leaving 4 elements [5..8].',
      },
      {
        step: 2,
        remainingElements: 1,
        pointersTracked: 3,
        note: 'Iteration 2 inspects array[6] = 38 (> 31) and eliminates indices 6..8, leaving 1 element [5..5].',
      },
      {
        step: 3,
        remainingElements: 1,
        pointersTracked: 3,
        note: 'Iteration 3 inspects array[5] = 31 == 31 and finds the target in 3 comparisons.',
      },
    ],
  },
  {
    id: 'n16',
    label: 'n = 16',
    size: 16,
    maxComparisons: 5,
    stages: buildHalvingStages(16),
  },
  {
    id: 'n64',
    label: 'n = 64',
    size: 64,
    maxComparisons: 7,
    stages: buildHalvingStages(64),
  },
  {
    id: 'n1024',
    label: 'n = 1,024',
    size: 1024,
    maxComparisons: 11,
    stages: buildHalvingStages(1024),
  },
];

export interface ComplexityCheckQuestion {
  id: string;
  question: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
}

export const COMPLEXITY_CHECK_QUESTIONS: readonly ComplexityCheckQuestion[] = [
  {
    id: 'time_halving',
    question:
      'Why is Binary Search time complexity O(log n) instead of checking every element one by one?',
    options: [
      'Each comparison eliminates half of the remaining search range.',
      'It only inspects the first and last indices of the array.',
      'It creates a smaller copy of the array on every step.',
    ],
    correctIndex: 0,
    explanation:
      'Because the array is sorted, each comparison with array[mid] discards half of the remaining candidates, so the number of steps grows logarithmically with n.',
  },
  {
    id: 'space_iterative',
    question:
      'Why does iterative Binary Search require only O(1) auxiliary space?',
    options: [
      'It deletes elements from the input array as it searches.',
      'It only maintains a fixed set of variables (low, high, and mid) regardless of array size.',
      'It stops after checking at most one element.',
    ],
    correctIndex: 1,
    explanation:
      'Iterative Binary Search updates low, high, and mid in place without copying subarrays or building recursion call frames, so extra memory stays constant: O(1).',
  },
  {
    id: 'scaling_double',
    question:
      'If the sorted array doubles in size from 64 elements to 128 elements, how many extra comparisons can Binary Search need in the worst case?',
    options: [
      '64 extra comparisons',
      'Double the comparisons',
      'At most 1 extra comparison',
    ],
    correctIndex: 2,
    explanation:
      'One comparison halves 128 elements down to 64, so doubling n adds at most 1 extra comparison—the defining property of O(log n).',
  },
];
