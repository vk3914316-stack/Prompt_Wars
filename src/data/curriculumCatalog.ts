export type SubjectId = 'algorithms' | 'data-structures' | 'complexity';

export interface CurriculumConceptCheck {
  id: string;
  question: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
  misconceptionTag: string;
}

export interface CurriculumConceptCard {
  coreInvariant: string;
  prerequisite: string;
  timeComplexity: string;
  spaceComplexity: string;
  mentalModelSteps: readonly string[];
  commonPitfalls: readonly string[];
  traceExample: {
    label: string;
    input: string;
    steps: readonly string[];
  };
}

export interface CurriculumTopic {
  id: string;
  subjectId: SubjectId;
  subjectLabel: string;
  moduleNumber: string;
  title: string;
  summary: string;
  difficulty: 'Beginner' | 'Intermediate';
  estimatedTime: string;
  hasInteractiveVisualizer: boolean;
  hasAiTutorWorkspace: boolean;
  hasCodingLab: boolean;
  learningObjectives: readonly string[];
  keywords: readonly string[];
  conceptCard: CurriculumConceptCard;
  conceptChecks: readonly CurriculumConceptCheck[];
}

export interface CurriculumSubject {
  id: SubjectId;
  title: string;
  description: string;
}

export const CURRICULUM_SUBJECTS: readonly CurriculumSubject[] = [
  {
    id: 'algorithms',
    title: 'Algorithms & Problem Solving',
    description:
      'Build step-by-step intuition for narrowing search spaces, scanning windows, and reasoning through invariants.',
  },
  {
    id: 'data-structures',
    title: 'Data Structures',
    description:
      'Understand how memory layout, indexing rules, and LIFO ordering govern algorithm design.',
  },
  {
    id: 'complexity',
    title: 'Algorithmic Complexity',
    description:
      'Analyze how comparison counts scale as input sizes double and why halving yields logarithmic time.',
  },
];

export const CURRICULUM_TOPICS: readonly CurriculumTopic[] = [
  {
    id: 'binary-search',
    subjectId: 'algorithms',
    subjectLabel: 'Algorithms',
    moduleNumber: 'Module 01',
    title: 'Binary Search',
    summary:
      'Learn how to find an element in a sorted array by repeatedly inspecting the midpoint and eliminating half of the remaining search range.',
    difficulty: 'Beginner',
    estimatedTime: '10–15 minutes',
    hasInteractiveVisualizer: true,
    hasAiTutorWorkspace: true,
    hasCodingLab: true,
    learningObjectives: [
      'Explain why Binary Search requires a sorted array.',
      'Trace low, high, and mid boundaries through each iteration.',
      "Identify the target's final index or determine that it is absent.",
    ],
    keywords: [
      'binary search',
      'algorithms',
      'searching',
      'sorted array',
      'low',
      'mid',
      'high',
      'logarithmic',
    ],
    conceptCard: {
      coreInvariant:
        'If target exists in the sorted array, it must lie inside the inclusive zero-based interval [low, high].',
      prerequisite: 'Array must be sorted in ascending (or known monotonic) order.',
      timeComplexity: 'O(log n)',
      spaceComplexity: 'O(1) iterative',
      mentalModelSteps: [
        'Initialize low = 0 and high = arr.length - 1.',
        'While low <= high, compute integer midpoint mid = low + floor((high - low) / 2).',
        'If arr[mid] == target, return mid immediately.',
        'If arr[mid] < target, discard the left half including mid by setting low = mid + 1.',
        'If arr[mid] > target, discard the right half including mid by setting high = mid - 1.',
      ],
      commonPitfalls: [
        'Using while (low < high) skips checking the final single element when low == high.',
        'Updating low = mid or high = mid instead of mid + 1 / mid - 1 causes infinite loops.',
        'Confusing an element value (31) with its zero-based index (5).',
      ],
      traceExample: {
        label: 'Official Problem: [3, 8, 12, 17, 23, 31, 38, 42, 56], target = 31',
        input: 'n = 9, low = 0, high = 8',
        steps: [
          'Iter 1: mid = 4, arr[4] = 23 < 31 -> low = 5, high = 8',
          'Iter 2: mid = 6, arr[6] = 38 > 31 -> low = 5, high = 5',
          'Iter 3: mid = 5, arr[5] = 31 == 31 -> found at index 5 (3 inspected)',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'bs-check-1',
        question:
          'Why must the array be sorted before running Binary Search?',
        options: [
          'Sorting guarantees that comparing arr[mid] with target lets us safely discard one entire half.',
          'Sorting makes calculating (low + high) / 2 faster on the CPU.',
          'Binary Search only works when array values increase by 1 each step.',
        ],
        correctIndex: 0,
        explanation:
          'Sorted order ensures every value left of mid is <= arr[mid] and every value right of mid is >= arr[mid], justifying halving the range.',
        misconceptionTag: 'sorted_array_prerequisite',
      },
      {
        id: 'bs-check-2',
        question:
          'When arr[mid] < target, why do we update low = mid + 1 instead of low = mid?',
        options: [
          'Because mid was already compared and is strictly smaller than target; keeping mid risks an infinite loop.',
          'Because Binary Search skips every odd index automatically.',
          'Because high must always equal low + 1.',
        ],
        correctIndex: 0,
        explanation:
          'Excluding mid guarantees the search interval [low, high] strictly shrinks on every iteration, preventing infinite loops.',
        misconceptionTag: 'mid_boundary_exclusion',
      },
      {
        id: 'bs-check-3',
        question:
          'What condition confirms that a target is absent from the sorted array?',
        options: [
          'When low becomes greater than high (the inclusive search range is empty).',
          'When mid equals 0 on the first iteration.',
          'When arr[mid] is smaller than target twice in a row.',
        ],
        correctIndex: 0,
        explanation:
          'Once low > high, zero candidate indices remain in [low, high], proving the target is not in the array and returning -1.',
        misconceptionTag: 'absent_target_termination',
      },
    ],
  },
  {
    id: 'two-pointers',
    subjectId: 'algorithms',
    subjectLabel: 'Algorithms',
    moduleNumber: 'Module 02',
    title: 'Two Pointers Technique',
    summary:
      'Use two coordinated indices moving across a sorted sequence to find pairs or partition elements in O(n) time without nested loops.',
    difficulty: 'Beginner',
    estimatedTime: '10 minutes',
    hasInteractiveVisualizer: false,
    hasAiTutorWorkspace: false,
    hasCodingLab: false,
    learningObjectives: [
      'Explain how sorted order lets left and right pointers narrow toward a target sum.',
      'Choose which pointer to move based on whether the current sum is too small or too large.',
      'Compare O(n) two-pointer traversal against O(n^2) brute-force pairs.',
    ],
    keywords: ['two pointers', 'sorted array', 'pair sum', 'linear', 'algorithms'],
    conceptCard: {
      coreInvariant:
        'Every pair outside the current [left, right] window has already been proven either too small or too large.',
      prerequisite: 'Sorted input for opposing-end pair search.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1)',
      mentalModelSteps: [
        'Place left = 0 at the smallest element and right = n - 1 at the largest element.',
        'Compute sum = arr[left] + arr[right] while left < right.',
        'If sum == target, return the pair of indices.',
        'If sum < target, increment left to increase the sum.',
        'If sum > target, decrement right to decrease the sum.',
      ],
      commonPitfalls: [
        'Using left <= right when distinct elements are required (allows pairing an element with itself).',
        'Moving both pointers at once when only one direction is ruled out.',
      ],
      traceExample: {
        label: 'Sorted Pair Sum: [2, 5, 9, 14, 21], target = 19',
        input: 'left = 0 (2), right = 4 (21)',
        steps: [
          'Step 1: 2 + 21 = 23 > 19 -> decrement right to 3',
          'Step 2: 2 + 14 = 16 < 19 -> increment left to 1',
          'Step 3: 5 + 14 = 19 == 19 -> pair found at indices (1, 3)',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'tp-check-1',
        question:
          'In sorted opposing two-pointers for pair sum, what should happen when arr[left] + arr[right] > target?',
        options: [
          'Decrement right by 1 to make the sum smaller.',
          'Increment left by 1 to make the sum smaller.',
          'Reset both pointers back to 0.',
        ],
        correctIndex: 0,
        explanation:
          'Because the array is sorted ascending, moving right leftward decreases the larger addend and lowers the total sum.',
        misconceptionTag: 'pointer_direction',
      },
      {
        id: 'tp-check-2',
        question:
          'Why is the loop condition while (left < right) instead of while (left <= right) for two distinct elements?',
        options: [
          'When left == right, both pointers refer to the same element instead of a distinct pair.',
          'Because arr[right] is always out of bounds.',
          'Because two pointers can only visit half of the array.',
        ],
        correctIndex: 0,
        explanation:
          'Strict inequality left < right ensures two distinct indices are combined.',
        misconceptionTag: 'distinct_index_condition',
      },
      {
        id: 'tp-check-3',
        question: 'What is the time complexity of the opposing two-pointers scan?',
        options: [
          'O(n), because each step moves left right or right left by 1 until they meet.',
          'O(n^2), because two variables are tracked.',
          'O(log n), because it halves the array every step.',
        ],
        correctIndex: 0,
        explanation:
          'The distance (right - left) shrinks by 1 on every iteration, so at most n - 1 comparisons occur.',
        misconceptionTag: 'linear_pointer_complexity',
      },
    ],
  },
  {
    id: 'sliding-window',
    subjectId: 'algorithms',
    subjectLabel: 'Algorithms',
    moduleNumber: 'Module 03',
    title: 'Sliding Window Pattern',
    summary:
      'Maintain a running aggregate over a contiguous subarray by adding the entering element and subtracting the leaving element in O(1) per shift.',
    difficulty: 'Intermediate',
    estimatedTime: '12 minutes',
    hasInteractiveVisualizer: false,
    hasAiTutorWorkspace: false,
    hasCodingLab: false,
    learningObjectives: [
      'Identify when a contiguous subarray problem can reuse previous window work.',
      'Update a fixed-size window sum in O(1) instead of recomputing all k elements.',
      'Track start and end window boundaries without off-by-one errors.',
    ],
    keywords: ['sliding window', 'subarray', 'contiguous', 'algorithms', 'intermediate'],
    conceptCard: {
      coreInvariant:
        'windowSum always equals the exact sum of the current contiguous range [start .. end].',
      prerequisite: 'Contiguous range query or constraint over arrays or strings.',
      timeComplexity: 'O(n)',
      spaceComplexity: 'O(1) for fixed-sum windows',
      mentalModelSteps: [
        'Compute the initial sum of the first k elements [0 .. k - 1].',
        'Slide the window right by 1 index at a time for end = k .. n - 1.',
        'Add arr[end] (entering) and subtract arr[end - k] (leaving).',
        'Update the best answer seen so far after each slide.',
      ],
      commonPitfalls: [
        'Subtracting arr[end - k + 1] instead of arr[end - k] causes an off-by-one error.',
        'Applying sliding window to non-contiguous subsequences where order/gaps differ.',
      ],
      traceExample: {
        label: 'Max sum of k = 3 contiguous elements in [4, 2, 7, 1, 9]',
        input: 'k = 3',
        steps: [
          'Window [4, 2, 7]: sum = 13 (best = 13)',
          'Slide -> +1 -4: [2, 7, 1], sum = 10 (best = 13)',
          'Slide -> +9 -2: [7, 1, 9], sum = 17 (best = 17)',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'sw-check-1',
        question:
          'When sliding a fixed window of size k from ending index (end - 1) to end, which element leaves the window?',
        options: ['arr[end - k]', 'arr[end - 1]', 'arr[k]'],
        correctIndex: 0,
        explanation:
          'A window of length k ending at index end covers [end - k + 1 .. end], so the element just dropped is arr[end - k].',
        misconceptionTag: 'window_eviction_index',
      },
      {
        id: 'sw-check-2',
        question: 'Why does Sliding Window improve over recomputing every k-element sum from scratch?',
        options: [
          'It reuses the overlap of (k - 1) elements, cutting O(n * k) work down to O(n).',
          'It sorts the array automatically in O(1) time.',
          'It only checks the first and last elements of the array.',
        ],
        correctIndex: 0,
        explanation:
          'Each element enters the window once and leaves once, yielding linear O(n) total operations.',
        misconceptionTag: 'window_reuse_efficiency',
      },
      {
        id: 'sw-check-3',
        question: 'Which problem best fits the Sliding Window pattern?',
        options: [
          'Finding the maximum sum of any 4 contiguous daily readings.',
          'Finding whether a single value exists in a sorted array.',
          'Reversing a linked list in place.',
        ],
        correctIndex: 0,
        explanation:
          'Sliding Window targets contiguous subarrays or substrings with incremental window updates.',
        misconceptionTag: 'window_problem_fit',
      },
    ],
  },
  {
    id: 'arrays-indexing',
    subjectId: 'data-structures',
    subjectLabel: 'Data Structures',
    moduleNumber: 'Module 04',
    title: 'Arrays & Zero-Based Indexing',
    summary:
      'Master contiguous memory indexing, valid boundary ranges [0, n - 1], and why index vs. value clarity prevents off-by-one bugs.',
    difficulty: 'Beginner',
    estimatedTime: '8 minutes',
    hasInteractiveVisualizer: false,
    hasAiTutorWorkspace: false,
    hasCodingLab: false,
    learningObjectives: [
      'Distinguish clearly between a zero-based index and the value stored at that index.',
      'Calculate the last valid index of an n-element array as n - 1.',
      'Explain why random array access arr[i] runs in O(1) time.',
    ],
    keywords: ['arrays', 'indexing', 'zero-based', 'off-by-one', 'data structures'],
    conceptCard: {
      coreInvariant:
        'An array of length n has valid indices 0, 1, ..., n - 1; accessing index n is always out of bounds.',
      prerequisite: 'Foundational programming concept.',
      timeComplexity: 'O(1) indexed access',
      spaceComplexity: 'O(n) contiguous storage',
      mentalModelSteps: [
        'Index 0 represents an offset of 0 elements from the start of the array.',
        'Length counts total elements; the final valid index is always length - 1.',
        'Always verify 0 <= i < length before reading arr[i].',
      ],
      commonPitfalls: [
        'Initializing high = arr.length instead of arr.length - 1.',
        'Reporting the element value (e.g., 31) when a question asks for the index (5).',
      ],
      traceExample: {
        label: 'Array [3, 8, 12, 17, 23, 31, 38, 42, 56]',
        input: 'length = 9',
        steps: [
          'First element: index 0 -> value 3',
          'Middle element: index 4 -> value 23',
          'Last element: index 8 (9 - 1) -> value 56',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'arr-check-1',
        question: 'If an array has 9 elements, what is the index of its last element in zero-based indexing?',
        options: ['8', '9', '7'],
        correctIndex: 0,
        explanation: 'Indices run from 0 through n - 1, so a 9-element array ends at index 8.',
        misconceptionTag: 'last_index_off_by_one',
      },
      {
        id: 'arr-check-2',
        question: 'Why does accessing arr[5] take O(1) constant time?',
        options: [
          'Because elements sit in contiguous memory, so address = base + 5 * elementSize is computed directly.',
          'Because the computer caches index 5 specifically.',
          'Because arrays are always sorted.',
        ],
        correctIndex: 0,
        explanation:
          'Contiguous storage allows direct offset arithmetic without walking prior elements.',
        misconceptionTag: 'random_access_memory',
      },
      {
        id: 'arr-check-3',
        question: 'In [3, 8, 12, 17, 23, 31], what is the difference between 5 and 31?',
        options: [
          '5 is the zero-based index (position); 31 is the value stored at arr[5].',
          '31 is the index and 5 is the value.',
          'Both represent the length of the array.',
        ],
        correctIndex: 0,
        explanation:
          'Separating position (index) from stored data (value) is essential for accurate algorithm tracing.',
        misconceptionTag: 'index_vs_value',
      },
    ],
  },
  {
    id: 'stacks-lifo',
    subjectId: 'data-structures',
    subjectLabel: 'Data Structures',
    moduleNumber: 'Module 05',
    title: 'Stacks & LIFO Ordering',
    summary:
      'Explore Last-In, First-Out data access used in function call stacks, undo histories, and balanced bracket verification.',
    difficulty: 'Beginner',
    estimatedTime: '10 minutes',
    hasInteractiveVisualizer: false,
    hasAiTutorWorkspace: false,
    hasCodingLab: false,
    learningObjectives: [
      'Trace push, pop, and peek operations under Last-In, First-Out (LIFO) rules.',
      'Explain how a stack matches nested opening and closing delimiters.',
      'Guard against underflow when popping from an empty stack.',
    ],
    keywords: ['stack', 'lifo', 'push', 'pop', 'brackets', 'data structures'],
    conceptCard: {
      coreInvariant:
        'Only the most recently pushed element sits on top and is removed next (LIFO).',
      prerequisite: 'Basic arrays or linked lists.',
      timeComplexity: 'O(1) push, pop, peek',
      spaceComplexity: 'O(n)',
      mentalModelSteps: [
        'Push adds a new item onto the top of the stack.',
        'Peek inspects the top item without removing it.',
        'Pop removes and returns the top item after checking the stack is non-empty.',
      ],
      commonPitfalls: [
        'Calling pop() on an empty stack without checking isEmpty() first.',
        'Forgetting to verify the stack is empty at the end of a balanced-bracket scan.',
      ],
      traceExample: {
        label: 'Checking balanced brackets "([{}])"',
        input: 'Start with empty stack []',
        steps: [
          'Push "(", "[", "{" -> stack = ["(", "[", "{"]',
          'See "}" -> matches top "{" -> pop -> ["(", "["]',
          'See "]" -> matches "[" -> pop; see ")" -> matches "(" -> pop -> empty (valid)',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'st-check-1',
        question: 'If you push 10, then 20, then 30 onto a stack, what does the first pop() return?',
        options: ['30', '10', '20'],
        correctIndex: 0,
        explanation: 'Stacks follow Last-In, First-Out (LIFO), so the last item pushed (30) is popped first.',
        misconceptionTag: 'lifo_order',
      },
      {
        id: 'st-check-2',
        question: 'When checking balanced parentheses, what does a non-empty stack at the end of the string indicate?',
        options: [
          'At least one opening bracket was never closed.',
          'Every bracket matched cleanly.',
          'There were too many closing brackets.',
        ],
        correctIndex: 0,
        explanation: 'Unmatched opening brackets remain on the stack after scanning finishes.',
        misconceptionTag: 'stack_end_empty_check',
      },
      {
        id: 'st-check-3',
        question: 'What is the time complexity of push and pop on a stack?',
        options: ['O(1)', 'O(log n)', 'O(n)'],
        correctIndex: 0,
        explanation: 'Both operations touch only the top pointer in constant time.',
        misconceptionTag: 'stack_complexity',
      },
    ],
  },
  {
    id: 'logarithmic-complexity',
    subjectId: 'complexity',
    subjectLabel: 'Complexity',
    moduleNumber: 'Module 06',
    title: 'Big-O & Logarithmic Growth',
    summary:
      'See why halving a problem each step yields O(log n) worst-case work and how it dramatically outperforms linear O(n) scanning at scale.',
    difficulty: 'Beginner',
    estimatedTime: '8 minutes',
    hasInteractiveVisualizer: false,
    hasAiTutorWorkspace: false,
    hasCodingLab: false,
    learningObjectives: [
      'Compute how many halving steps reduce an array of size n to 1.',
      'Contrast O(1), O(log n), and O(n) growth on large datasets.',
      'Explain why doubling n adds only 1 extra Binary Search comparison.',
    ],
    keywords: ['big-o', 'logarithmic', 'complexity', 'o(log n)', 'o(n)', 'scaling'],
    conceptCard: {
      coreInvariant:
        'Each step divides the remaining candidates by 2, so after k steps at most n / 2^k candidates remain.',
      prerequisite: 'Basic understanding of powers of 2.',
      timeComplexity: 'O(log2 n) steps to halve n down to 1',
      spaceComplexity: 'O(1) analysis metric',
      mentalModelSteps: [
        'Linear search inspects up to n elements in the worst case.',
        'Binary Search cuts n -> n/2 -> n/4 -> ... -> 1.',
        'For n = 1,024, linear search may need 1,024 checks while Binary Search needs at most 11.',
      ],
      commonPitfalls: [
        'Assuming doubling input size doubles the number of Binary Search iterations (it adds only +1).',
        'Confusing worst-case O(log n) with best-case O(1) when target is at the first midpoint.',
      ],
      traceExample: {
        label: 'Worst-case comparison scaling',
        input: 'Doubling n repeatedly',
        steps: [
          'n = 8 -> at most 4 checks',
          'n = 16 -> at most 5 checks (+1 check when n doubles)',
          'n = 1,000,000 -> at most 20 checks',
        ],
      },
    },
    conceptChecks: [
      {
        id: 'cx-check-1',
        question: 'If a sorted array doubles in length from 1,000 to 2,000 elements, how many additional Binary Search comparisons are needed in the worst case?',
        options: ['At most 1 additional comparison.', 'Twice as many comparisons.', '1,000 additional comparisons.'],
        correctIndex: 0,
        explanation: 'One comparison immediately cuts 2,000 elements down to 1,000, so doubling n adds only 1 step.',
        misconceptionTag: 'doubling_adds_one',
      },
      {
        id: 'cx-check-2',
        question: 'What is the best-case time complexity of Binary Search?',
        options: [
          'O(1), when the target is located at the very first midpoint.',
          'O(log n), because it must always run log n iterations.',
          'O(n), because it must read the whole array first.',
        ],
        correctIndex: 0,
        explanation: 'If arr[mid] == target on Iteration 1, Binary Search returns immediately after 1 comparison.',
        misconceptionTag: 'best_vs_worst_case',
      },
      {
        id: 'cx-check-3',
        question: 'Why does iterative Binary Search use O(1) auxiliary space?',
        options: [
          'It uses only a fixed number of scalar variables (low, high, mid) regardless of array size n.',
          'It copies half the array into a new list on each iteration.',
          'It deletes elements from the input array as it searches.',
        ],
        correctIndex: 0,
        explanation: 'Iterative Binary Search mutates index variables in place without extra arrays or recursion frames.',
        misconceptionTag: 'iterative_space_complexity',
      },
    ],
  },
];

export function getTopicById(topicId: string): CurriculumTopic | undefined {
  return CURRICULUM_TOPICS.find((topic) => topic.id === topicId);
}

export function getCurriculumCatalogPage(params: {
  subject?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): {
  subjects: readonly CurriculumSubject[];
  items: CurriculumTopic[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
} {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(params.limit ?? 10)));
  const safeOffset = Math.max(0, Math.floor(params.offset ?? 0));
  const normalizedSubject = (params.subject ?? '').trim().toLowerCase();
  const normalizedSearch = (params.search ?? '').trim().toLowerCase();

  const filtered = CURRICULUM_TOPICS.filter((topic) => {
    if (
      normalizedSubject &&
      normalizedSubject !== 'all' &&
      topic.subjectId !== normalizedSubject
    ) {
      return false;
    }
    if (!normalizedSearch) {
      return true;
    }
    const haystack = [
      topic.title,
      topic.summary,
      topic.subjectLabel,
      topic.difficulty,
      ...topic.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const items = filtered.slice(safeOffset, safeOffset + safeLimit);
  return {
    subjects: CURRICULUM_SUBJECTS,
    items,
    total: filtered.length,
    limit: safeLimit,
    offset: safeOffset,
    hasMore: safeOffset + items.length < filtered.length,
  };
}
