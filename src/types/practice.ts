export type TutorStatus =
  | 'correct'
  | 'incorrect'
  | 'partial'
  | 'clarification'
  | 'hint'
  | 'off_topic'
  | 'solution';

export type PracticeModeId =
  | 'full_trace'
  | 'predict_next'
  | 'find_mistake'
  | 'explain_reasoning'
  | 'missing_target';

export type TutorLanguage = 'en' | 'hi';

export type MisconceptionId =
  | 'unsorted_array'
  | 'index_value_confusion'
  | 'midpoint_calculation'
  | 'wrong_boundary_direction'
  | 'missing_plus_minus_one'
  | 'range_elimination'
  | 'index_vs_count_confusion'
  | 'termination_condition';

export interface MisconceptionRecord {
  id: MisconceptionId;
  label: string;
  detail: string;
  detectedOnTurn: number;
  correctedOnTurn?: number;
}

export interface TutorVisualFocus {
  stepIndex: number;
  low: number;
  high: number;
  mid: number | null;
  focusElement: 'low' | 'high' | 'mid' | 'range';
  title: string;
  explanation: string;
}

export interface WorkedSolutionIteration {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  value: number;
  comparison: string;
  update: string;
}

export interface WorkedSolution {
  array: number[];
  target: number;
  initialLow: number;
  initialHigh: number;
  iterations: WorkedSolutionIteration[];
  finalIndex: number | null;
  targetFound?: boolean;
  middleElementsInspected: number;
  timeComplexity: string;
  spaceComplexity: string;
  summaryNote?: string;
}

export type AssessmentLevel =
  | 'Demonstrated Understanding'
  | 'Developing'
  | 'Getting Started';

export type CheckpointId =
  | 'sorted_array'
  | 'midpoint_calculation'
  | 'range_elimination'
  | 'boundary_updates'
  | 'termination_condition'
  | 'target_identification';

export interface AssessmentCheckpoint {
  id: CheckpointId;
  label: string;
  demonstrated: boolean;
  evidence: string;
}

export interface NextStepRecommendation {
  title: string;
  description: string;
  action: 'visualizer' | 'new_run';
  focusCheckpointId: CheckpointId | 'extension';
}

export interface RunAssessment {
  runNumber: number;
  mode?: PracticeModeId;
  level: AssessmentLevel;
  explanation: string;
  understood: AssessmentCheckpoint[];
  needsImprovement: AssessmentCheckpoint[];
  detectedMisconceptions?: MisconceptionRecord[];
  correctedMisconceptions?: MisconceptionRecord[];
  recommendation: NextStepRecommendation;
  evidenceSummary: {
    turnsUsed: number;
    hintsUsed: number;
    clarificationUsed: boolean;
    showSolutionUsed: boolean;
  };
}

export interface TutorApiResponse {
  status: TutorStatus;
  message: string;
  hintLevel: 0 | 1 | 2;
  runNumber: number;
  mode?: PracticeModeId;
  language?: TutorLanguage;
  turnNumber: number;
  runCompleted: boolean;
  showSolutionUsed: boolean;
  missingConcepts: string[];
  detectedMisconceptions?: MisconceptionRecord[];
  correctedMisconceptions?: MisconceptionRecord[];
  visualFocus?: TutorVisualFocus;
  solution?: WorkedSolution;
  assessment?: RunAssessment;
  hintsUsed: number;
  maxHints: 2;
  maxTurns: 3;
  clarificationUsed: boolean;
  modelUsed: string;
}

export interface TutorConversationEntry {
  id: string;
  role: 'learner' | 'tutor';
  turnNumber: number;
  content: string;
  timestamp: string;
  status?: TutorStatus;
  hintLevel?: 0 | 1 | 2;
  missingConcepts?: string[];
  detectedMisconceptions?: MisconceptionRecord[];
  visualFocus?: TutorVisualFocus;
  solution?: WorkedSolution;
  isEmptySubmission?: boolean;
  isShowSolutionRequest?: boolean;
}

export interface PracticeRunState {
  runId: string;
  runNumber: number;
  mode: PracticeModeId;
  draftText: string;
  turnNumber: number;
  maxTurns: 3;
  hintsUsed: number;
  maxHints: 2;
  clarificationUsed: boolean;
  showSolutionUsed: boolean;
  runCompleted: boolean;
  conversation: TutorConversationEntry[];
  assessment: RunAssessment | null;
  detectedMisconceptions: MisconceptionRecord[];
  correctedMisconceptions: MisconceptionRecord[];
  isSubmitting: boolean;
  errorMessage: string | null;
}

export function generateRunId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `run-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createFreshPracticeRunState(
  runNumber = 1,
  mode: PracticeModeId = 'full_trace',
): PracticeRunState {
  return {
    runId: generateRunId(),
    runNumber,
    mode,
    draftText: '',
    turnNumber: 0,
    maxTurns: 3,
    hintsUsed: 0,
    maxHints: 2,
    clarificationUsed: false,
    showSolutionUsed: false,
    runCompleted: false,
    conversation: [],
    assessment: null,
    detectedMisconceptions: [],
    correctedMisconceptions: [],
    isSubmitting: false,
    errorMessage: null,
  };
}

export const PRACTICE_CHECKLIST_ITEMS: readonly string[] = [
  'Initial low and high values.',
  'Mid index and corresponding array element in every iteration.',
  'Boundary updates after each comparison.',
  'Final index.',
  'Number of middle elements inspected.',
];
