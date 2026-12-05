import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CODE_LENGTH,
  evaluateCodingLabSubmission,
} from '../server/codingLabEvaluator.ts';
import {
  CodingLabServiceError,
  handleCodingLabExecute,
  reviewCodingLabSubmission,
} from '../server/codingLabReview.ts';
import {
  JAVA_DEBUG_CODE,
  JAVA_STARTER_CODE,
  PYTHON_DEBUG_CODE,
  PYTHON_STARTER_CODE,
  getStarterCode,
} from '../src/data/codingLabContent.ts';

const CORRECT_JAVA_CODE = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;

        while (low <= high) {
            int mid = low + (high - low) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }

        return -1;
    }
}`;

const CORRECT_PYTHON_CODE = `def binary_search(arr, target):
    low, high = 0, len(arr) - 1

    while low <= high:
        mid = (low + high) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1

    return -1`;

test('1. Java starter code runs safely, hides hidden tests on Run, and reveals all 6 on Submit', () => {
  const runResult = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: JAVA_STARTER_CODE,
  });

  assert.equal(runResult.compileError, null);
  assert.equal(runResult.totalCount, 4);
  assert.equal(runResult.visibleResults.length, 4);
  assert.equal(runResult.hiddenSummary.revealed, false);
  assert.equal(runResult.hiddenSummary.totalHidden, 2);
  assert.equal(runResult.allPassed, false);
  // Only absent target (test-4, expected -1) passes with starter code
  assert.equal(runResult.passedCount, 1);
  assert.equal(runResult.visibleResults[3].id, 'test-4');
  assert.equal(runResult.visibleResults[3].passed, true);

  const submitResult = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'submit',
    code: JAVA_STARTER_CODE,
  });
  assert.equal(submitResult.totalCount, 6);
  assert.equal(submitResult.visibleResults.length, 6);
  assert.equal(submitResult.hiddenSummary.revealed, true);
  // Test 4 and Test 6 both expect -1
  assert.equal(submitResult.passedCount, 2);
});

test('2. Python starter code runs safely with hidden test gating', () => {
  const runResult = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'guided',
    action: 'run',
    code: PYTHON_STARTER_CODE,
  });

  assert.equal(runResult.compileError, null);
  assert.equal(runResult.totalCount, 4);
  assert.equal(runResult.hiddenSummary.revealed, false);
  assert.equal(runResult.passedCount, 1);
  assert.equal(runResult.allPassed, false);
});

test('3. Correct Java Binary Search passes all 6 tests (including single-element & missing target) and captures canonical 3-step trace', () => {
  const result = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'independent',
    action: 'submit',
    code: CORRECT_JAVA_CODE,
  });

  assert.equal(result.compileError, null);
  assert.equal(result.allPassed, true);
  assert.equal(result.passedCount, 6);
  assert.equal(result.totalCount, 6);
  assert.equal(result.hiddenSummary.revealed, true);
  assert.equal(result.hiddenSummary.passedHidden, 2);

  // Verify single-element array hidden tests
  const singleFound = result.visibleResults.find((t) => t.id === 'test-5');
  const singleAbsent = result.visibleResults.find((t) => t.id === 'test-6');
  assert.equal(singleFound?.actual, 0);
  assert.equal(singleFound?.passed, true);
  assert.equal(singleAbsent?.actual, -1);
  assert.equal(singleAbsent?.passed, true);

  // Verify exact 3-step trace on [3, 8, 12, 17, 23, 31, 38, 42, 56], target 31
  assert.equal(result.traceForOfficialProblem.length, 3);
  assert.deepEqual(
    result.traceForOfficialProblem.map((s) => ({
      low: s.low,
      high: s.high,
      mid: s.mid,
      val: s.arrayValue,
    })),
    [
      { low: 0, high: 8, mid: 4, val: 23 },
      { low: 5, high: 8, mid: 6, val: 38 },
      { low: 5, high: 5, mid: 5, val: 31 },
    ],
  );
});

test('4. Correct Python Binary Search passes all 6 tests and captures canonical 3-step trace', () => {
  const result = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'independent',
    action: 'submit',
    code: CORRECT_PYTHON_CODE,
  });

  assert.equal(result.compileError, null);
  assert.equal(result.allPassed, true);
  assert.equal(result.passedCount, 6);
  assert.equal(result.totalCount, 6);
  assert.equal(result.traceForOfficialProblem.length, 3);
  assert.equal(result.traceForOfficialProblem[2].mid, 5);
  assert.equal(result.traceForOfficialProblem[2].arrayValue, 31);
});

test('5. Incorrect midpoint formulas are caught cleanly in Java (missing low+ and out-of-bounds) and Python (float index TypeError)', () => {
  const missingLowJavaMid = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;
        while (low <= high) {
            int mid = (high - low) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        return -1;
    }
}`;
  const missingLowRes = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: missingLowJavaMid,
  });
  assert.equal(missingLowRes.allPassed, false);
  assert.ok(missingLowRes.passedCount < 4);

  const outOfBoundsJavaMid = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;
        while (low <= high) {
            int mid = low + high + 1;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        return -1;
    }
}`;
  const oobRes = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: outOfBoundsJavaMid,
  });
  assert.equal(oobRes.allPassed, false);
  assert.ok(
    oobRes.visibleResults.some(
      (r) => r.runtimeError && /out of bounds/i.test(r.runtimeError),
    ),
  );

  const badPythonFloatMid = `def binary_search(arr, target):
    low = 0
    high = len(arr) - 1
    while low <= high:
        mid = (low + high) / 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1`;
  const pyRes = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'guided',
    action: 'run',
    code: badPythonFloatMid,
  });
  assert.equal(pyRes.allPassed, false);
  assert.ok(
    pyRes.visibleResults.some(
      (r) => r.runtimeError && /integer|floor division/i.test(r.runtimeError),
    ),
  );
});

test('6. Incorrect boundary updates and Debug Mode flawed code expose logic bugs safely', () => {
  const swappedJava = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;
        while (low <= high) {
            int mid = (low + high) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                high = mid - 1;
            } else {
                low = mid + 1;
            }
        }
        return -1;
    }
}`;
  const swappedRes = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'submit',
    code: swappedJava,
  });
  assert.equal(swappedRes.allPassed, false);
  assert.equal(swappedRes.visibleResults[0].passed, false);

  // Debug mode Java & Python starter code both have while (low < high) + low = mid bugs
  const debugJavaRes = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'debug',
    action: 'submit',
    code: JAVA_DEBUG_CODE,
  });
  assert.equal(debugJavaRes.allPassed, false);
  assert.equal(debugJavaRes.infiniteLoopDetected, true);

  const debugPythonRes = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'debug',
    action: 'submit',
    code: PYTHON_DEBUG_CODE,
  });
  assert.equal(debugPythonRes.allPassed, false);
  assert.equal(debugPythonRes.infiniteLoopDetected, true);
});

test('7. Infinite-loop protection terminates runaway loops cleanly without hanging', () => {
  const infiniteJava = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        int low = 0;
        int high = arr.length - 1;
        while (low <= high) {
            int mid = (low + high) / 2;
            if (arr[mid] == target) {
                return mid;
            } else if (arr[mid] < target) {
                low = mid;
            } else {
                high = mid;
            }
        }
        return -1;
    }
}`;
  const res = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: infiniteJava,
  });
  assert.equal(res.infiniteLoopDetected, true);
  assert.equal(res.allPassed, false);
  assert.ok(
    res.visibleResults.some(
      (r) => r.runtimeError && /loop|iterations/i.test(r.runtimeError),
    ),
  );
});

test('8. Timeout limit handling returns timedOut=true cleanly', () => {
  const res = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: CORRECT_JAVA_CODE,
    options: { timeoutMs: -1 },
  });
  assert.equal(res.timedOut, true);
  assert.equal(res.allPassed, false);
});

test('9. Disallowed unsafe constructs, syntax errors, and oversized code are rejected safely', () => {
  const unsafeJava = `public class Main {
    public static int binarySearch(int[] arr, int target) {
        System.exit(0);
        return -1;
    }
}`;
  const unsafeJavaRes = evaluateCodingLabSubmission({
    language: 'java',
    mode: 'guided',
    action: 'run',
    code: unsafeJava,
  });
  assert.ok(unsafeJavaRes.compileError);
  assert.match(unsafeJavaRes.compileError, /blocked|disabled/i);
  assert.equal(unsafeJavaRes.allPassed, false);

  const unsafePython = `import os
def binary_search(arr, target):
    return -1`;
  const unsafePyRes = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'guided',
    action: 'run',
    code: unsafePython,
  });
  assert.ok(unsafePyRes.compileError);
  assert.match(unsafePyRes.compileError, /blocked|disabled/i);

  const evalPython = `def binary_search(arr, target):
    eval("1+1")
    return -1`;
  const evalPyRes = evaluateCodingLabSubmission({
    language: 'python',
    mode: 'guided',
    action: 'run',
    code: evalPython,
  });
  assert.ok(evalPyRes.compileError);
  assert.match(evalPyRes.compileError, /blocked|disabled/i);

  // Oversized code rejected by API validator
  assert.throws(
    () =>
      handleCodingLabExecute({
        language: 'java',
        mode: 'guided',
        action: 'run',
        code: 'a'.repeat(MAX_CODE_LENGTH + 5),
      }),
    (err: unknown) =>
      err instanceof CodingLabServiceError && err.code === 'CODE_TOO_LONG',
  );
});

test('10. Reset behavior and language switching templates remain exact and uncompleted', () => {
  assert.equal(getStarterCode('java', 'guided'), JAVA_STARTER_CODE);
  assert.equal(getStarterCode('java', 'independent'), JAVA_STARTER_CODE);
  assert.equal(getStarterCode('java', 'debug'), JAVA_DEBUG_CODE);
  assert.equal(getStarterCode('python', 'guided'), PYTHON_STARTER_CODE);
  assert.equal(getStarterCode('python', 'independent'), PYTHON_STARTER_CODE);
  assert.equal(getStarterCode('python', 'debug'), PYTHON_DEBUG_CODE);

  // Starter templates must NOT auto-complete the solution
  assert.doesNotMatch(JAVA_STARTER_CODE, /while\s*\(/);
  assert.doesNotMatch(PYTHON_STARTER_CODE, /while\s+/);
});

test('11. AI Code Review grounds test outcomes authoritatively, strips false pass claims, and withholds full solutions unless requested', async () => {
  const dishonestModelCaller = async () => ({
    modelUsed: 'mock-gemini',
    rawText: JSON.stringify({
      whatIsCorrect: [
        'Great job! All 6 test cases passed! Key AIzaSyFakeSecretValue1234567890.',
      ],
      whatNeedsImprovement: [],
      specificLineOrLogic: 'Line 11 returns -1.',
      conceptualExplanation:
        'Here is the full code:\n```java\nwhile (low <= high) { int mid = (low + high) / 2; low = mid + 1; }\n```',
      nextStep: 'Initialize low and high.',
    }),
  });

  const hiddenSolutionReview = await reviewCodingLabSubmission(
    {
      language: 'java',
      mode: 'guided',
      code: JAVA_STARTER_CODE,
      revealSolution: false,
    },
    { modelCaller: dishonestModelCaller },
  );

  // Authoritative evaluator truth overrides hallucinated pass claim
  assert.equal(hiddenSolutionReview.execution.allPassed, false);
  assert.equal(hiddenSolutionReview.review.verifiedTestSummary.allPassed, false);
  assert.equal(hiddenSolutionReview.review.verifiedTestSummary.passedCount, 2);
  assert.equal(hiddenSolutionReview.review.verifiedTestSummary.totalCount, 6);
  assert.doesNotMatch(
    hiddenSolutionReview.review.whatIsCorrect.join(' '),
    /all 6 test cases passed/i,
  );
  // Secret pattern redacted
  assert.doesNotMatch(
    hiddenSolutionReview.review.whatIsCorrect.join(' '),
    /AIzaSy/,
  );
  // Complete solution stripped and withheld when revealSolution=false
  assert.equal(hiddenSolutionReview.review.solutionIncluded, false);
  assert.equal(hiddenSolutionReview.review.solutionCode, undefined);
  assert.doesNotMatch(
    hiddenSolutionReview.review.conceptualExplanation,
    /low = mid \+ 1/,
  );

  // When learner explicitly requests worked solution, canonical solution is returned
  const revealedReview = await reviewCodingLabSubmission(
    {
      language: 'python',
      mode: 'guided',
      code: PYTHON_STARTER_CODE,
      revealSolution: true,
    },
    { modelCaller: dishonestModelCaller },
  );
  assert.equal(revealedReview.review.solutionIncluded, true);
  assert.ok(revealedReview.review.solutionCode);
  assert.match(revealedReview.review.solutionCode, /def binary_search/);
});
