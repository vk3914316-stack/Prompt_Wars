import type {
  MisconceptionRecord,
  PracticeModeId,
} from '../src/types/practice.ts';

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

export interface LearnerSubmissionEvidence {
  turnNumber: number;
  text: string;
  isSubstantive: boolean;
  outcome: 'correct' | 'partial' | 'incorrect' | 'off_topic' | 'solution';
  triggeredHint: boolean;
  triggeredClarification: boolean;
}

export interface AssessmentInputState {
  runNumber: number;
  mode?: PracticeModeId;
  turnsUsed: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  showSolutionUsed: boolean;
  finalOutcome: 'correct' | 'solution' | 'incomplete';
  submissions: LearnerSubmissionEvidence[];
  misconceptions?: MisconceptionRecord[];
}

export const CHECKPOINT_LABELS: Record<CheckpointId, string> = {
  sorted_array: 'Understands why Binary Search requires a sorted array.',
  midpoint_calculation: 'Correctly identifies and calculates the middle index.',
  range_elimination:
    'Understands why half of the search range can be eliminated.',
  boundary_updates: 'Updates low and high correctly.',
  termination_condition: 'Understands when the search terminates.',
  target_identification:
    'Identifies the correct target index or determines that the target is absent.',
};

const CHECKPOINT_ORDER: readonly CheckpointId[] = [
  'sorted_array',
  'midpoint_calculation',
  'range_elimination',
  'boundary_updates',
  'termination_condition',
  'target_identification',
];

export interface TraceVerificationResult {
  hasInitialBounds: boolean;
  hasIter1Mid: boolean;
  hasIter1Update: boolean;
  hasIter2Mid: boolean;
  hasIter2Update: boolean;
  hasIter3Mid: boolean;
  hasFinalIndex: boolean;
  hasInspectedCount: boolean;
  hasSortedConcept: boolean;
  hasEliminationConcept: boolean;
  hasTerminationConcept: boolean;
  missingCoreItems: string[];
  isCoreTraceVerified: boolean;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

/**
 * Deterministic verification of Binary Search reasoning against the exact supplied problem:
 * Array: [3, 8, 12, 17, 23, 31, 38, 42, 56], Target: 31 (zero-based indexing).
 */
export function verifyTraceEvidence(rawText: string): TraceVerificationResult {
  const text = normalizeText(rawText);

  const hasInitialBounds =
    (matchesAny(text, [
      /\blow\s*(=|:|is|at|starts?\s*(at|with)?|begins?\s*(at|with)?)\s*(0|zero)\b/,
      /\b(low|left|start)\s*(and|,)\s*(high|right|end)\s*(are|=|:|of)?\s*(0|zero)\s*(and|,|to|-)\s*(8|eight)\b/,
      /\bfrom\s*(index\s*)?(0|zero)\s*(to|-)\s*(8|eight)\b/,
      /\brange\s*(is|of|:)?\s*\[?\s*0\s*(,|to|-|\.\.)\s*8\s*\]?/,
      /\b0\s*(to|\.\.)\s*8\b/,
      /\b(initial|start|begin)[^.]{0,40}\b0\b[^.]{0,20}\b8\b/,
    ]) &&
      matchesAny(text, [
        /\bhigh\s*(=|:|is|at|starts?\s*(at|with)?|begins?\s*(at|with)?)\s*(8|eight)\b/,
        /\b(0|zero)\s*(and|,|to|-|\.\.)\s*(8|eight)\b/,
        /\blast\s+index\s*(is|=|:)?\s*(8|eight)\b/,
        /\b(initial|start|begin)[^.]{0,40}\b0\b[^.]{0,20}\b8\b/,
      ])) ||
    matchesAny(text, [/\blow\s*=\s*0[^.]{0,25}high\s*=\s*8\b/]);

  const hasIter1Mid =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is|becomes)?\s*(floor\(\s*\(?\s*0\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?4\b/,
      /\b(array|arr|a|list)\s*\[\s*4\s*\]\s*(=|:|is)?\s*23\b/,
      /\bindex\s*4\b[^.]{0,35}\b23\b/,
      /\b23\b[^.]{0,35}\bindex\s*4\b/,
      /\b(0\s*\+\s*8)\s*\/\s*2\s*=\s*4\b/,
    ]) && /\b23\b/.test(text);

  const hasIter1Update = matchesAny(text, [
    /\blow\s*(=|:|becomes|updated?\s*to|moves?\s*to|set\s*to|changes?\s*to|is\s*now)\s*(mid\s*\+\s*1\s*=\s*)?5\b/,
    /\blow\s*=\s*mid\s*\+\s*1\b[^.]{0,30}\b5\b/,
    /\b(new\s+)?range\s*(is|becomes|:)?\s*\[?\s*5\s*(,|to|-|\.\.)\s*8\s*\]?/,
    /\b5\s*(to|\.\.)\s*8\b/,
    /\b23\s*(<|is\s*(less|smaller)\s*than)\s*31[^.]{0,60}\b5\b/,
    /\b31\s*(>|is\s*(greater|larger|bigger)\s*than)\s*23[^.]{0,60}\b5\b/,
  ]);

  const hasIter2Mid =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is|becomes)?\s*(floor\(\s*\(?\s*5\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?6\b/,
      /\b(array|arr|a|list)\s*\[\s*6\s*\]\s*(=|:|is)?\s*38\b/,
      /\bindex\s*6\b[^.]{0,35}\b38\b/,
      /\b38\b[^.]{0,35}\bindex\s*6\b/,
      /\b(5\s*\+\s*8)\s*\/\s*2\b[^.]{0,20}\b6\b/,
    ]) && /\b38\b/.test(text);

  const hasIter2Update = matchesAny(text, [
    /\bhigh\s*(=|:|becomes|updated?\s*to|moves?\s*to|set\s*to|changes?\s*to|is\s*now)\s*(mid\s*-\s*1\s*=\s*)?5\b/,
    /\bhigh\s*=\s*mid\s*-\s*1\b[^.]{0,30}\b5\b/,
    /\b(new\s+)?range\s*(is|becomes|:)?\s*\[?\s*5\s*(,|to|-|\.\.)\s*5\s*\]?/,
    /\b5\s*(to|\.\.)\s*5\b/,
    /\b38\s*(>|is\s*(greater|larger|bigger)\s*than)\s*31[^.]{0,60}\b5\b/,
    /\b31\s*(<|is\s*(less|smaller)\s*than)\s*38[^.]{0,60}\b5\b/,
  ]);

  const hasIter3Mid =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is|becomes)?\s*(floor\(\s*\(?\s*5\s*\+\s*5\s*\)?\s*\/\s*2\s*\)\s*=\s*)?5\b/,
      /\b(array|arr|a|list)\s*\[\s*5\s*\]\s*(=|:|is)?\s*31\b/,
      /\bindex\s*5\b[^.]{0,35}\b31\b/,
      /\b31\b[^.]{0,35}\bindex\s*5\b/,
      /\b(5\s*\+\s*5)\s*\/\s*2\s*=\s*5\b/,
    ]) && /\b31\b/.test(text);

  const hasFinalIndex = matchesAny(text, [
    /\bfinal\s*(index|position)\s*(is|=|:|of)?\s*(5|five)\b/,
    /\bfound\s*(31\s*)?(at\s*)?(index|position)\s*(5|five)\b/,
    /\b(index|position)\s*(5|five)\b[^.]{0,35}\b(found|match|target|31)\b/,
    /\b(target|31)\b[^.]{0,35}\b(at\s*)?(index|position)\s*(5|five)\b/,
    /\breturns?\s*(index\s*)?(5|five)\b/,
  ]);

  const hasInspectedCount = matchesAny(text, [
    /\b(3|three)\s+(middle|mid)\s*(elements?|values?|items?|indices|indexes)?\s*(were\s*)?(inspected|checked|examined|compared|visited)?\b/,
    /\b(middle|mid)\s*(elements?|values?)?\s*(inspected|checked|examined)\s*(=|:|is|are|was|were)?\s*(3|three)\b/,
    /\b(inspected|checked|examined|compared)\s*(a\s*total\s*of\s*)?(3|three)\s*(middle|mid|elements?|values?|times)\b/,
    /\b(3|three)\s+(comparisons?|iterations?|steps?|checks?)\b/,
    /\btotal\s*(of\s*)?(3|three)\b/,
  ]);

  const hasSortedConcept = matchesAny(text, [
    /\bsorted\b/,
    /\bascending\b/,
    /\bincreasing\s+order\b/,
    /\bin\s+order\b/,
    /\bordered\s+array\b/,
    /\belements?\s+(to\s+the\s+)?left\s+(are|must\s+be)\s+(smaller|less)\b/,
    /\belements?\s+(to\s+the\s+)?right\s+(are|must\s+be)\s+(larger|greater|bigger)\b/,
  ]);

  const hasEliminationConcept =
    matchesAny(text, [
      /\b(eliminat|discard|ignor|drop|rul(e|ing)\s+out|throw\s+away|cut|halv|narrow|reduc)\w*\b/,
      /\b(left|lower|first|right|upper|second)\s+half\b/,
      /\bsearch\s+(the\s+)?(right|upper|left|lower)\s+(half|side|portion|part|subarray)\b/,
      /\bmove\s+to\s+the\s+(right|left)\b/,
    ]) ||
    (hasIter1Update &&
      hasIter2Update &&
      matchesAny(text, [/\b23\s*<\s*31\b/, /\b31\s*>\s*23\b/, /\bless\s+than\b/, /\bgreater\s+than\b/]));

  const hasTerminationConcept =
    matchesAny(text, [
      /\blow\s*<=\s*high\b/,
      /\blow\s*>\s*high\b/,
      /\bhigh\s*<\s*low\b/,
      /\bterminat\w*\b/,
      /\b(stop|stops|stopped|ends|ended|concludes?)\b/,
      /\bnot\s+(found|present|in\s+the\s+array)\b/,
      /\babsent\b/,
      /\b31\s*(==|=|equals|matches)\s*31\b/,
      /\bmatches?\s+(the\s+)?(target|31)\b/,
    ]) ||
    (hasIter3Mid &&
      hasFinalIndex &&
      matchesAny(text, [/\blow\s*=\s*5[^.]{0,20}high\s*=\s*5\b/, /\b5\s*(to|,|and)\s*5\b/, /\bfound\b/]));

  const missingCoreItems: string[] = [];
  if (!hasInitialBounds) {
    missingCoreItems.push('Initial low and high boundary values');
  }
  if (!hasIter1Mid) {
    missingCoreItems.push('Iteration 1 middle index and array element');
  }
  if (!hasIter1Update) {
    missingCoreItems.push('Boundary update after the first comparison');
  }
  if (!hasIter2Mid) {
    missingCoreItems.push('Iteration 2 middle index and array element');
  }
  if (!hasIter2Update) {
    missingCoreItems.push('Boundary update after the second comparison');
  }
  if (!hasIter3Mid || !hasFinalIndex) {
    missingCoreItems.push('Final iteration midpoint and target index');
  }
  if (!hasInspectedCount) {
    missingCoreItems.push('Number of middle elements inspected');
  }

  return {
    hasInitialBounds,
    hasIter1Mid,
    hasIter1Update,
    hasIter2Mid,
    hasIter2Update,
    hasIter3Mid,
    hasFinalIndex,
    hasInspectedCount,
    hasSortedConcept,
    hasEliminationConcept,
    hasTerminationConcept,
    missingCoreItems,
    isCoreTraceVerified: missingCoreItems.length === 0,
  };
}

export interface ModeVerificationResult {
  mode: PracticeModeId;
  missingCoreItems: string[];
  isCoreVerified: boolean;
  traceDetails?: TraceVerificationResult;
  hasSortedConcept: boolean;
  hasEliminationConcept: boolean;
  hasTerminationConcept: boolean;
  hasMidpointEvidence: boolean;
  hasBoundaryEvidence: boolean;
  hasTargetConclusion: boolean;
}

/**
 * Deterministic verification across all 5 Binary Search practice modes grounded
 * strictly in the supplied array [3, 8, 12, 17, 23, 31, 38, 42, 56].
 */
export function verifyModeEvidence(
  rawText: string,
  mode: PracticeModeId = 'full_trace',
): ModeVerificationResult {
  if (mode === 'full_trace') {
    const trace = verifyTraceEvidence(rawText);
    return {
      mode,
      missingCoreItems: trace.missingCoreItems,
      isCoreVerified: trace.isCoreTraceVerified,
      traceDetails: trace,
      hasSortedConcept: trace.hasSortedConcept,
      hasEliminationConcept: trace.hasEliminationConcept,
      hasTerminationConcept: trace.hasTerminationConcept,
      hasMidpointEvidence:
        trace.hasIter1Mid && trace.hasIter2Mid && trace.hasIter3Mid,
      hasBoundaryEvidence:
        trace.hasInitialBounds && trace.hasIter1Update && trace.hasIter2Update,
      hasTargetConclusion: trace.hasFinalIndex && trace.hasInspectedCount,
    };
  }

  const text = normalizeText(rawText);
  const hasSortedConcept = matchesAny(text, [
    /\bsorted\b/,
    /\bascending\b/,
    /\bincreasing\s+order\b/,
    /\bin\s+order\b/,
    /\bordered\b/,
    /\belements?\s+(to\s+the\s+)?left\s+(are|must\s+be)\s+(smaller|less)\b/,
    /\belements?\s+(to\s+the\s+)?right\s+(are|must\s+be)\s+(larger|greater|bigger)\b/,
  ]);

  const hasEliminationConcept = matchesAny(text, [
    /\b(eliminat|discard|ignor|drop|rul(e|ing)\s+out|throw\s+away|cut|halv|narrow|reduc|skip)\w*\b/,
    /\b(left|lower|first|right|upper|second)\s+half\b/,
    /\bsearch\s+(the\s+)?(right|upper|left|lower)\s+(half|side|portion|part|subarray)\b/,
  ]);

  if (mode === 'predict_next') {
    const hasComparison = matchesAny(text, [
      /\b23\s*(<|is\s*(less|smaller)\s*than)\s*31\b/,
      /\b31\s*(>|is\s*(greater|larger|bigger)\s*than)\s*23\b/,
      /\b(array|arr)\s*\[\s*4\s*\]\s*(=|is)?\s*23\b[^.]{0,35}\b(less|smaller|<)\b/,
      /\btarget\s*(31\s*)?(is\s*)?(greater|larger|bigger)\s+than\s+23\b/,
    ]);
    const hasLowUpdate = matchesAny(text, [
      /\blow\s*(=|:|becomes|update[ds]?\s*to|moves?\s*to|set\s*to|changes?\s*to|is\s*now)\s*(mid\s*\+\s*1\s*=\s*)?5\b/,
      /\blow\s*=\s*mid\s*\+\s*1\b[^.]{0,25}\b5\b/,
      /\b(new\s+)?range\s*(is|becomes|:)?\s*\[?\s*5\s*(,|to|-|\.\.)\s*8\s*\]?/,
    ]);
    const hasNextMid =
      matchesAny(text, [
        /\bmid(dle)?\s*(index\s*)?(=|:|is|becomes)?\s*(floor\(\s*\(?\s*5\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?6\b/,
        /\b(array|arr)\s*\[\s*6\s*\]\s*(=|:|is)?\s*38\b/,
        /\bindex\s*6\b[^.]{0,25}\b38\b/,
      ]) && /\b38\b/.test(text);

    const missing: string[] = [];
    if (!hasComparison) {
      missing.push('Comparison between array[4] and target 31');
    }
    if (!hasLowUpdate) {
      missing.push('Updated search boundary (low = mid + 1 while high stays unchanged)');
    }
    if (!hasNextMid) {
      missing.push('Next midpoint index and corresponding array element');
    }

    return {
      mode,
      missingCoreItems: missing,
      isCoreVerified: missing.length === 0,
      hasSortedConcept,
      hasEliminationConcept: hasEliminationConcept || (hasComparison && hasLowUpdate),
      hasTerminationConcept: false,
      hasMidpointEvidence: hasNextMid,
      hasBoundaryEvidence: hasLowUpdate,
      hasTargetConclusion: hasComparison && hasNextMid,
    };
  }

  if (mode === 'find_mistake') {
    const identifiedMistake = matchesAny(text, [
      /\b(mistake|error|wrong|incorrect|flaw|bug|issue|should\s+not|instead\s+of)\b[^.]{0,70}\b(high|left|3|mid\s*-\s*1|step\s*2)\b/,
      /\b(high\s*=\s*mid\s*-\s*1|high\s*=\s*3|step\s*2)\b[^.]{0,55}\b(mistake|error|wrong|incorrect|flaw|bug)\b/,
      /\bshould\s+(update|move|set|change)\s+low\b[^.]{0,40}\bnot\s+high\b/,
    ]);
    const hasCorrectedUpdate = matchesAny(text, [
      /\blow\s*(=|:|becomes|should\s+be|update[ds]?\s*to|set\s*to)\s*(mid\s*\+\s*1\s*=\s*)?5\b/,
      /\b(new|correct(ed)?)\s+range\s*(is|becomes|should\s+be|:)?\s*\[?\s*5\s*(,|to|-|\.\.)\s*8\s*\]?/,
    ]);
    const hasCorrectedMid =
      matchesAny(text, [
        /\bmid(dle)?\s*(index\s*)?(=|:|is|becomes|should\s+be)?\s*(floor\(\s*\(?\s*5\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?6\b/,
        /\b(array|arr)\s*\[\s*6\s*\]\s*(=|:|is)?\s*38\b/,
        /\bindex\s*6\b[^.]{0,25}\b38\b/,
      ]) && /\b38\b/.test(text);

    const missing: string[] = [];
    if (!identifiedMistake) {
      missing.push('Identification of the incorrect boundary update in Step 2');
    }
    if (!hasCorrectedUpdate) {
      missing.push('Corrected boundary update for the active search range');
    }
    if (!hasCorrectedMid) {
      missing.push('Corrected next midpoint index and element');
    }

    return {
      mode,
      missingCoreItems: missing,
      isCoreVerified: missing.length === 0,
      hasSortedConcept,
      hasEliminationConcept: hasEliminationConcept || (identifiedMistake && hasCorrectedUpdate),
      hasTerminationConcept: false,
      hasMidpointEvidence: hasCorrectedMid,
      hasBoundaryEvidence: identifiedMistake && hasCorrectedUpdate,
      hasTargetConclusion: hasCorrectedUpdate && hasCorrectedMid,
    };
  }

  if (mode === 'explain_reasoning') {
    const hasOrderLink =
      hasSortedConcept &&
      matchesAny(text, [
        /\b(smaller|less|greater|larger|bigger)\b/,
        /\b(left|right)\b/,
      ]);
    const hasGroundedExample = matchesAny(text, [
      /\b23\b/,
      /\b38\b/,
      /\b31\b/,
      /\bmid\s*[+-]\s*1\b/,
      /\b(array|arr)\s*\[\s*mid\s*\]/,
    ]);
    const hasEliminationReason =
      hasEliminationConcept &&
      matchesAny(text, [
        /\b(every|all|any|everything|values?|elements?|numbers?)\b[^.]{0,50}\b(smaller|less|greater|larger|cannot|can't|impossible|ruled\s+out|eliminated|discarded)\b/,
        /\b(cannot|can't)\s+(be\s+in|contain|appear)\b/,
        /\bhalf\b/,
      ]);

    const missing: string[] = [];
    if (!hasOrderLink) {
      missing.push('Explanation of why the sorted order of the array is required');
    }
    if (!hasEliminationReason) {
      missing.push('Reasoning for why an entire half of the range can be safely discarded');
    }
    if (!hasGroundedExample) {
      missing.push('Connection to the supplied array or midpoint comparison');
    }

    return {
      mode,
      missingCoreItems: missing,
      isCoreVerified: missing.length === 0,
      hasSortedConcept: hasOrderLink,
      hasEliminationConcept: hasEliminationReason,
      hasTerminationConcept: matchesAny(text, [/\bmid\s*[+-]\s*1\b/, /\blow\s*<=\s*high\b/]),
      hasMidpointEvidence: matchesAny(text, [/\bmid\b/, /\bmiddle\b/]),
      hasBoundaryEvidence: matchesAny(text, [/\blow\s*=\s*mid\s*\+\s*1\b/, /\bhigh\s*=\s*mid\s*-\s*1\b/, /\bmid\s*[+-]\s*1\b/]),
      hasTargetConclusion: hasGroundedExample,
    };
  }

  // mode === 'missing_target' (Target = 25 in [3, 8, 12, 17, 23, 31, 38, 42, 56])
  const hasInitialBounds =
    (matchesAny(text, [
      /\blow\s*(=|:|is|at|starts?\s*(at|with)?)\s*(0|zero)\b/,
      /\brange\s*(is|of|:)?\s*\[?\s*0\s*(,|to|-|\.\.)\s*8\s*\]?/,
      /\b0\s*(to|\.\.)\s*8\b/,
    ]) &&
      matchesAny(text, [
        /\bhigh\s*(=|:|is|at|starts?\s*(at|with)?)\s*(8|eight)\b/,
        /\b0\s*(and|,|to|-|\.\.)\s*8\b/,
      ])) ||
    matchesAny(text, [/\blow\s*=\s*0[^.]{0,25}high\s*=\s*8\b/]);

  const hasIter1 =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is)?\s*(floor\(\s*\(?\s*0\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?4\b/,
      /\b(array|arr)\s*\[\s*4\s*\]\s*(=|:|is)?\s*23\b/,
      /\bindex\s*4\b[^.]{0,30}\b23\b/,
    ]) &&
    /\b23\b/.test(text) &&
    matchesAny(text, [
      /\blow\s*(=|:|becomes|updated?\s*to|set\s*to)\s*(mid\s*\+\s*1\s*=\s*)?5\b/,
      /\b5\s*(to|-|\.\.)\s*8\b/,
    ]);

  const hasIter2 =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is)?\s*(floor\(\s*\(?\s*5\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?6\b/,
      /\b(array|arr)\s*\[\s*6\s*\]\s*(=|:|is)?\s*38\b/,
      /\bindex\s*6\b[^.]{0,30}\b38\b/,
    ]) &&
    /\b38\b/.test(text) &&
    matchesAny(text, [
      /\bhigh\s*(=|:|becomes|updated?\s*to|set\s*to)\s*(mid\s*-\s*1\s*=\s*)?5\b/,
      /\b5\s*(to|-|\.\.)\s*5\b/,
    ]);

  const hasIter3 =
    matchesAny(text, [
      /\bmid(dle)?\s*(index\s*)?(=|:|is)?\s*(floor\(\s*\(?\s*5\s*\+\s*5\s*\)?\s*\/\s*2\s*\)\s*=\s*)?5\b/,
      /\b(array|arr)\s*\[\s*5\s*\]\s*(=|:|is)?\s*31\b/,
      /\bindex\s*5\b[^.]{0,30}\b31\b/,
    ]) &&
    /\b31\b/.test(text) &&
    matchesAny(text, [
      /\bhigh\s*(=|:|becomes|updated?\s*to|set\s*to)\s*(mid\s*-\s*1\s*=\s*)?4\b/,
      /\blow\s*=\s*5[^.]{0,25}high\s*=\s*4\b/,
      /\b5\s*>\s*4\b/,
    ]);

  const hasTerminationAndAbsent =
    matchesAny(text, [
      /\blow\s*>\s*high\b/,
      /\bhigh\s*<\s*low\b/,
      /\blow\s*<=\s*high\b[^.]{0,30}\b(false|fails?|broken|no\s+longer|violated)\b/,
      /\b5\s*>\s*4\b/,
      /\b(low|pointers?)\s+(cross|crosses|crossed|exceeds?|passes?)\s*(past\s*)?(high)?\b/,
    ]) &&
    matchesAny(text, [
      /\bnot\s+(found|present|in\s+the\s+array)\b/,
      /\babsent\b/,
      /\bmissing\b/,
      /\bdoes\s+not\s+exist\b/,
      /\b-1\b/,
    ]);

  const missing: string[] = [];
  if (!hasInitialBounds) {
    missing.push('Initial low and high boundary values');
  }
  if (!hasIter1) {
    missing.push('Iteration 1 midpoint check and boundary update for target 25');
  }
  if (!hasIter2) {
    missing.push('Iteration 2 midpoint check and boundary update for target 25');
  }
  if (!hasIter3) {
    missing.push('Iteration 3 midpoint check and final boundary update');
  }
  if (!hasTerminationAndAbsent) {
    missing.push('Termination condition (low > high) confirming target 25 is absent');
  }

  return {
    mode,
    missingCoreItems: missing,
    isCoreVerified: missing.length === 0,
    hasSortedConcept,
    hasEliminationConcept: hasEliminationConcept || (hasIter1 && hasIter2),
    hasTerminationConcept: hasTerminationAndAbsent,
    hasMidpointEvidence: hasIter1 && hasIter2 && hasIter3,
    hasBoundaryEvidence: hasInitialBounds && hasIter1 && hasIter2 && hasIter3,
    hasTargetConclusion: hasTerminationAndAbsent,
  };
}

function selectNextStepRecommendation(
  level: AssessmentLevel,
  needsImprovement: AssessmentCheckpoint[],
  hadSubstantiveAttempt: boolean,
): NextStepRecommendation {
  if (
    level === 'Demonstrated Understanding' &&
    needsImprovement.length === 0
  ) {
    return {
      title: 'Try an absent-target extension in the same array',
      description:
        'Start a new run or trace on paper with an absent target such as 25 in [3, 8, 12, 17, 23, 31, 38, 42, 56] to see how low and high cross when the target is not present.',
      action: 'new_run',
      focusCheckpointId: 'extension',
    };
  }

  if (!hadSubstantiveAttempt) {
    return {
      title: 'Step through the Binary Search visualizer first',
      description:
        'Replay all three iterations in the visualizer to watch how mid is calculated and how low and high narrow the array toward target 31, then return for a fresh attempt.',
      action: 'visualizer',
      focusCheckpointId: 'midpoint_calculation',
    };
  }

  const missingIds = new Set(needsImprovement.map((item) => item.id));

  if (missingIds.has('midpoint_calculation')) {
    return {
      title: 'Review midpoint selection in the Binary Search visualizer',
      description:
        'Step through each iteration in the visualizer and verify how mid = floor((low + high) / 2) selects indices 4, 6, and 5.',
      action: 'visualizer',
      focusCheckpointId: 'midpoint_calculation',
    };
  }

  if (missingIds.has('boundary_updates')) {
    return {
      title: 'Replay the visualizer and observe low and high changes',
      description:
        'Watch how comparing array[mid] with 31 moves low to mid + 1 when the midpoint value is smaller, and moves high to mid - 1 when it is larger.',
      action: 'visualizer',
      focusCheckpointId: 'boundary_updates',
    };
  }

  if (missingIds.has('termination_condition')) {
    return {
      title: 'Review the termination condition low <= high',
      description:
        'Check how Binary Search continues while low <= high, stops as soon as array[mid] equals 31, and concludes a target is absent if low crosses past high.',
      action: 'visualizer',
      focusCheckpointId: 'termination_condition',
    };
  }

  if (missingIds.has('range_elimination')) {
    return {
      title: 'Observe how each comparison eliminates half the search range',
      description:
        'Replay the Binary Search visualizer and focus on the dimmed eliminated elements after each comparison with 31.',
      action: 'visualizer',
      focusCheckpointId: 'range_elimination',
    };
  }

  if (missingIds.has('target_identification')) {
    return {
      title: 'Trace zero-based indices through to the final match',
      description:
        'Step through the Binary Search visualizer from index 0 to 8 and confirm how the third comparison lands on array[5] = 31.',
      action: 'visualizer',
      focusCheckpointId: 'target_identification',
    };
  }

  return {
    title: 'Connect your trace explicitly to the sorted-array requirement',
    description:
      'Start a new run and explain in one sentence why ascending order lets Binary Search safely discard half of [3, 8, 12, 17, 23, 31, 38, 42, 56] on each step.',
    action: 'new_run',
    focusCheckpointId: 'sorted_array',
  };
}

function buildLevelExplanation(
  level: AssessmentLevel,
  input: AssessmentInputState,
  understoodCount: number,
  needsImprovementCount: number,
): string {
  if (level === 'Demonstrated Understanding') {
    if (input.clarificationUsed) {
      return needsImprovementCount === 0
        ? 'You reached a complete and accurate Binary Search explanation without needing any hints. A brief clarification question was used to confirm one remaining detail, which does not lower your level.'
        : 'You traced Binary Search accurately without needing any hints (with one brief clarification question). Reviewing the remaining conceptual detail below will make your explanation even more thorough.';
    }
    return needsImprovementCount === 0
      ? 'You independently traced every iteration of Binary Search and demonstrated all required concepts accurately on your own without hints.'
      : 'You independently traced Binary Search to the correct index without needing hints. Stating the remaining conceptual detail below explicitly will round out your explanation.';
  }

  if (level === 'Developing') {
    const hintPhrase =
      input.hintsUsed === 1 ? '1 hint' : `${input.hintsUsed} hints`;
    return `You arrived at the correct Binary Search trace after using ${hintPhrase}. You are building solid intuition—practicing the highlighted steps independently will move you to full mastery.`;
  }

  if (understoodCount === 0) {
    return 'The worked solution was used to complete this exercise before an independent trace was verified. Stepping through the iterations visually will help you reconstruct the search on your own.';
  }

  return 'The worked solution was needed to finish the full Binary Search trace. You already showed progress on parts of the reasoning—focusing on the remaining checkpoints will help you complete the next run independently.';
}

/**
 * Authoritative, application-controlled assessment builder.
 * Never trusts model-generated level, turn count, hint count, or evidence flags.
 */
export function buildAuthoritativeAssessment(
  input: AssessmentInputState,
): RunAssessment {
  const mode: PracticeModeId = input.mode ?? 'full_trace';
  const allMisconceptions = (input.misconceptions ?? []).map((m) => ({ ...m }));
  const detectedMisconceptions = allMisconceptions;
  const correctedMisconceptions = allMisconceptions.filter(
    (m) => m.correctedOnTurn !== undefined,
  );

  // 1. Strictly enforce assessment level from verified application state
  // Clarification alone NEVER lowers the level (hintsUsed stays 0).
  let level: AssessmentLevel;
  if (input.showSolutionUsed || input.finalOutcome !== 'correct') {
    level = 'Getting Started';
  } else if (input.hintsUsed === 0) {
    level = 'Demonstrated Understanding';
  } else {
    level = 'Developing';
  }

  // 2. Analyze actual learner submissions (cumulative and pre-hint)
  const substantiveSubmissions = input.submissions.filter(
    (entry) => entry.isSubstantive && entry.outcome !== 'off_topic',
  );
  const hadSubstantiveAttempt = substantiveSubmissions.length > 0;

  const combinedText = substantiveSubmissions.map((s) => s.text).join('\n');
  const combinedCheck = verifyTraceEvidence(combinedText);
  const combinedModeCheck = verifyModeEvidence(combinedText, mode);

  // For Developing runs, inspect what the learner got right BEFORE receiving their first hint
  const preHintSubmissions: LearnerSubmissionEvidence[] = [];
  for (const sub of substantiveSubmissions) {
    preHintSubmissions.push(sub);
    if (sub.triggeredHint) {
      break;
    }
  }
  const preHintText = preHintSubmissions.map((s) => s.text).join('\n');
  const preHintCheck = verifyTraceEvidence(preHintText);
  const preHintModeCheck = verifyModeEvidence(preHintText, mode);
  const usedHints = input.hintsUsed > 0;

  const evaluateCheckpoint = (id: CheckpointId): AssessmentCheckpoint => {
    const label = CHECKPOINT_LABELS[id];

    if (!hadSubstantiveAttempt) {
      return {
        id,
        label,
        demonstrated: false,
        evidence:
          'Not yet attempted independently before the worked solution was revealed.',
      };
    }

    // Mode-specific checkpoint evaluation for additional practice modes
    if (mode !== 'full_trace') {
      switch (id) {
        case 'sorted_array':
          return combinedModeCheck.hasSortedConcept
            ? {
                id,
                label,
                demonstrated: true,
                evidence:
                  'Connected Binary Search reasoning to the ascending sorted order of the array.',
              }
            : {
                id,
                label,
                demonstrated: false,
                evidence:
                  'Did not explicitly explain why the array must be sorted for Binary Search to work.',
              };

        case 'midpoint_calculation': {
          const preHintMissing = usedHints && !preHintModeCheck.hasMidpointEvidence;
          if (combinedModeCheck.hasMidpointEvidence && !preHintMissing) {
            return {
              id,
              label,
              demonstrated: true,
              evidence:
                'Calculated midpoint index and identified the corresponding array element accurately.',
            };
          }
          if (combinedModeCheck.hasMidpointEvidence && preHintMissing) {
            return {
              id,
              label,
              demonstrated: false,
              evidence:
                'Completed after hint guidance; practice computing mid = floor((low + high) / 2) independently.',
            };
          }
          return {
            id,
            label,
            demonstrated: false,
            evidence:
              'Did not accurately compute the required midpoint index and array value.',
          };
        }

        case 'range_elimination':
          return combinedModeCheck.hasEliminationConcept
            ? {
                id,
                label,
                demonstrated: true,
                evidence:
                  'Explained how comparing array[mid] with the target safely eliminates half of the search range.',
              }
            : {
                id,
                label,
                demonstrated: false,
                evidence:
                  'Did not clearly explain why comparing array[mid] with the target eliminates half of the search range.',
              };

        case 'boundary_updates': {
          const preHintMissing = usedHints && !preHintModeCheck.hasBoundaryEvidence;
          if (combinedModeCheck.hasBoundaryEvidence && !preHintMissing) {
            return {
              id,
              label,
              demonstrated: true,
              evidence:
                'Updated low = mid + 1 or high = mid - 1 accurately to narrow the search range.',
            };
          }
          if (combinedModeCheck.hasBoundaryEvidence && preHintMissing) {
            return {
              id,
              label,
              demonstrated: false,
              evidence:
                'Resolved after hint guidance; practice updating low = mid + 1 and high = mid - 1 independently.',
            };
          }
          return {
            id,
            label,
            demonstrated: false,
            evidence:
              'Boundary updates were incomplete or moved in the wrong direction.',
          };
        }

        case 'termination_condition':
          return combinedModeCheck.hasTerminationConcept
            ? {
                id,
                label,
                demonstrated: true,
                evidence:
                  mode === 'missing_target'
                    ? 'Showed that Binary Search terminates when low becomes greater than high (low = 5, high = 4), proving 25 is absent.'
                    : 'Referenced the loop termination condition (low <= high / match found).',
              }
            : {
                id,
                label,
                demonstrated: false,
                evidence:
                  mode === 'missing_target'
                    ? 'Did not show how low crossing past high (low > high) terminates the search for absent target 25.'
                    : 'Did not explicitly state when Binary Search terminates (match found or low > high).',
              };

        case 'target_identification':
          return combinedModeCheck.hasTargetConclusion
            ? {
                id,
                label,
                demonstrated: true,
                evidence:
                  mode === 'missing_target'
                    ? 'Confirmed that target 25 is absent from [3, 8, 12, 17, 23, 31, 38, 42, 56].'
                    : 'Accurately connected midpoint values and indices to locate target 31.',
              }
            : {
                id,
                label,
                demonstrated: false,
                evidence:
                  mode === 'missing_target'
                    ? 'Did not confirm that target 25 is absent after the range becomes empty.'
                    : 'Did not clearly conclude the target comparison outcome.',
              };
      }
    }

    switch (id) {
      case 'sorted_array': {
        if (combinedCheck.hasSortedConcept) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Referenced the sorted order of the array to justify comparing against the midpoint.',
          };
        }
        return {
          id,
          label,
          demonstrated: false,
          evidence:
            level === 'Demonstrated Understanding'
              ? 'Your trace relied on sorted order, though you did not explicitly state why Binary Search requires a sorted array.'
              : 'Did not explicitly explain why the array must be sorted for Binary Search to work.',
        };
      }

      case 'midpoint_calculation': {
        const allMidsCorrect =
          combinedCheck.hasIter1Mid &&
          combinedCheck.hasIter2Mid &&
          combinedCheck.hasIter3Mid;
        const preHintMidsMissing =
          usedHints &&
          (!preHintCheck.hasIter1Mid || !preHintCheck.hasIter2Mid);

        if (level === 'Demonstrated Understanding' && allMidsCorrect) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Calculated mid = 4 (23), mid = 6 (38), and mid = 5 (31) accurately without hints.',
          };
        }

        if (level === 'Developing' && allMidsCorrect) {
          if (preHintMidsMissing) {
            return {
              id,
              label,
              demonstrated: false,
              evidence:
                'Completed after hint guidance; practice computing mid = floor((low + high) / 2) independently across all three iterations.',
            };
          }
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Identified the middle indices and corresponding array values accurately.',
          };
        }

        if (combinedCheck.hasIter1Mid && combinedCheck.hasIter2Mid) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Calculated early midpoints correctly (mid = 4 for 23 and mid = 6 for 38).',
          };
        }

        return {
          id,
          label,
          demonstrated: false,
          evidence:
            'Missed or miscalculated one or more midpoint indices (expected mid = 4, 6, and 5).',
        };
      }

      case 'range_elimination': {
        if (combinedCheck.hasEliminationConcept) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Used each comparison against 31 to discard the half of the array that cannot contain the target.',
          };
        }
        return {
          id,
          label,
          demonstrated: false,
          evidence:
            'Did not clearly explain why comparing array[mid] with 31 eliminates half of the search range.',
        };
      }

      case 'boundary_updates': {
        const allBoundsCorrect =
          combinedCheck.hasInitialBounds &&
          combinedCheck.hasIter1Update &&
          combinedCheck.hasIter2Update;
        const preHintBoundsMissing =
          usedHints &&
          (!preHintCheck.hasIter1Update || !preHintCheck.hasIter2Update);

        if (level === 'Demonstrated Understanding' && allBoundsCorrect) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Started at low = 0, high = 8, updated low = 5 after 23 < 31, and updated high = 5 after 38 > 31.',
          };
        }

        if (level === 'Developing' && allBoundsCorrect) {
          if (preHintBoundsMissing) {
            return {
              id,
              label,
              demonstrated: false,
              evidence:
                'Resolved after hint guidance; practice updating low = mid + 1 and high = mid - 1 independently.',
            };
          }
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Updated low and high boundaries accurately after comparing with 31.',
          };
        }

        if (combinedCheck.hasIter1Update && combinedCheck.hasIter2Update) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Updated low to 5 and high to 5 accurately based on midpoint comparisons.',
          };
        }

        return {
          id,
          label,
          demonstrated: false,
          evidence:
            'Boundary updates were incomplete or inaccurate (expected low = 5 after 23 < 31, then high = 5 after 38 > 31).',
        };
      }

      case 'termination_condition': {
        if (combinedCheck.hasTerminationConcept) {
          return {
            id,
            label,
            demonstrated: true,
            evidence:
              'Showed how the search concludes once the range converges on array[5] = 31 (or when low <= high no longer holds).',
          };
        }
        return {
          id,
          label,
          demonstrated: false,
          evidence:
            'Did not clearly state when Binary Search terminates (when array[mid] matches the target or when low > high).',
        };
      }

      case 'target_identification': {
        const identifiedTarget =
          combinedCheck.hasFinalIndex &&
          (level !== 'Getting Started'
            ? combinedCheck.hasInspectedCount
            : true);

        if (identifiedTarget) {
          return {
            id,
            label,
            demonstrated: true,
            evidence: combinedCheck.hasInspectedCount
              ? 'Identified target 31 at zero-based index 5 after inspecting 3 middle elements.'
              : 'Identified target 31 at zero-based index 5.',
          };
        }

        return {
          id,
          label,
          demonstrated: false,
          evidence:
            'Did not verify the final zero-based index (5) and total of 3 middle elements inspected.',
        };
      }
    }
  };

  const evaluated = CHECKPOINT_ORDER.map(evaluateCheckpoint);
  const understood = evaluated.filter((item) => item.demonstrated);
  const needsImprovement = evaluated.filter((item) => !item.demonstrated);

  // Guarantee that Developing runs always surface at least one clear area to strengthen
  // (reflecting why hints were needed) when all 6 checkpoints were otherwise met.
  if (level === 'Developing' && needsImprovement.length === 0) {
    const fallbackTarget = understood.find(
      (item) => item.id === 'boundary_updates' || item.id === 'midpoint_calculation',
    );
    if (fallbackTarget) {
      const idx = understood.indexOf(fallbackTarget);
      understood.splice(idx, 1);
      needsImprovement.push({
        ...fallbackTarget,
        demonstrated: false,
        evidence:
          'Completed with hint support during this run; practice reproducing this step independently without hints.',
      });
    }
  }

  const recommendation = selectNextStepRecommendation(
    level,
    needsImprovement,
    hadSubstantiveAttempt,
  );

  const explanation = buildLevelExplanation(
    level,
    input,
    understood.length,
    needsImprovement.length,
  );

  return {
    runNumber: input.runNumber,
    mode,
    level,
    explanation,
    understood,
    needsImprovement,
    detectedMisconceptions,
    correctedMisconceptions,
    recommendation,
    evidenceSummary: {
      turnsUsed: input.turnsUsed,
      hintsUsed: input.hintsUsed,
      clarificationUsed: input.clarificationUsed,
      showSolutionUsed: input.showSolutionUsed,
    },
  };
}
