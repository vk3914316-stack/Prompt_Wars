import type {
  MisconceptionId,
  MisconceptionRecord,
  PracticeModeId,
  TutorLanguage,
  TutorVisualFocus,
} from '../src/types/practice.ts';

interface MisconceptionMetadata {
  label: string;
  detail: string;
  adaptiveFocusPrompt: string;
}

export const MISCONCEPTION_CATALOG: Record<
  MisconceptionId,
  MisconceptionMetadata
> = {
  unsorted_array: {
    label: 'Sorted-array requirement misunderstood',
    detail:
      'Suggested that Binary Search can work without a sorted array or that element order does not matter.',
    adaptiveFocusPrompt:
      'Ask the learner why comparing the target against a single middle element lets us know which half to discard, and what would break if the elements were unsorted.',
  },
  index_value_confusion: {
    label: 'Confused array values with zero-based indices',
    detail:
      'Mixed up an array element value (such as 3, 23, 31, 38, or 56) with its zero-based index (0..8).',
    adaptiveFocusPrompt:
      'Clarify the difference between an index (position 0..8 used by low, high, and mid) and the element value stored at array[mid], without giving away the complete trace.',
  },
  midpoint_calculation: {
    label: 'Incorrect midpoint calculation',
    detail:
      'Calculated mid inaccurately (for example rounding up, subtracting instead of adding low + high, or selecting the wrong midpoint index).',
    adaptiveFocusPrompt:
      'Guide the learner back to the integer midpoint formula mid = floor((low + high) / 2) using zero-based indices, without revealing the final answer.',
  },
  wrong_boundary_direction: {
    label: 'Updated low or high in the wrong direction',
    detail:
      'Moved the wrong boundary after comparing array[mid] with the target (searching the half that cannot contain the target).',
    adaptiveFocusPrompt:
      'Ask the learner which half of the sorted array can still contain the target after comparing array[mid] with the target, and therefore whether low or high must move.',
  },
  missing_plus_minus_one: {
    label: 'Used mid instead of mid + 1 or mid - 1',
    detail:
      'Updated low = mid or high = mid instead of excluding the already-checked midpoint with mid + 1 or mid - 1.',
    adaptiveFocusPrompt:
      'Point out that array[mid] has already been compared and ruled out, and ask how low or high should shift past mid so it is not checked again.',
  },
  range_elimination: {
    label: 'Unclear why half of the range can be eliminated',
    detail:
      'Did not recognize that sorted order lets a single midpoint comparison eliminate an entire half of the active search range.',
    adaptiveFocusPrompt:
      'Ask what sorted order guarantees about every element to the left or right of array[mid] once array[mid] is compared with the target.',
  },
  index_vs_count_confusion: {
    label: 'Confused target index with number of inspected elements',
    detail:
      'Mixed up the zero-based target index (5) with the number of middle elements inspected (3).',
    adaptiveFocusPrompt:
      'Help the learner separate two different numbers: the zero-based position where the target sits versus how many midpoint comparisons were made to reach it.',
  },
  termination_condition: {
    label: 'Misunderstood search termination condition',
    detail:
      'Misstated when Binary Search stops (such as stopping when low == high or not recognizing low > high as the absent-target condition).',
    adaptiveFocusPrompt:
      'Ask what happens when low == high (one candidate still left to check) versus when low becomes greater than high (empty search range).',
  },
};

function normalize(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function anyMatch(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

/**
 * Deterministic detector for the 8 Binary Search misconceptions grounded strictly
 * in the supplied Concept Card and array [3, 8, 12, 17, 23, 31, 38, 42, 56].
 */
export function detectMisconceptions(
  rawText: string,
  mode: PracticeModeId = 'full_trace',
): MisconceptionId[] {
  const text = normalize(rawText);
  if (!text) return [];

  const detected = new Set<MisconceptionId>();

  // 1. Thinks array does not need to be sorted
  if (
    anyMatch(text, [
      /\b(does\s*n[o']?t|do\s*n[o']?t|no)\s+need\s+(to\s+be\s+)?sorted\b/,
      /\bnot\s+need\s+(to\s+be\s+)?sorted\b/,
      /\bneed\s+not\s+be\s+sorted\b/,
      /\bworks?\s+(on|with|for)\s+(an?\s+)?unsorted\b/,
      /\bunsorted\s+(array|list)\s+(is\s+fine|works?|still\s+works?|can\s+be\s+used)\b/,
      /\bcan\s+be\s+unsorted\b/,
      /\border\s+(does\s*n[o']?t|does\s+not)\s+matter\b/,
      /\bany\s+order\s+(is\s+fine|works?)\b/,
      /\beven\s+if\s+(it\s+is\s+|the\s+array\s+is\s+)?(not\s+sorted|unsorted)\b/,
    ])
  ) {
    detected.add('unsorted_array');
  }

  // 2. Confuses array values with their indices
  if (
    anyMatch(text, [
      /\blow\s*(=|:|is|starts?\s*(at|with)?)\s*3\b[^.]{0,30}\bhigh\s*(=|:|is|starts?\s*(at|with)?)\s*56\b/,
      /\blow\s*(=|:|is)\s*3\b(?!\s*(middle|comparisons|iterations|elements))/,
      /\bhigh\s*(=|:|is)\s*56\b/,
      /\bmid(dle)?\s*(index)?\s*(=|:|is)\s*(12|17|23|31|38|42|56)\b/,
      /\bindex\s*(=|:|is|of)?\s*(12|17|23|31|38|42|56)\b/,
      /\bfinal\s+index\s*(=|:|is)\s*(23|31|38|56)\b/,
      /\b(array|arr|a)\s*\[\s*(12|17|23|31|38|42|56)\s*\]/,
      /\blow\s*=\s*23\b/,
      /\bhigh\s*=\s*38\b/,
      /\brange\s*(from|is|of)?\s*3\s*(to|-)\s*56\b/,
    ])
  ) {
    detected.add('index_value_confusion');
  }

  // 3. Calculates midpoint incorrectly
  const usesSubtractionWithoutLowPlus =
    /\(\s*high\s*-\s*low\s*\)\s*\/\s*2/.test(text) &&
    !/\blow\s*\+\s*\(?\s*high\s*-\s*low/.test(text);

  if (
    usesSubtractionWithoutLowPlus ||
    anyMatch(text, [
      /\bceil\s*\(/,
      /\bround(s|ed|ing)?\s+up\b/,
      /\bmid\s*(=|:|is)\s*(6\.5|7|3|2|1)\b/,
      /\b(5\s*\+\s*8)\s*\/\s*2\s*(=|is)\s*(6\.5|7)\b/,
      /\b(0\s*\+\s*8)\s*\/\s*2\s*(=|is)\s*(3|5)\b/,
      /\b(1\s*\+\s*9)\s*\/\s*2\s*(=|is)\s*5\b/,
      /\bmid\s*=\s*4\b[^.]{0,25}\b(17|31)\b(?!\s*(>|is\s+greater))/,
      /\b(array|arr)\s*\[\s*4\s*\]\s*(=|is)\s*(17|31|12)\b/,
      /\b(array|arr)\s*\[\s*6\s*\]\s*(=|is)\s*(31|42|23)\b/,
      /\bmid\s*=\s*high\s*\/\s*2\b/,
    ])
  ) {
    detected.add('midpoint_calculation');
  }

  // 4. Updates low or high in the wrong direction
  const critiquesFlawedStepInFindMistake =
    mode === 'find_mistake' &&
    anyMatch(text, [
      /\b(mistake|error|wrong|incorrect|bug|flaw|should\s+be|instead\s+of|not\s+high)\b/,
    ]) &&
    anyMatch(text, [/\blow\s*(=|to|should\s+be|becomes)\s*(mid\s*\+\s*1\s*=\s*)?5\b/, /\bright\s+half\b/]);

  if (!critiquesFlawedStepInFindMistake) {
    if (
      anyMatch(text, [
        /\b23\s*(<|is\s*(less|smaller)\s*than)\s*(31|25)[^.]{0,55}\b(high\s*(=|to|becomes)\s*(mid\s*-\s*1|3|4)|(search|check|keep|use|go\s+to|move\s+to|look\s+in)\s+(the\s+)?left\s+half|move\s+left|decrease\s+high)\b/,
        /\b(31|25)\s*(>|is\s*(greater|larger|bigger)\s*than)\s*23[^.]{0,55}\b(high\s*(=|to|becomes)\s*(mid\s*-\s*1|3|4)|(search|check|keep|use|go\s+to|move\s+to|look\s+in)\s+(the\s+)?left\s+half|move\s+left|decrease\s+high)\b/,
        /\b38\s*(>|is\s*(greater|larger|bigger)\s*than)\s*(31|25)[^.]{0,55}\b(low\s*(=|to|becomes)\s*(mid\s*\+\s*1|7)|(search|check|keep|use|go\s+to|move\s+to|look\s+in)\s+(the\s+)?right\s+half|move\s+right|increase\s+low)\b/,
        /\b(31|25)\s*(<|is\s*(less|smaller)\s*than)\s*38[^.]{0,55}\b(low\s*(=|to|becomes)\s*(mid\s*\+\s*1|7)|(search|check|keep|use|go\s+to|move\s+to|look\s+in)\s+(the\s+)?right\s+half|move\s+right|increase\s+low)\b/,
        /\btarget\s+is\s+(greater|larger|bigger)[^.]{0,40}\b(high\s*=|(search|check|keep)\s+(the\s+)?left\s+half|decrease\s+high)\b/,
        /\btarget\s+is\s+(smaller|less)[^.]{0,40}\b(low\s*=|(search|check|keep)\s+(the\s+)?right\s+half|increase\s+low)\b/,
        /\bset\s+high\s*(=|to)\s*3\b/,
        /\bhigh\s*=\s*3\b/,
        /\blow\s*=\s*7\b/,
      ]) ||
      (mode === 'find_mistake' &&
        anyMatch(text, [
          /\b(no\s+mistake|trace\s+is\s+correct|looks\s+correct|step\s*2\s+is\s+correct)\b/,
        ]))
    ) {
      detected.add('wrong_boundary_direction');
    }
  }

  // 5. Uses mid instead of mid + 1 or mid - 1 when updating boundaries
  if (
    anyMatch(text, [
      /\blow\s*(=|becomes|set\s+to|updated?\s+to|moves?\s+to)\s*mid(?!\s*[+-]\s*1)\b/,
      /\bhigh\s*(=|becomes|set\s+to|updated?\s+to|moves?\s+to)\s*mid(?!\s*[+-]\s*1)\b/,
      /\b(update|set|move)\s+low\s*(=|to)\s*4\b/,
      /\b23\s*(<|is\s*(less|smaller)\s*than)\s*(31|25)[^.]{0,55}\blow\s*(=|to|becomes)\s*4\b/,
      /\b(update|set|move)\s+high\s*(=|to)\s*6\b/,
      /\b38\s*(>|is\s*(greater|larger|bigger)\s*than)\s*(31|25)[^.]{0,55}\bhigh\s*(=|to|becomes)\s*6\b/,
      /\b(new\s+)?range\s*(is|becomes|:)?\s*\[?\s*4\s*(to|-|\.\.|,)\s*8\s*\]?/,
      /\b(new\s+)?range\s*(is|becomes|:)?\s*\[?\s*5\s*(to|-|\.\.|,)\s*6\s*\]?/,
      /\bkeep\s+mid\s+in\s+(the\s+)?(new\s+)?range\b/,
    ])
  ) {
    detected.add('missing_plus_minus_one');
  }

  // 6. Does not understand why half of the range can be eliminated
  if (
    anyMatch(text, [
      /\bcheck\s+(every|all|each)\s+element\b/,
      /\bcheck\s+(them\s+)?one\s+by\s+one\b/,
      /\blinear\s+search\b/,
      /\b(can\s*n[o']?t|cannot)\s+(eliminate|discard|skip|rule\s+out)\s+(half|the\s+(left|right)\s+half)\b/,
      /\bonly\s+(eliminates?|removes?|discards?)\s+(one|1|the\s+middle)\s+(element|item|value)\b/,
      /\b(do\s*n[o']?t|don't|not\s+sure)\s+(know|understand)\s+why\s+(half|it\s+eliminates|we\s+can\s+(eliminate|discard|skip))\b/,
      /\bmight\s+still\s+be\s+(in\s+the\s+(left|discarded)\s+half|before\s+23|after\s+38)\b/,
    ])
  ) {
    detected.add('range_elimination');
  }

  // 7. Confuses final target index with number of inspected elements
  if (
    anyMatch(text, [
      /\b(5|five)\s+(middle\s+)?(elements?|values?|items?|comparisons?|iterations?|steps?)\s*(were\s*)?(inspected|checked|examined|compared)?\b/,
      /\b(inspected|checked|examined)\s*(a\s+total\s+of\s*)?(5|five)\s*(middle\s*)?(elements?|values?|times)?\b/,
      /\b(middle\s+)?elements?\s+inspected\s*(=|:|is|are|was|were)\s*(5|five)\b/,
      /\bfinal\s+(target\s+)?index\s*(=|:|is)\s*(3|three)\b/,
      /\bfound\s*(31\s*)?(at\s*)?(index|position)\s*(3|three)\b/,
      /\bindex\s*(3|three)\b[^.]{0,25}\b(31|target|found)\b/,
    ])
  ) {
    detected.add('index_vs_count_confusion');
  }

  // 8. Does not understand when the search terminates
  if (
    anyMatch(text, [
      /\bstops?\s+when\s+low\s*(==|=|equals?)\s*high\b/,
      /\bterminates?\s+when\s+low\s*(==|=|equals?)\s*high\b/,
      /\bwhile\s+low\s*<\s*high\b/,
      /\bcontinue(s)?\s+(only\s+)?while\s+low\s*<\s*high\b/,
      /\b(never\s+stops?|runs?\s+forever|infinite\s+loop)\b/,
      /\bcontinues?\s+when\s+low\s*>\s*high\b/,
      /\bstops?\s+when\s+mid\s*(==|=)\s*0\b/,
      /\bstops?\s+after\s+(1|one)\s+(step|iteration|comparison)\b/,
    ]) ||
    (mode === 'missing_target' &&
      anyMatch(text, [
        /\b25\s+(is\s+)?found\b/,
        /\bfound\s*(25\s*)?(at\s*)?index\s*[0-8]\b/,
        /\bdoes\s*n[o']?t\s+terminate\b/,
      ]))
  ) {
    detected.add('termination_condition');
  }

  return Array.from(detected);
}

/**
 * Checks whether the learner's latest response demonstrates correction of a
 * previously detected misconception (so it is marked resolved and not repeated).
 */
export function isMisconceptionCorrectedInText(
  id: MisconceptionId,
  rawText: string,
  currentlyDetectedInThisTurn: MisconceptionId[],
  mode: PracticeModeId = 'full_trace',
): boolean {
  if (currentlyDetectedInThisTurn.includes(id)) {
    return false;
  }

  const text = normalize(rawText);
  if (!text) return false;

  switch (id) {
    case 'unsorted_array':
      return anyMatch(text, [
        /\b(must\s+be|needs?\s+to\s+be|requires?\s+(a\s+)?|because\s+(the\s+array\s+is|it\s+is))\s+sorted\b/,
        /\bsorted\s+(array|order)\b/,
        /\bascending\s+order\b/,
      ]);

    case 'index_value_confusion':
      return (
        anyMatch(text, [
          /\blow\s*(=|is)\s*0\b/,
          /\bhigh\s*(=|is)\s*8\b/,
          /\b(array|arr)\s*\[\s*[456]\s*\]\s*(=|is)\s*(23|31|38)\b/,
          /\bmid\s*(=|is)\s*[456]\b[^.]{0,30}\b(23|31|38)\b/,
          /\bindex\s*5\b/,
        ]) &&
        !anyMatch(text, [/\bmid\s*=\s*(23|31|38)\b/, /\blow\s*=\s*3\b/])
      );

    case 'midpoint_calculation':
      return anyMatch(text, [
        /\bmid\s*(=|:|is)\s*(floor\(\s*\(?\s*0\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?4\b/,
        /\bmid\s*(=|:|is)\s*(floor\(\s*\(?\s*5\s*\+\s*8\s*\)?\s*\/\s*2\s*\)\s*=\s*)?6\b/,
        /\bmid\s*(=|:|is)\s*(floor\(\s*\(?\s*5\s*\+\s*5\s*\)?\s*\/\s*2\s*\)\s*=\s*)?5\b/,
        /\bfloor\s*\(\s*\(?\s*low\s*\+\s*high\s*\)?\s*\/\s*2\s*\)/,
      ]);

    case 'wrong_boundary_direction':
      return anyMatch(text, [
        /\blow\s*(=|to|becomes|should\s+be)\s*(mid\s*\+\s*1\s*=\s*)?5\b/,
        /\bhigh\s*(=|to|becomes|should\s+be)\s*(mid\s*-\s*1\s*=\s*)?[45]\b/,
        /\b(right|upper)\s+half\b[^.]{0,35}\b(5|low)\b/,
      ]);

    case 'missing_plus_minus_one':
      return anyMatch(text, [
        /\blow\s*(=|to|becomes|should\s+be)\s*mid\s*\+\s*1\b/,
        /\bhigh\s*(=|to|becomes|should\s+be)\s*mid\s*-\s*1\b/,
        /\blow\s*=\s*5\b/,
        /\bhigh\s*=\s*5\b/,
        /\bhigh\s*=\s*4\b/,
      ]);

    case 'range_elimination':
      return anyMatch(text, [
        /\b(eliminat|discard|rule\s+out|throw\s+away|ignore)\w*\s+(the\s+)?(left|right|lower|upper|entire)?\s*half\b/,
        /\bsorted\b[^.]{0,60}\b(eliminat|discard|smaller|greater|less|larger)\b/,
        /\ball\s+(elements?|values?)\s+(to\s+the\s+)?(left|right)\b[^.]{0,40}\b(smaller|less|greater|larger)\b/,
      ]);

    case 'index_vs_count_confusion':
      return (
        anyMatch(text, [
          /\b(final\s+)?index\s*(=|:|is)?\s*5\b/,
          /\bat\s+index\s*5\b/,
        ]) &&
        anyMatch(text, [
          /\b(3|three)\s+(middle\s+)?(elements?|comparisons?|iterations?|steps?)\b/,
          /\binspected\s*(=|:|is|was|were)?\s*(3|three)\b/,
        ])
      );

    case 'termination_condition':
      if (mode === 'missing_target') {
        return anyMatch(text, [
          /\blow\s*>\s*high\b/,
          /\bhigh\s*<\s*low\b/,
          /\b5\s*>\s*4\b/,
          /\bnot\s+(found|present|in\s+the\s+array)\b/,
          /\babsent\b/,
        ]);
      }
      return anyMatch(text, [
        /\blow\s*<=\s*high\b/,
        /\blow\s*>\s*high\b/,
        /\bhigh\s*<\s*low\b/,
        /\blow\s*=\s*5[^.]{0,20}high\s*=\s*5\b[^.]{0,35}\b(31|match|found)\b/,
      ]);
  }
}

export interface MisconceptionUpdateResult {
  all: MisconceptionRecord[];
  active: MisconceptionRecord[];
  corrected: MisconceptionRecord[];
  newlyDetected: MisconceptionRecord[];
  newlyCorrected: MisconceptionRecord[];
}

export function updateRunMisconceptions(
  existing: MisconceptionRecord[],
  learnerText: string,
  turnNumber: number,
  mode: PracticeModeId = 'full_trace',
): MisconceptionUpdateResult {
  const detectedIds = detectMisconceptions(learnerText, mode);
  const nextAll = existing.map((rec) => ({ ...rec }));
  const newlyDetected: MisconceptionRecord[] = [];
  const newlyCorrected: MisconceptionRecord[] = [];

  // 1. Check if previously active misconceptions are corrected on this turn
  for (const record of nextAll) {
    if (record.correctedOnTurn === undefined) {
      if (
        isMisconceptionCorrectedInText(
          record.id,
          learnerText,
          detectedIds,
          mode,
        )
      ) {
        record.correctedOnTurn = turnNumber;
        newlyCorrected.push({ ...record });
      }
    }
  }

  // 2. Record newly detected misconceptions (or re-open if a learner regressed)
  for (const id of detectedIds) {
    const existingRecord = nextAll.find((item) => item.id === id);
    if (!existingRecord) {
      const meta = MISCONCEPTION_CATALOG[id];
      const created: MisconceptionRecord = {
        id,
        label: meta.label,
        detail: meta.detail,
        detectedOnTurn: turnNumber,
      };
      nextAll.push(created);
      newlyDetected.push({ ...created });
    } else if (existingRecord.correctedOnTurn !== undefined) {
      existingRecord.correctedOnTurn = undefined;
      newlyDetected.push({ ...existingRecord });
    }
  }

  const active = nextAll.filter((r) => r.correctedOnTurn === undefined);
  const corrected = nextAll.filter((r) => r.correctedOnTurn !== undefined);

  return {
    all: nextAll,
    active,
    corrected,
    newlyDetected,
    newlyCorrected,
  };
}

/**
 * Generates adaptive, targeted hint copy when deterministic guidance is needed
 * (e.g. overriding a premature "correct" from the model or guaranteeing accuracy),
 * without revealing the final answer.
 */
export function buildAdaptiveFallbackHint(
  activeMisconceptions: MisconceptionRecord[],
  hintLevel: 1 | 2,
  mode: PracticeModeId,
  language: TutorLanguage = 'en',
): string {
  const primary = activeMisconceptions[0]?.id;

  if (language === 'hi') {
    switch (primary) {
      case 'unsorted_array':
        return 'सोचें कि जब array sorted (बढ़ते क्रम में) न हो, तो क्या array[mid] से तुलना करके आप बाएँ या दाएँ आधे हिस्से को सुरक्षित रूप से हटा सकते हैं? यह बताएं कि sorted क्रम क्यों ज़रूरी है।';
      case 'index_value_confusion':
        return 'ध्यान दें कि low, high और mid zero-based indices (0 से 8 तक की स्थिति) होते हैं, जबकि array[mid] उस index पर रखा हुआ मान होता है। पहले low और high के indices से शुरुआत करें।';
      case 'midpoint_calculation':
        return 'Midpoint निकालने के लिए integer formula mid = floor((low + high) / 2) का उपयोग करें। ध्यान रखें कि decimal आने पर नीचे (floor) की तरफ पूर्णांक लिया जाता है—अब नया mid और array[mid] जांचें।';
      case 'wrong_boundary_direction':
        return 'Array बढ़ते क्रम में sorted है। जब array[mid] target से छोटा हो तो target किस आधे हिस्से में हो सकता है, और जब बड़ा हो तो किस हिस्से में? उसी के अनुसार low या high को बदलें।';
      case 'missing_plus_minus_one':
        return 'हम array[mid] को पहले ही target से जांच चुके हैं और वह बराबर नहीं है। इसलिए mid को नई range में दोबारा शामिल करने के बजाय low = mid + 1 या high = mid - 1 से आगे बढ़ाएं।';
      case 'range_elimination':
        return 'क्योंकि array sorted है, अगर array[mid] target से छोटा है तो mid के बाईं ओर के सभी तत्व भी छोटे होंगे। अब बताएं कि एक तुलना से पूरा आधा हिस्सा कैसे बाहर हो जाता है।';
      case 'index_vs_count_confusion':
        return 'दो अलग संख्याओं को अलग रखें: target जिस zero-based index पर मिलता है वह उसकी स्थिति है, जबकि जितनी बार आपने array[mid] की जांच की वह inspected middle elements की गिनती है।';
      case 'termination_condition':
        return 'Binary Search तब तक चलता है जब तक low <= high रहे। जब low == high हो तब भी एक तत्व बाकी रहता है, और जब low > high हो जाए तो range खाली हो जाती है और खोज रुक जाती है।';
      default:
        return hintLevel === 1
          ? 'सही दिशा में प्रयास है। Zero-based indices के साथ low और high लिखें, mid = floor((low + high) / 2) निकालें और array[mid] की तुलना target से करें।'
          : 'अब बची हुई search range को आगे बढ़ाएं: हर तुलना के बाद low = mid + 1 या high = mid - 1 अपडेट करें और अगला mid तथा array[mid] जांचें।';
    }
  }

  switch (primary) {
    case 'unsorted_array':
      return 'Think about why comparing array[mid] with the target works here: if the array were not sorted, could we be sure the target is absent from the discarded half? Explain how ascending order lets us safely rule out half the array.';
    case 'index_value_confusion':
      return 'Be careful to separate array positions from element values: low, high, and mid are zero-based indices (from 0 to 8), while array[mid] is the number stored at that index. Re-check your boundaries using indices first.';
    case 'midpoint_calculation':
      return 'Double-check your midpoint formula: Binary Search computes mid = floor((low + high) / 2) using zero-based indices, always rounding down to an integer. Recompute mid for the active range and read the element at array[mid].';
    case 'wrong_boundary_direction':
      return 'Check which side of array[mid] can still contain the target in an ascending sorted array. If array[mid] is smaller than the target, should the search move right (updating low) or left (updating high)?';
    case 'missing_plus_minus_one':
      return 'You have already compared array[mid] with the target and confirmed it does not match. Instead of setting a boundary to mid itself, how should you update low = mid + 1 or high = mid - 1 to exclude mid from the next range?';
    case 'range_elimination':
      return 'Because [3, 8, 12, 17, 23, 31, 38, 42, 56] is sorted, comparing a single middle value against the target tells us about every element on one side of mid. Explain why an entire half can be ruled out without checking each element one by one.';
    case 'index_vs_count_confusion':
      return 'Keep two numbers separate: the final index is the zero-based position where the target lives in the array, while the inspected count is how many middle elements (array[mid] values) you compared along the way. Re-check both values.';
    case 'termination_condition':
      return mode === 'missing_target'
        ? 'Binary Search continues while low <= high—even when low == high, that final single element must still be checked. Trace one more boundary update to see how low becomes greater than high and proves 25 is absent.'
        : 'Remember that Binary Search continues as long as low <= high (including when low == high, where one element still remains to inspect), and stops only when array[mid] matches the target or low > high.';
    default:
      if (mode === 'predict_next') {
        return hintLevel === 1
          ? 'Start by comparing array[4] = 23 with target 31. Since the array is sorted, decide which boundary updates (low or high) and then compute the new mid = floor((low + high) / 2).'
          : 'After moving low past index 4 while keeping high at 8, compute floor((low + high) / 2) to find the next midpoint index and check the element stored there.';
      }
      if (mode === 'find_mistake') {
        return hintLevel === 1
          ? 'Look closely at Step 2 of the flawed trace: array[4] is 23 and the target is 31. Does setting high = mid - 1 search the half that holds values greater than 23?'
          : 'Once you fix Step 2 so the search moves to the right half (updating low instead of high), compute the corrected midpoint index and its element value.';
      }
      if (mode === 'explain_reasoning') {
        return hintLevel === 1
          ? 'Focus on the sorted order of [3, 8, 12, 17, 23, 31, 38, 42, 56]: when array[mid] is smaller than 31, what do you immediately know about every element to the left of mid?'
          : 'Connect your explanation to an actual step in the array (such as comparing array[4] = 23 with 31) and explain why moving low = mid + 1 safely excludes mid and everything before it.';
      }
      if (mode === 'missing_target') {
        return hintLevel === 1
          ? 'Trace target 25 on [3, 8, 12, 17, 23, 31, 38, 42, 56] starting from low = 0 and high = 8. Compare each array[mid] with 25 and update low = mid + 1 or high = mid - 1.'
          : 'Continue narrowing the range past array[6] = 38 down to low = 5, high = 5. Compare array[5] = 31 with 25 and see what happens to low and high so the loop condition low <= high becomes false.';
      }
      return hintLevel === 1
        ? 'You have a good start, though a few key trace details are still missing. Start with low = 0 and high = 8, compute mid = floor((low + high) / 2), and compare array[mid] with 31 step by step.'
        : 'Keep narrowing the remaining range step by step: after each comparison with 31, update low = mid + 1 or high = mid - 1, compute the new mid, and count how many middle elements you inspect.';
  }
}

/**
 * Maps active misconceptions or missing reasoning steps to an exact step and
 * highlighted pointer in BinarySearchVisualizer (array [3, 8, 12, 17, 23, 31, 38, 42, 56]).
 */
export function deriveVisualFocus(
  activeMisconceptions: MisconceptionRecord[],
  missingCoreItems: string[],
  mode: PracticeModeId = 'full_trace',
): TutorVisualFocus {
  const primary = activeMisconceptions[0]?.id;

  if (primary === 'unsorted_array' || primary === 'index_value_confusion') {
    return {
      stepIndex: 0,
      low: 0,
      high: 8,
      mid: null,
      focusElement: 'range',
      title: 'Inspect initial sorted indices (low = 0, high = 8)',
      explanation:
        'Indices 0..8 mark positions in the sorted array [3, 8, 12, 17, 23, 31, 38, 42, 56], while the numbers inside each box are element values.',
    };
  }

  if (primary === 'wrong_boundary_direction' || primary === 'missing_plus_minus_one') {
    return {
      stepIndex: 1,
      low: 0,
      high: 8,
      mid: 4,
      focusElement: 'low',
      title: 'Inspect Iteration 1 boundary update (low -> mid + 1)',
      explanation:
        'At low = 0, high = 8, mid = 4 gives array[4] = 23 < 31. Watch how low shifts to mid + 1 = 5 so indices 0..4 are eliminated.',
    };
  }

  if (primary === 'midpoint_calculation') {
    const missingIter1 = missingCoreItems.some((item) =>
      item.toLowerCase().includes('iteration 1'),
    );
    if (missingIter1 || mode === 'predict_next') {
      return {
        stepIndex: 1,
        low: 0,
        high: 8,
        mid: 4,
        focusElement: 'mid',
        title: 'Inspect midpoint calculation at Iteration 1 (mid = 4)',
        explanation:
          'With low = 0 and high = 8, mid = floor((0 + 8) / 2) = 4, pointing to array[4] = 23.',
      };
    }
    return {
      stepIndex: 2,
      low: 5,
      high: 8,
      mid: 6,
      focusElement: 'mid',
      title: 'Inspect floor midpoint calculation at Iteration 2 (mid = 6)',
      explanation:
        'With low = 5 and high = 8, floor((5 + 8) / 2) = floor(6.5) = 6, pointing to array[6] = 38.',
    };
  }

  if (primary === 'range_elimination') {
    return {
      stepIndex: 1,
      low: 0,
      high: 8,
      mid: 4,
      focusElement: 'range',
      title: 'Inspect range halving after array[4] = 23 < 31',
      explanation:
        'Because the array is sorted, 23 < 31 rules out index 4 and every smaller element at indices 0..3 in a single step.',
    };
  }

  if (primary === 'index_vs_count_confusion' || primary === 'termination_condition') {
    return {
      stepIndex: 3,
      low: 5,
      high: 5,
      mid: 5,
      focusElement: 'mid',
      title: 'Inspect final single-element range (low = 5, high = 5, mid = 5)',
      explanation:
        'When low = 5 and high = 5 (low <= high is still true), Iteration 3 checks array[5] = 31: index is 5, and total middle elements inspected is 3.',
    };
  }

  // No explicit misconception detected -> derive focus from the earliest missing step
  const missingJoined = missingCoreItems.join(' ').toLowerCase();
  if (missingJoined.includes('initial')) {
    return {
      stepIndex: 0,
      low: 0,
      high: 8,
      mid: null,
      focusElement: 'range',
      title: 'Inspect initial search bounds (low = 0, high = 8)',
      explanation:
        'Binary Search starts with low = 0 and high = 8 spanning all 9 zero-based indices.',
    };
  }
  if (
    mode === 'predict_next' ||
    mode === 'find_mistake' ||
    mode === 'explain_reasoning' ||
    missingJoined.includes('iteration 1') ||
    missingJoined.includes('first comparison')
  ) {
    return {
      stepIndex: 1,
      low: 0,
      high: 8,
      mid: 4,
      focusElement: 'mid',
      title: 'Inspect Iteration 1 (low = 0, high = 8, mid = 4)',
      explanation:
        'Compare array[4] = 23 with 31 to see why the left half [0..4] is discarded and low updates to 5.',
    };
  }
  if (
    missingJoined.includes('iteration 2') ||
    missingJoined.includes('second comparison')
  ) {
    return {
      stepIndex: 2,
      low: 5,
      high: 8,
      mid: 6,
      focusElement: 'high',
      title: 'Inspect Iteration 2 (low = 5, high = 8, mid = 6)',
      explanation:
        'In range [5..8], mid = floor((5 + 8) / 2) = 6 gives array[6] = 38 > 31, shifting high to mid - 1 = 5.',
    };
  }

  return {
    stepIndex: 3,
    low: 5,
    high: 5,
    mid: 5,
    focusElement: 'mid',
    title: 'Inspect Iteration 3 convergence (low = 5, high = 5, mid = 5)',
    explanation:
      'In range [5..5], mid = 5 checks array[5] = 31 (3 middle elements inspected in total).',
  };
}
