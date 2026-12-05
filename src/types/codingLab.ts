export type CodingLanguage = 'java' | 'python';

export type CodingLabMode = 'guided' | 'independent' | 'debug';

export interface CodeExecutionTraceStep {
  iteration: number;
  low: number | null;
  high: number | null;
  mid: number | null;
  arrayValue: number | null;
  nextLow: number | null;
  nextHigh: number | null;
  note: string;
}

export interface CodingTestCaseResult {
  id: string;
  name: string;
  isHidden: boolean;
  array: number[];
  target: number;
  expected: number;
  actual: number | null;
  passed: boolean;
  runtimeError?: string;
  iterationsExecuted: number;
}

export interface CodingExecutionResponse {
  language: CodingLanguage;
  mode: CodingLabMode;
  action: 'run' | 'submit';
  executionEngine: 'safe_educational_evaluator';
  executionEngineLabel: string;
  compileError: string | null;
  compileErrorLine: number | null;
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  visibleResults: CodingTestCaseResult[];
  hiddenSummary: {
    totalHidden: number;
    revealed: boolean;
    passedHidden?: number;
  };
  traceForOfficialProblem: CodeExecutionTraceStep[];
  timedOut: boolean;
  infiniteLoopDetected: boolean;
}

export interface CodeComplexityAnalysis {
  estimatedTime: string;
  estimatedSpace: string;
  halvingVerified: boolean;
  maxIterationsObserved: number;
  summary: string;
}

export interface CodeReviewFeedback {
  whatIsCorrect: string[];
  whatNeedsImprovement: string[];
  specificLineOrLogic: string;
  conceptualExplanation: string;
  nextStep: string;
  solutionIncluded: boolean;
  solutionCode?: string;
  verifiedTestSummary: {
    passedCount: number;
    totalCount: number;
    allPassed: boolean;
  };
  complexityAnalysis?: CodeComplexityAnalysis;
  cached?: boolean;
  modelUsed: string;
}

export interface CodingReviewResponse {
  execution: CodingExecutionResponse;
  review: CodeReviewFeedback;
}

export interface CodingLabSessionProgress {
  language: CodingLanguage;
  mode: CodingLabMode;
  attempts: number;
  passedTestCases: number;
  failedTestCases: number;
  totalTestCases: number;
  latestReview: CodeReviewFeedback | null;
  completed: boolean;
}

export interface CodeTraceVisualizerComparison {
  language: CodingLanguage;
  allPassed: boolean;
  steps: CodeExecutionTraceStep[];
}
