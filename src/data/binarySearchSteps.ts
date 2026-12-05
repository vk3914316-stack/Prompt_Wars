export interface BinarySearchStep {
  stepIndex: number;
  label: string;
  shortLabel: string;
  low: number;
  high: number;
  mid: number | null;
  midValue: number | null;
  nextLow: number;
  nextHigh: number;
  inspectedCount: number;
  isFound: boolean;
  midFormula: string;
  comparisonSummary: string;
  boundaryUpdate: string;
  explanation: string;
}

export const PRACTICE_ARRAY: readonly number[] = [
  3, 8, 12, 17, 23, 31, 38, 42, 56,
];

export const PRACTICE_TARGET = 31;

export const CONCEPT_CARD_COMPLEXITY = {
  timeComplexity: 'O(log n)',
  spaceComplexity: 'O(1)',
} as const;

/**
 * Generates the deterministic sequence of Binary Search states for the
 * supplied practice array [3, 8, 12, 17, 23, 31, 38, 42, 56] and target 31,
 * enforcing valid zero-based array bounds at every step.
 */
export function buildBinarySearchSteps(
  array: readonly number[],
  target: number,
): BinarySearchStep[] {
  const n = array.length;
  if (n === 0) {
    return [];
  }

  const steps: BinarySearchStep[] = [
    {
      stepIndex: 0,
      label: 'Initial state',
      shortLabel: 'Initial',
      low: 0,
      high: n - 1,
      mid: null,
      midValue: null,
      nextLow: 0,
      nextHigh: n - 1,
      inspectedCount: 0,
      isFound: false,
      midFormula: 'Not yet calculated',
      comparisonSummary: `Ready to search for ${target} across indices 0 to ${n - 1}.`,
      boundaryUpdate: `low = 0, high = ${n - 1}`,
      explanation: `We begin with the entire sorted array as the active search range from low = 0 to high = ${n - 1}. Click Next Step or Auto Play to inspect the first middle element.`,
    },
  ];

  let low = 0;
  let high = n - 1;
  let iteration = 0;

  while (low <= high && low >= 0 && high < n) {
    iteration += 1;
    const mid = Math.floor((low + high) / 2);
    const midValue = array[mid];
    const midFormula = `floor((${low} + ${high}) / 2) = ${mid}`;

    if (midValue === target) {
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration}`,
        shortLabel: `Step ${iteration}`,
        low,
        high,
        mid,
        midValue,
        nextLow: low,
        nextHigh: high,
        inspectedCount: iteration,
        isFound: true,
        midFormula,
        comparisonSummary: `array[${mid}] = ${midValue} matches target ${target}.`,
        boundaryUpdate: `Target found at index ${mid}.`,
        explanation: `The middle element is ${midValue}, which matches our target. We have found the element.`,
      });
      break;
    }

    if (midValue < target) {
      const nextLow = Math.min(mid + 1, n - 1);
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration}`,
        shortLabel: `Step ${iteration}`,
        low,
        high,
        mid,
        midValue,
        nextLow,
        nextHigh: high,
        inspectedCount: iteration,
        isFound: false,
        midFormula,
        comparisonSummary: `array[${mid}] = ${midValue} is smaller than target ${target}.`,
        boundaryUpdate: `low = mid + 1 = ${nextLow} · high remains ${high}`,
        explanation: `We check the middle element, ${midValue}. Since ${target} is greater than ${midValue}, we can eliminate the left portion and continue searching the right half.`,
      });
      low = mid + 1;
    } else {
      const nextHigh = Math.max(mid - 1, 0);
      steps.push({
        stepIndex: iteration,
        label: `Iteration ${iteration}`,
        shortLabel: `Step ${iteration}`,
        low,
        high,
        mid,
        midValue,
        nextLow: low,
        nextHigh,
        inspectedCount: iteration,
        isFound: false,
        midFormula,
        comparisonSummary: `array[${mid}] = ${midValue} is greater than target ${target}.`,
        boundaryUpdate: `high = mid - 1 = ${nextHigh} · low remains ${low}`,
        explanation: `We check ${midValue}. Since ${target} is smaller than ${midValue}, we eliminate the right portion and continue searching the left half.`,
      });
      high = mid - 1;
    }
  }

  return steps;
}

export const BINARY_SEARCH_STEPS: readonly BinarySearchStep[] =
  buildBinarySearchSteps(PRACTICE_ARRAY, PRACTICE_TARGET);
