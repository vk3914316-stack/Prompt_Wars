-- LearnMate AI — Migration 0002: Idempotent Multi-Subject Curriculum Seed
-- Seeds 3 subjects, 6 modules, and 6 structured Concept Cards (Binary Search flagship).

INSERT INTO public.subjects (slug, title, description, sort_order)
VALUES
  ('algorithms', 'Algorithms & Problem Solving', 'Divide-and-conquer search, pointer invariants, and window optimization techniques.', 1),
  ('data-structures', 'Data Structures', 'Foundational memory layouts and access ordering rules that power efficient algorithms.', 2),
  ('complexity', 'Algorithmic Complexity', 'Reasoning about growth rates, halving bounds, and time-space tradeoffs.', 3)
ON CONFLICT (slug) DO UPDATE
SET title = EXCLUDED.title,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order;

INSERT INTO public.modules (
  subject_id, slug, module_number, title, summary, difficulty,
  estimated_minutes, has_visualizer, has_tutor, has_coding_lab,
  learning_objectives, keywords, sort_order
)
VALUES
  (
    (SELECT id FROM public.subjects WHERE slug = 'algorithms'),
    'binary-search', 'Module 01', 'Binary Search',
    'Learn how Binary Search locates a target in a sorted array by halving the search interval on every comparison.',
    'Beginner', 15, TRUE, TRUE, TRUE,
    '["Explain why a sorted array is required before running Binary Search.","Compute mid = floor((low + high) / 2) and inspect array[mid] using zero-based indices.","Update low = mid + 1 or high = mid - 1 to exclude the inspected midpoint and avoid infinite loops."]'::jsonb,
    ARRAY['binary search', 'sorted array', 'midpoint', 'logarithmic', 'divide and conquer'],
    1
  ),
  (
    (SELECT id FROM public.subjects WHERE slug = 'algorithms'),
    'two-pointers', 'Module 02', 'Two Pointers on Sorted Arrays',
    'Use opposing left and right indices on a sorted sequence to find target pairs in linear time without nested loops.',
    'Beginner', 12, FALSE, FALSE, FALSE,
    '["Maintain left and right boundary pointers that converge monotonically.","Explain why moving left++ increases the pair sum and right-- decreases it on a sorted array."]'::jsonb,
    ARRAY['two pointers', 'sorted array', 'pair sum', 'linear time'],
    2
  ),
  (
    (SELECT id FROM public.subjects WHERE slug = 'algorithms'),
    'sliding-window', 'Module 03', 'Fixed-Size Sliding Window',
    'Update a running window aggregate in O(1) per step instead of recomputing every subarray from scratch.',
    'Intermediate', 15, FALSE, FALSE, FALSE,
    '["Identify overlapping work across adjacent fixed-length subarrays.","Update window sum by adding the entering element and subtracting the leaving element."]'::jsonb,
    ARRAY['sliding window', 'subarray', 'running sum', 'optimization'],
    3
  ),
  (
    (SELECT id FROM public.subjects WHERE slug = 'data-structures'),
    'arrays-indexing', 'Module 04', 'Arrays & Zero-Based Indexing',
    'Master contiguous memory indexing, valid boundary ranges [0, n - 1], and off-by-one error prevention.',
    'Beginner', 10, FALSE, FALSE, FALSE,
    '["Distinguish an array index from the element value stored at that index.","Verify valid index bounds 0 <= i <= arr.length - 1."]'::jsonb,
    ARRAY['arrays', 'zero-based index', 'bounds', 'off-by-one'],
    4
  ),
  (
    (SELECT id FROM public.subjects WHERE slug = 'data-structures'),
    'stacks-lifo', 'Module 05', 'Stacks & LIFO Ordering',
    'Explore Last-In, First-Out data access used in function call stacks, undo histories, and balanced bracket verification.',
    'Beginner', 10, FALSE, FALSE, FALSE,
    '["Trace push, pop, and peek operations under Last-In, First-Out (LIFO) rules.","Guard against underflow when popping from an empty stack."]'::jsonb,
    ARRAY['stack', 'lifo', 'push', 'pop', 'brackets'],
    5
  ),
  (
    (SELECT id FROM public.subjects WHERE slug = 'complexity'),
    'big-o-logarithms', 'Module 06', 'Big-O & Logarithmic Growth',
    'Understand why halving a problem size at each step produces O(log2 n) runtime and scales to millions of elements.',
    'Beginner', 12, FALSE, FALSE, FALSE,
    '["Relate repeated halving (n -> n/2 -> n/4 -> 1) directly to log2(n) steps.","Contrast O(1), O(log n), and O(n) growth as input sizes double."]'::jsonb,
    ARRAY['big-o', 'logarithm', 'time complexity', 'halving'],
    6
  )
ON CONFLICT (slug) DO UPDATE
SET subject_id = EXCLUDED.subject_id,
    module_number = EXCLUDED.module_number,
    title = EXCLUDED.title,
    summary = EXCLUDED.summary,
    difficulty = EXCLUDED.difficulty,
    estimated_minutes = EXCLUDED.estimated_minutes,
    has_visualizer = EXCLUDED.has_visualizer,
    has_tutor = EXCLUDED.has_tutor,
    has_coding_lab = EXCLUDED.has_coding_lab,
    learning_objectives = EXCLUDED.learning_objectives,
    keywords = EXCLUDED.keywords,
    sort_order = EXCLUDED.sort_order;

INSERT INTO public.concept_cards (
  module_id, core_invariant, prerequisite, time_complexity, space_complexity,
  mental_model_steps, common_pitfalls, trace_example
)
VALUES
  (
    (SELECT id FROM public.modules WHERE slug = 'binary-search'),
    'If the target exists in the sorted array, it always lies within the closed index interval [low, high].',
    'Array must be sorted in ascending (or known monotonic) order.',
    'O(log n)', 'O(1) iterative',
    '["Initialize low = 0 and high = n - 1.","While low <= high, compute mid = floor((low + high) / 2) and inspect array[mid].","If array[mid] == target, return mid; if array[mid] < target, set low = mid + 1; else set high = mid - 1.","If low exceeds high, terminate and return -1 (target absent)."]'::jsonb,
    '["Updating low = mid or high = mid instead of mid +/- 1 causes infinite loops.","Confusing array values with zero-based indices.","Using low < high instead of low <= high misses single-element checks."]'::jsonb,
    '{"label":"Official Problem: Find 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]","input":"low = 0, high = 8, target = 31","steps":["Iter 1: mid = 4, arr[4] = 23 < 31 -> low = 5, high = 8","Iter 2: mid = 6, arr[6] = 38 > 31 -> low = 5, high = 5","Iter 3: mid = 5, arr[5] = 31 == 31 -> Found at index 5 (3 inspections)"]}'::jsonb
  ),
  (
    (SELECT id FROM public.modules WHERE slug = 'two-pointers'),
    'Every pointer move safely eliminates a row or column of candidate pairs because the array is sorted.',
    'Input array must be sorted in non-decreasing order.',
    'O(n)', 'O(1)',
    '["Start left = 0 and right = n - 1.","Compute sum = arr[left] + arr[right].","If sum < target, increment left; if sum > target, decrement right.","Stop when sum == target or left >= right."]'::jsonb,
    '["Using left <= right allows pairing an element with itself."]'::jsonb,
    '{"label":"Find pair summing to 25 in [3, 8, 12, 17, 23]","input":"left = 0 (3), right = 4 (23)","steps":["3 + 23 = 26 > 25 -> right = 3","3 + 17 = 20 < 25 -> left = 1","8 + 17 = 25 == 25 -> Found (indices 1 and 3)"]}'::jsonb
  ),
  (
    (SELECT id FROM public.modules WHERE slug = 'sliding-window'),
    'The window aggregate always reflects exactly the k contiguous elements in [i - k + 1, i].',
    'Fixed window size k with 1 <= k <= n.',
    'O(n)', 'O(1)',
    '["Compute the sum of the first k elements [0 .. k - 1].","Slide right by one index at a time.","Add arr[i] and subtract arr[i - k] in O(1).","Track the best aggregate seen so far."]'::jsonb,
    '["Subtracting arr[i - k + 1] instead of arr[i - k] drops an element still inside the window."]'::jsonb,
    '{"label":"Max sum of subarray of size k = 3 in [2, 5, 1, 8, 2, 9]","input":"Initial window [2, 5, 1] -> sum = 8","steps":["Add 8, drop 2 -> 14","Add 2, drop 5 -> 11","Add 9, drop 1 -> 19 (max)"]}'::jsonb
  ),
  (
    (SELECT id FROM public.modules WHERE slug = 'arrays-indexing'),
    'In a zero-based array of length n, valid indices are integers 0 through n - 1 inclusive.',
    'Basic integer arithmetic.',
    'O(1) random access', 'O(n) storage',
    '["First element is at index 0.","Last element is at index n - 1.","Midpoint of [low, high] is floor((low + high) / 2)."]'::jsonb,
    '["Initializing high = arr.length instead of arr.length - 1 causes out-of-bounds access."]'::jsonb,
    '{"label":"Inspecting [3, 8, 12, 17, 23]","input":"length = 5","steps":["arr[0] = 3","arr[4] = 23","arr[5] is out of bounds"]}'::jsonb
  ),
  (
    (SELECT id FROM public.modules WHERE slug = 'stacks-lifo'),
    'Only the most recently pushed element sits on top and is removed next (LIFO).',
    'Basic arrays or linked lists.',
    'O(1) push/pop/peek', 'O(n)',
    '["Push adds an element to the top.","Peek inspects the top without removal.","Pop removes the top after checking non-empty."]'::jsonb,
    '["Calling pop() on an empty stack causes underflow."]'::jsonb,
    '{"label":"Balanced brackets ([{}])","input":"Empty stack []","steps":["Push (, [, {","Match } -> pop {, ] -> pop [, ) -> pop (","Stack empty -> valid"]}'::jsonb
  ),
  (
    (SELECT id FROM public.modules WHERE slug = 'big-o-logarithms'),
    'If each step divides the remaining search space by 2, at most floor(log2(n)) + 1 steps are needed.',
    'Understanding exponents and powers of two.',
    'O(log n)', 'O(1)',
    '["Each Binary Search comparison discards half of remaining candidates.","Doubling n adds only 1 extra worst-case comparison."]'::jsonb,
    '["Confusing log2(n) with n / 2."]'::jsonb,
    '{"label":"Worst-case comparisons as n grows","input":"Doubling input sizes","steps":["n = 9 -> <= 4 steps","n = 1,024 -> <= 11 steps","n = 1,000,000 -> <= 20 steps"]}'::jsonb
  )
ON CONFLICT (module_id) DO UPDATE
SET core_invariant = EXCLUDED.core_invariant,
    prerequisite = EXCLUDED.prerequisite,
    time_complexity = EXCLUDED.time_complexity,
    space_complexity = EXCLUDED.space_complexity,
    mental_model_steps = EXCLUDED.mental_model_steps,
    common_pitfalls = EXCLUDED.common_pitfalls,
    trace_example = EXCLUDED.trace_example;
