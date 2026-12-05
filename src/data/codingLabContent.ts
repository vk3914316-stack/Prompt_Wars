import type { CodingLabMode, CodingLanguage } from '../types/codingLab.ts';

export const JAVA_STARTER_CODE = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        // TODO: Initialize low and high

        // TODO: Implement the Binary Search loop

        // TODO: Return the target index or -1

        return -1;
    }
}`;

export const PYTHON_STARTER_CODE = `def binary_search(arr, target):
    # TODO: Initialize low and high

    # TODO: Implement the Binary Search loop

    # TODO: Return the target index or -1

    return -1`;

/**
 * Deliberately buggy implementations for Debug Mode (Prompt 10 §7C):
 * Contains classic Binary Search logic bugs (wrong loop condition low < high
 * and updating low = mid instead of mid + 1) so learners can spot and fix them.
 */
export const JAVA_DEBUG_CODE = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;

        while (low < high) {
            int mid = (low + high) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid;
            } else {
                high = mid - 1;
            }
        }

        return -1;
    }
}`;

export const PYTHON_DEBUG_CODE = `def binary_search(arr, target):
    low = 0
    high = len(arr) - 1

    while low < high:
        mid = (low + high) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid
        else:
            high = mid - 1

    return -1`;

export function getStarterCode(
  language: CodingLanguage,
  mode: CodingLabMode,
): string {
  if (mode === 'debug') {
    return language === 'java' ? JAVA_DEBUG_CODE : PYTHON_DEBUG_CODE;
  }
  return language === 'java' ? JAVA_STARTER_CODE : PYTHON_STARTER_CODE;
}

export interface CodingLabTestCaseDefinition {
  id: string;
  name: string;
  array: number[];
  target: number;
  expected: number;
  isHidden: boolean;
}

export const CODING_LAB_TEST_CASES: readonly CodingLabTestCaseDefinition[] = [
  {
    id: 'test-1',
    name: 'Official problem · Target 31',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 31,
    expected: 5,
    isHidden: false,
  },
  {
    id: 'test-2',
    name: 'Left boundary · First element (3)',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 3,
    expected: 0,
    isHidden: false,
  },
  {
    id: 'test-3',
    name: 'Right boundary · Last element (56)',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 56,
    expected: 8,
    isHidden: false,
  },
  {
    id: 'test-4',
    name: 'Absent target · Target 25',
    array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
    target: 25,
    expected: -1,
    isHidden: false,
  },
  {
    id: 'test-5',
    name: 'Single-element array · Found',
    array: [12],
    target: 12,
    expected: 0,
    isHidden: true,
  },
  {
    id: 'test-6',
    name: 'Single-element array · Absent',
    array: [12],
    target: 8,
    expected: -1,
    isHidden: true,
  },
];

export interface CodingLabModeInfo {
  id: CodingLabMode;
  code: string;
  label: string;
  summary: string;
  guidanceSteps: readonly string[];
}

export const CODING_LAB_MODES: Record<CodingLabMode, CodingLabModeInfo> = {
  guided: {
    id: 'guided',
    code: 'Mode A',
    label: 'Guided Mode',
    summary:
      'Step-by-step conceptual guidance with progressive hints while you write the Binary Search implementation yourself.',
    guidanceSteps: [
      'Initialize low to 0 and high to the last zero-based index (arr.length - 1 in Java, len(arr) - 1 in Python).',
      'Loop while low <= high so even a single remaining element is checked.',
      'Calculate integer midpoint mid = low + (high - low) / 2 (or (low + high) / 2 in Java, (low + high) // 2 in Python).',
      'Compare arr[mid] with target: return mid on a match, set low = mid + 1 if arr[mid] < target, or set high = mid - 1 if arr[mid] > target.',
    ],
  },
  independent: {
    id: 'independent',
    code: 'Mode B',
    label: 'Independent Mode',
    summary:
      'Minimal scaffolding. Implement iterative Binary Search from the starter template and test against the deterministic suite.',
    guidanceSteps: [
      'Return the zero-based index of target in the sorted array, or -1 if absent.',
    ],
  },
  debug: {
    id: 'debug',
    code: 'Mode C',
    label: 'Debug Mode',
    summary:
      'Inspect a flawed Binary Search implementation containing subtle loop and boundary bugs. Run tests to expose the failures, identify the logic errors, and repair them.',
    guidanceSteps: [
      'Hint 1: Watch what happens when the target is at the final single element (low == high) or on single-element arrays.',
      'Hint 2: Check what happens to low when arr[mid] < target—does keeping low = mid exclude the midpoint you already checked?',
    ],
  },
};

export const CODING_LAB_MODE_ORDER: readonly CodingLabMode[] = [
  'guided',
  'independent',
  'debug',
];
