import type {
  CodeExecutionTraceStep,
  CodingExecutionResponse,
  CodingLabMode,
  CodingLanguage,
  CodingTestCaseResult,
} from '../src/types/codingLab.ts';
import { CODING_LAB_TEST_CASES } from '../src/data/codingLabContent.ts';

export const MAX_CODE_LENGTH = 8_000;
export const DEFAULT_MAX_LOOP_ITERATIONS = 100;
export const DEFAULT_MAX_STEPS = 600;
export const DEFAULT_TIMEOUT_MS = 100;

export const EXECUTION_ENGINE_LABEL =
  'Safe Educational Evaluator (Isolated AST Interpreter · No Server Shell or Eval)';

export interface EvaluatorOptions {
  maxLoopIterations?: number;
  maxSteps?: number;
  timeoutMs?: number;
}

class ParseSyntaxError extends Error {
  line: number;

  constructor(message: string, line: number) {
    super(message);
    this.name = 'ParseSyntaxError';
    this.line = line;
  }
}

class EvalRuntimeError extends Error {
  kind: 'runtime' | 'infinite_loop' | 'timeout';

  constructor(
    message: string,
    kind: 'runtime' | 'infinite_loop' | 'timeout' = 'runtime',
  ) {
    super(message);
    this.name = 'EvalRuntimeError';
    this.kind = kind;
  }
}

// Disallowed constructs for strict educational scope & zero unsafe capability surface
const DISALLOWED_CONSTRUCTS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\b(import|from\s+\w+\s+import)\b/,
    reason: 'External imports are disabled in this isolated Binary Search evaluator.',
  },
  {
    pattern: /\b(eval|exec|compile|__import__|open|input|globals|locals|getattr|setattr)\s*\(/,
    reason: 'Dynamic execution, I/O, and reflection calls are disabled for security.',
  },
  {
    pattern: /\b(Runtime|ProcessBuilder|System|Thread|ClassLoader|File|Files|Socket|URL|HttpClient)\b/,
    reason: 'System, process, file, and network APIs are disabled in this isolated evaluator.',
  },
  {
    pattern: /\b(os|sys|subprocess|socket|urllib|requests|shutil|pathlib)\s*\./,
    reason: 'Operating system, filesystem, and network modules are disabled.',
  },
  {
    pattern: /\b(process\.env|require\s*\(|child_process|globalThis)\b/,
    reason: 'Host runtime access is disabled in this isolated evaluator.',
  },
];

function checkDisallowedConstructs(code: string): { reason: string; line: number } | null {
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    // Strip single-line comments before checking
    const uncommented = rawLine
      .replace(/\/\/.*$/, '')
      .replace(/#.*$/, '');
    for (const rule of DISALLOWED_CONSTRUCTS) {
      if (rule.pattern.test(uncommented)) {
        return { reason: rule.reason, line: i + 1 };
      }
    }
  }
  return null;
}

// ==================== Expression AST & Tokenizer ====================

type ExprNode =
  | { type: 'number'; value: number; isInt: boolean }
  | { type: 'boolean'; value: boolean }
  | { type: 'ident'; name: string }
  | { type: 'index'; target: ExprNode; index: ExprNode }
  | { type: 'length'; target: ExprNode }
  | { type: 'call'; name: string; args: ExprNode[] }
  | { type: 'unary'; op: '-' | '+' | '!'; expr: ExprNode }
  | {
      type: 'binary';
      op:
        | '+'
        | '-'
        | '*'
        | '/'
        | '//'
        | '%'
        | '>>'
        | '>>>'
        | '<'
        | '<='
        | '>'
        | '>='
        | '=='
        | '!='
        | '&&'
        | '||';
      left: ExprNode;
      right: ExprNode;
    };

type StmtNode =
  | { type: 'assign'; name: string; value: ExprNode; line: number }
  | { type: 'multi_assign'; names: string[]; values: ExprNode[]; line: number }
  | { type: 'return'; value: ExprNode; line: number }
  | { type: 'break'; line: number }
  | { type: 'continue'; line: number }
  | {
      type: 'if';
      branches: Array<{ condition: ExprNode; body: StmtNode[]; line: number }>;
      elseBody: StmtNode[];
      line: number;
    }
  | { type: 'while'; condition: ExprNode; body: StmtNode[]; line: number };

interface ParsedFunction {
  language: CodingLanguage;
  arrParam: string;
  targetParam: string;
  body: StmtNode[];
}

interface ExprToken {
  kind: 'number' | 'ident' | 'op' | 'punct' | 'eof';
  value: string;
}

function tokenizeExpr(source: string, line: number): ExprToken[] {
  const tokens: ExprToken[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      let j = i;
      let sawDot = false;
      while (j < source.length && (/[0-9]/.test(source[j]) || (source[j] === '.' && !sawDot))) {
        if (source[j] === '.') sawDot = true;
        j += 1;
      }
      tokens.push({ kind: 'number', value: source.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers and keyword operators
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < source.length && /[A-Za-z0-9_]/.test(source[j])) {
        j += 1;
      }
      const word = source.slice(i, j);
      if (word === 'and') {
        tokens.push({ kind: 'op', value: '&&' });
      } else if (word === 'or') {
        tokens.push({ kind: 'op', value: '||' });
      } else if (word === 'not') {
        tokens.push({ kind: 'op', value: '!' });
      } else {
        tokens.push({ kind: 'ident', value: word });
      }
      i = j;
      continue;
    }

    // 3-char operators
    const three = source.slice(i, i + 3);
    if (three === '>>>') {
      tokens.push({ kind: 'op', value: '>>>' });
      i += 3;
      continue;
    }

    // 2-char operators
    const two = source.slice(i, i + 2);
    if (
      two === '<=' ||
      two === '>=' ||
      two === '==' ||
      two === '!=' ||
      two === '&&' ||
      two === '||' ||
      two === '//' ||
      two === '>>'
    ) {
      tokens.push({ kind: 'op', value: two });
      i += 2;
      continue;
    }

    // 1-char operators
    if ('+-*/%<>!'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch });
      i += 1;
      continue;
    }

    // Punctuation
    if ('()[],.'.includes(ch)) {
      tokens.push({ kind: 'punct', value: ch });
      i += 1;
      continue;
    }

    throw new ParseSyntaxError(
      `Unexpected character "${ch}" in expression on line ${line}.`,
      line,
    );
  }
  tokens.push({ kind: 'eof', value: '' });
  return tokens;
}

class ExprParser {
  private tokens: ExprToken[];
  private pos = 0;
  private line: number;

  constructor(source: string, line: number) {
    this.tokens = tokenizeExpr(source, line);
    this.line = line;
  }

  private peek(): ExprToken {
    return this.tokens[this.pos] ?? { kind: 'eof', value: '' };
  }

  private consume(): ExprToken {
    const tok = this.peek();
    this.pos += 1;
    return tok;
  }

  private expect(kind: ExprToken['kind'], value?: string): ExprToken {
    const tok = this.peek();
    if (tok.kind !== kind || (value !== undefined && tok.value !== value)) {
      throw new ParseSyntaxError(
        `Expected ${value ? `"${value}"` : kind} on line ${this.line}, found "${tok.value || 'end of expression'}".`,
        this.line,
      );
    }
    return this.consume();
  }

  parseFull(): ExprNode {
    const node = this.parseOr();
    if (this.peek().kind !== 'eof') {
      throw new ParseSyntaxError(
        `Unexpected token "${this.peek().value}" in expression on line ${this.line}.`,
        this.line,
      );
    }
    return node;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek().kind === 'op' && this.peek().value === '||') {
      this.consume();
      left = { type: 'binary', op: '||', left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseEquality();
    while (this.peek().kind === 'op' && this.peek().value === '&&') {
      this.consume();
      left = { type: 'binary', op: '&&', left, right: this.parseEquality() };
    }
    return left;
  }

  private parseEquality(): ExprNode {
    let left = this.parseRelational();
    while (
      this.peek().kind === 'op' &&
      (this.peek().value === '==' || this.peek().value === '!=')
    ) {
      const op = this.consume().value as '==' | '!=';
      left = { type: 'binary', op, left, right: this.parseRelational() };
    }
    return left;
  }

  private parseRelational(): ExprNode {
    let left = this.parseShift();
    while (
      this.peek().kind === 'op' &&
      (this.peek().value === '<' ||
        this.peek().value === '<=' ||
        this.peek().value === '>' ||
        this.peek().value === '>=')
    ) {
      const op = this.consume().value as '<' | '<=' | '>' | '>=';
      left = { type: 'binary', op, left, right: this.parseShift() };
    }
    return left;
  }

  private parseShift(): ExprNode {
    let left = this.parseAdditive();
    while (
      this.peek().kind === 'op' &&
      (this.peek().value === '>>' || this.peek().value === '>>>')
    ) {
      const op = this.consume().value as '>>' | '>>>';
      left = { type: 'binary', op, left, right: this.parseAdditive() };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (
      this.peek().kind === 'op' &&
      (this.peek().value === '+' || this.peek().value === '-')
    ) {
      const op = this.consume().value as '+' | '-';
      left = { type: 'binary', op, left, right: this.parseMultiplicative() };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    while (
      this.peek().kind === 'op' &&
      (this.peek().value === '*' ||
        this.peek().value === '/' ||
        this.peek().value === '//' ||
        this.peek().value === '%')
    ) {
      const op = this.consume().value as '*' | '/' | '//' | '%';
      left = { type: 'binary', op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (
      tok.kind === 'op' &&
      (tok.value === '-' || tok.value === '+' || tok.value === '!')
    ) {
      this.consume();
      return {
        type: 'unary',
        op: tok.value as '-' | '+' | '!',
        expr: this.parseUnary(),
      };
    }

    // Java type cast like (int) expr
    if (
      tok.kind === 'punct' &&
      tok.value === '(' &&
      this.tokens[this.pos + 1]?.kind === 'ident' &&
      (this.tokens[this.pos + 1]?.value === 'int' ||
        this.tokens[this.pos + 1]?.value === 'long') &&
      this.tokens[this.pos + 2]?.kind === 'punct' &&
      this.tokens[this.pos + 2]?.value === ')'
    ) {
      this.pos += 3;
      return { type: 'call', name: 'int', args: [this.parseUnary()] };
    }

    return this.parsePostfix();
  }

  private parsePostfix(): ExprNode {
    let node = this.parsePrimary();
    while (true) {
      const tok = this.peek();
      if (tok.kind === 'punct' && tok.value === '[') {
        this.consume();
        const indexExpr = this.parseOr();
        this.expect('punct', ']');
        node = { type: 'index', target: node, index: indexExpr };
        continue;
      }
      if (tok.kind === 'punct' && tok.value === '.') {
        this.consume();
        const prop = this.expect('ident').value;
        if (prop === 'length') {
          node = { type: 'length', target: node };
          continue;
        }
        if (
          node.type === 'ident' &&
          (node.name === 'Math' || node.name === 'math') &&
          (prop === 'floor' || prop === 'ceil')
        ) {
          this.expect('punct', '(');
          const args: ExprNode[] = [];
          if (!(this.peek().kind === 'punct' && this.peek().value === ')')) {
            args.push(this.parseOr());
            while (this.peek().kind === 'punct' && this.peek().value === ',') {
              this.consume();
              args.push(this.parseOr());
            }
          }
          this.expect('punct', ')');
          node = { type: 'call', name: prop, args };
          continue;
        }
        throw new ParseSyntaxError(
          `Unsupported property ".${prop}" on line ${this.line}.`,
          this.line,
        );
      }
      if (tok.kind === 'punct' && tok.value === '(' && node.type === 'ident') {
        this.consume();
        const args: ExprNode[] = [];
        if (!(this.peek().kind === 'punct' && this.peek().value === ')')) {
          args.push(this.parseOr());
          while (this.peek().kind === 'punct' && this.peek().value === ',') {
            this.consume();
            args.push(this.parseOr());
          }
        }
        this.expect('punct', ')');
        if (node.name === 'len') {
          if (args.length !== 1) {
            throw new ParseSyntaxError(
              `len() expects exactly 1 argument on line ${this.line}.`,
              this.line,
            );
          }
          node = { type: 'length', target: args[0] };
          continue;
        }
        if (node.name === 'int' || node.name === 'floor' || node.name === 'ceil') {
          node = { type: 'call', name: node.name, args };
          continue;
        }
        throw new ParseSyntaxError(
          `Unsupported function call "${node.name}()" on line ${this.line}. Use iterative Binary Search with basic operators.`,
          this.line,
        );
      }
      break;
    }
    return node;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();
    if (tok.kind === 'number') {
      this.consume();
      const isInt = !tok.value.includes('.');
      return { type: 'number', value: Number(tok.value), isInt };
    }
    if (tok.kind === 'ident') {
      this.consume();
      if (tok.value === 'true' || tok.value === 'True') {
        return { type: 'boolean', value: true };
      }
      if (tok.value === 'false' || tok.value === 'False') {
        return { type: 'boolean', value: false };
      }
      return { type: 'ident', name: tok.value };
    }
    if (tok.kind === 'punct' && tok.value === '(') {
      this.consume();
      const expr = this.parseOr();
      this.expect('punct', ')');
      return expr;
    }
    throw new ParseSyntaxError(
      `Unexpected token "${tok.value || 'end of line'}" in expression on line ${this.line}.`,
      this.line,
    );
  }
}

function parseExpression(source: string, line: number): ExprNode {
  const trimmed = source.trim();
  if (!trimmed) {
    throw new ParseSyntaxError(`Missing expression on line ${line}.`, line);
  }
  return new ExprParser(trimmed, line).parseFull();
}

// ==================== Java Parser ====================

interface JavaToken {
  kind: 'word' | 'symbol' | 'eof';
  value: string;
  line: number;
}

function stripJavaCommentsPreservingLines(code: string): string {
  let out = '';
  let i = 0;
  while (i < code.length) {
    if (code[i] === '/' && code[i + 1] === '/') {
      while (i < code.length && code[i] !== '\n') {
        i += 1;
      }
      continue;
    }
    if (code[i] === '/' && code[i + 1] === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') out += '\n';
        i += 1;
      }
      i += 2;
      continue;
    }
    out += code[i];
    i += 1;
  }
  return out;
}

function tokenizeJava(code: string): JavaToken[] {
  const cleaned = stripJavaCommentsPreservingLines(code);
  const tokens: JavaToken[] = [];
  let line = 1;
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[A-Za-z0-9_]/.test(ch)) {
      let j = i;
      while (j < cleaned.length && /[A-Za-z0-9_.]/.test(cleaned[j])) {
        // Keep decimal numbers together, stop dot before property access
        if (cleaned[j] === '.' && !/[0-9]/.test(cleaned[j - 1] ?? '')) {
          break;
        }
        j += 1;
      }
      tokens.push({ kind: 'word', value: cleaned.slice(i, j), line });
      i = j;
      continue;
    }

    const three = cleaned.slice(i, i + 3);
    if (three === '>>>') {
      tokens.push({ kind: 'symbol', value: three, line });
      i += 3;
      continue;
    }

    const two = cleaned.slice(i, i + 2);
    if (
      two === '<=' ||
      two === '>=' ||
      two === '==' ||
      two === '!=' ||
      two === '&&' ||
      two === '||' ||
      two === '++' ||
      two === '--' ||
      two === '+=' ||
      two === '-=' ||
      two === '>>'
    ) {
      tokens.push({ kind: 'symbol', value: two, line });
      i += 2;
      continue;
    }

    tokens.push({ kind: 'symbol', value: ch, line });
    i += 1;
  }

  tokens.push({ kind: 'eof', value: '', line });
  return tokens;
}

function parseJavaBinarySearch(code: string): ParsedFunction {
  const cleaned = stripJavaCommentsPreservingLines(code);
  const signatureMatch =
    /(?:public\s+)?(?:static\s+)?int\s+binarySearch\s*\(\s*int\s*(?:\[\s*\]\s*([A-Za-z_]\w*)|([A-Za-z_]\w*)\s*\[\s*\])\s*,\s*int\s+([A-Za-z_]\w*)\s*\)\s*\{/.exec(
      cleaned,
    );

  if (!signatureMatch) {
    throw new ParseSyntaxError(
      'Could not find method signature: public static int binarySearch(int[] arr, int target) { ... }',
      1,
    );
  }

  const arrParam = signatureMatch[1] || signatureMatch[2];
  const targetParam = signatureMatch[3];
  const openBraceIdx = signatureMatch.index + signatureMatch[0].length - 1;

  // Find matching closing brace for binarySearch method
  let depth = 0;
  let closeBraceIdx = -1;
  for (let i = openBraceIdx; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth += 1;
    else if (cleaned[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        closeBraceIdx = i;
        break;
      }
    }
  }

  if (closeBraceIdx === -1) {
    throw new ParseSyntaxError(
      'Unclosed curly brace "{" in binarySearch method.',
      1,
    );
  }

  const prefixLines = cleaned.slice(0, openBraceIdx).split('\n').length - 1;
  const methodInner = cleaned.slice(openBraceIdx + 1, closeBraceIdx);
  const rawTokens = tokenizeJava(methodInner).map((t) => ({
    ...t,
    line: t.line + prefixLines,
  }));

  let pos = 0;
  const peek = (offset = 0): JavaToken =>
    rawTokens[pos + offset] ?? { kind: 'eof', value: '', line: prefixLines + 1 };
  const consume = (): JavaToken => {
    const t = peek();
    pos += 1;
    return t;
  };
  const expectSymbol = (sym: string): JavaToken => {
    const t = peek();
    if (t.kind !== 'symbol' || t.value !== sym) {
      throw new ParseSyntaxError(
        `Expected "${sym}" on line ${t.line}, found "${t.value || 'end of method'}".`,
        t.line,
      );
    }
    return consume();
  };

  const readBalancedParensSource = (): { source: string; line: number } => {
    const open = expectSymbol('(');
    let parenDepth = 1;
    const parts: string[] = [];
    while (pos < rawTokens.length && parenDepth > 0) {
      const t = consume();
      if (t.kind === 'eof') {
        throw new ParseSyntaxError(
          `Unclosed "(" started on line ${open.line}.`,
          open.line,
        );
      }
      if (t.kind === 'symbol' && t.value === '(') {
        parenDepth += 1;
        parts.push('(');
      } else if (t.kind === 'symbol' && t.value === ')') {
        parenDepth -= 1;
        if (parenDepth > 0) parts.push(')');
      } else {
        parts.push(t.value);
      }
    }
    return { source: parts.join(' '), line: open.line };
  };

  const readUntilSemicolonSource = (): { source: string; line: number } => {
    const startLine = peek().line;
    const parts: string[] = [];
    while (pos < rawTokens.length) {
      const t = peek();
      if (t.kind === 'eof') {
        throw new ParseSyntaxError(
          `Missing semicolon ";" on line ${startLine}.`,
          startLine,
        );
      }
      if (t.kind === 'symbol' && t.value === ';') {
        consume();
        return { source: parts.join(' '), line: startLine };
      }
      if (t.kind === 'symbol' && (t.value === '{' || t.value === '}')) {
        throw new ParseSyntaxError(
          `Expected ";" before "${t.value}" on line ${t.line}.`,
          t.line,
        );
      }
      parts.push(consume().value);
    }
    throw new ParseSyntaxError(`Missing semicolon ";" on line ${startLine}.`, startLine);
  };

  const parseBlockOrSingleStmt = (): StmtNode[] => {
    if (peek().kind === 'symbol' && peek().value === '{') {
      consume();
      const stmts: StmtNode[] = [];
      while (peek().kind !== 'eof' && !(peek().kind === 'symbol' && peek().value === '}')) {
        stmts.push(...parseStatement());
      }
      expectSymbol('}');
      return stmts;
    }
    return parseStatement();
  };

  const parseSimpleAssignmentFromParts = (
    raw: string,
    line: number,
  ): StmtNode[] => {
    const trimmed = raw.trim();
    if (!trimmed) return [];

    // Handle optional Java type prefix (final int / int / long / double / var)
    const stripped = trimmed.replace(/^(?:final\s+)?(?:int|long|double|float|var)\s+/, '');
    const hadType = stripped !== trimmed;

    // Handle comma-separated declarations like: int low = 0, high = arr.length - 1
    if (hadType && stripped.includes(',')) {
      const segments = splitTopLevelCommas(stripped);
      const result: StmtNode[] = [];
      for (const seg of segments) {
        result.push(...parseSimpleAssignmentFromParts(seg, line));
      }
      return result;
    }

    // ++ / --
    const incMatch = /^([A-Za-z_]\w*)\s*(\+\+|--)$/.exec(stripped);
    if (incMatch) {
      const name = incMatch[1];
      const op = incMatch[2] === '++' ? '+' : '-';
      return [
        {
          type: 'assign',
          name,
          value: {
            type: 'binary',
            op,
            left: { type: 'ident', name },
            right: { type: 'number', value: 1, isInt: true },
          },
          line,
        },
      ];
    }

    // += / -=
    const compoundMatch = /^([A-Za-z_]\w*)\s*(\+=|-=)\s*(.+)$/.exec(stripped);
    if (compoundMatch) {
      const name = compoundMatch[1];
      const op = compoundMatch[2] === '+=' ? '+' : '-';
      return [
        {
          type: 'assign',
          name,
          value: {
            type: 'binary',
            op,
            left: { type: 'ident', name },
            right: parseExpression(compoundMatch[3], line),
          },
          line,
        },
      ];
    }

    // Standard assignment: name = expr
    const assignMatch = /^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(stripped);
    if (assignMatch) {
      return [
        {
          type: 'assign',
          name: assignMatch[1],
          value: parseExpression(assignMatch[2], line),
          line,
        },
      ];
    }

    // Bare declaration like `int mid;` -> initialize to 0
    const bareDeclMatch = /^([A-Za-z_]\w*)$/.exec(stripped);
    if (hadType && bareDeclMatch) {
      return [
        {
          type: 'assign',
          name: bareDeclMatch[1],
          value: { type: 'number', value: 0, isInt: true },
          line,
        },
      ];
    }

    throw new ParseSyntaxError(
      `Could not parse statement "${trimmed}" on line ${line}.`,
      line,
    );
  };

  const parseStatement = (): StmtNode[] => {
    const t = peek();
    if (t.kind === 'symbol' && t.value === ';') {
      consume();
      return [];
    }

    if (t.kind === 'word' && t.value === 'return') {
      consume();
      const { source, line } = readUntilSemicolonSource();
      return [{ type: 'return', value: parseExpression(source, line), line }];
    }

    if (t.kind === 'word' && t.value === 'break') {
      consume();
      expectSymbol(';');
      return [{ type: 'break', line: t.line }];
    }

    if (t.kind === 'word' && t.value === 'continue') {
      consume();
      expectSymbol(';');
      return [{ type: 'continue', line: t.line }];
    }

    if (t.kind === 'word' && t.value === 'while') {
      consume();
      const { source, line } = readBalancedParensSource();
      const condition = parseExpression(source, line);
      const body = parseBlockOrSingleStmt();
      return [{ type: 'while', condition, body, line: t.line }];
    }

    if (t.kind === 'word' && t.value === 'if') {
      consume();
      const firstCond = readBalancedParensSource();
      const firstBody = parseBlockOrSingleStmt();
      const branches: Array<{ condition: ExprNode; body: StmtNode[]; line: number }> = [
        {
          condition: parseExpression(firstCond.source, firstCond.line),
          body: firstBody,
          line: t.line,
        },
      ];
      let elseBody: StmtNode[] = [];

      while (peek().kind === 'word' && peek().value === 'else') {
        consume();
        if (peek().kind === 'word' && peek().value === 'if') {
          const elifTok = consume();
          const cond = readBalancedParensSource();
          const body = parseBlockOrSingleStmt();
          branches.push({
            condition: parseExpression(cond.source, cond.line),
            body,
            line: elifTok.line,
          });
        } else {
          elseBody = parseBlockOrSingleStmt();
          break;
        }
      }

      return [{ type: 'if', branches, elseBody, line: t.line }];
    }

    // Variable declaration or assignment
    const { source, line } = readUntilSemicolonSource();
    return parseSimpleAssignmentFromParts(source, line);
  };

  const body: StmtNode[] = [];
  while (peek().kind !== 'eof') {
    body.push(...parseStatement());
  }

  return {
    language: 'java',
    arrParam,
    targetParam,
    body,
  };
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(input.slice(start).trim());
  return parts.filter((s) => s.length > 0);
}

// ==================== Python Parser ====================

interface PythonLine {
  lineNumber: number;
  indent: number;
  text: string;
}

function parsePythonBinarySearch(code: string): ParsedFunction {
  const rawLines = code.split(/\r?\n/);
  const logicalLines: PythonLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const expanded = rawLines[i].replace(/\t/g, '    ');
    const withoutComment = expanded.replace(/#.*$/, '');
    const trimmed = withoutComment.trim();
    if (!trimmed) continue;
    const indent = withoutComment.length - withoutComment.trimStart().length;
    logicalLines.push({
      lineNumber: i + 1,
      indent,
      text: trimmed,
    });
  }

  const defIdx = logicalLines.findIndex((l) =>
    /^def\s+binary_search\s*\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*\)\s*:$/.test(
      l.text,
    ),
  );

  if (defIdx === -1) {
    throw new ParseSyntaxError(
      'Could not find function signature: def binary_search(arr, target):',
      1,
    );
  }

  const defLine = logicalLines[defIdx];
  const defMatch =
    /^def\s+binary_search\s*\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*\)\s*:$/.exec(
      defLine.text,
    )!;
  const arrParam = defMatch[1];
  const targetParam = defMatch[2];

  const bodyLines: PythonLine[] = [];
  for (let i = defIdx + 1; i < logicalLines.length; i++) {
    if (logicalLines[i].indent <= defLine.indent) {
      break;
    }
    bodyLines.push(logicalLines[i]);
  }

  if (bodyLines.length === 0) {
    throw new ParseSyntaxError(
      'binary_search function body is empty.',
      defLine.lineNumber,
    );
  }

  let idx = 0;

  const parseSuite = (expectedIndent: number): StmtNode[] => {
    const stmts: StmtNode[] = [];

    while (idx < bodyLines.length) {
      const current = bodyLines[idx];
      if (current.indent < expectedIndent) {
        break;
      }
      if (current.indent > expectedIndent) {
        throw new ParseSyntaxError(
          `Unexpected indentation on line ${current.lineNumber}.`,
          current.lineNumber,
        );
      }

      const text = current.text;
      const line = current.lineNumber;

      if (text === 'pass') {
        idx += 1;
        continue;
      }
      if (text === 'break') {
        idx += 1;
        stmts.push({ type: 'break', line });
        continue;
      }
      if (text === 'continue') {
        idx += 1;
        stmts.push({ type: 'continue', line });
        continue;
      }

      if (text.startsWith('return ')) {
        idx += 1;
        stmts.push({
          type: 'return',
          value: parseExpression(text.slice(7), line),
          line,
        });
        continue;
      }

      if (text.startsWith('while ')) {
        if (!text.endsWith(':')) {
          throw new ParseSyntaxError(
            `Missing ":" at the end of while statement on line ${line}.`,
            line,
          );
        }
        const condExpr = parseExpression(text.slice(6, -1), line);
        idx += 1;
        if (idx >= bodyLines.length || bodyLines[idx].indent <= expectedIndent) {
          throw new ParseSyntaxError(
            `Expected an indented block after while on line ${line}.`,
            line,
          );
        }
        const childBody = parseSuite(bodyLines[idx].indent);
        stmts.push({ type: 'while', condition: condExpr, body: childBody, line });
        continue;
      }

      if (text.startsWith('if ')) {
        if (!text.endsWith(':')) {
          throw new ParseSyntaxError(
            `Missing ":" at the end of if statement on line ${line}.`,
            line,
          );
        }
        const firstCond = parseExpression(text.slice(3, -1), line);
        idx += 1;
        if (idx >= bodyLines.length || bodyLines[idx].indent <= expectedIndent) {
          throw new ParseSyntaxError(
            `Expected an indented block after if on line ${line}.`,
            line,
          );
        }
        const firstBody = parseSuite(bodyLines[idx].indent);
        const branches: Array<{ condition: ExprNode; body: StmtNode[]; line: number }> = [
          { condition: firstCond, body: firstBody, line },
        ];
        let elseBody: StmtNode[] = [];

        while (idx < bodyLines.length && bodyLines[idx].indent === expectedIndent) {
          const nextLine = bodyLines[idx];
          if (nextLine.text.startsWith('elif ')) {
            if (!nextLine.text.endsWith(':')) {
              throw new ParseSyntaxError(
                `Missing ":" at the end of elif statement on line ${nextLine.lineNumber}.`,
                nextLine.lineNumber,
              );
            }
            const cond = parseExpression(
              nextLine.text.slice(5, -1),
              nextLine.lineNumber,
            );
            idx += 1;
            if (idx >= bodyLines.length || bodyLines[idx].indent <= expectedIndent) {
              throw new ParseSyntaxError(
                `Expected an indented block after elif on line ${nextLine.lineNumber}.`,
                nextLine.lineNumber,
              );
            }
            const branchBody = parseSuite(bodyLines[idx].indent);
            branches.push({ condition: cond, body: branchBody, line: nextLine.lineNumber });
          } else if (nextLine.text === 'else:') {
            idx += 1;
            if (idx >= bodyLines.length || bodyLines[idx].indent <= expectedIndent) {
              throw new ParseSyntaxError(
                `Expected an indented block after else on line ${nextLine.lineNumber}.`,
                nextLine.lineNumber,
              );
            }
            elseBody = parseSuite(bodyLines[idx].indent);
            break;
          } else {
            break;
          }
        }

        stmts.push({ type: 'if', branches, elseBody, line });
        continue;
      }

      if (text.startsWith('elif ') || text === 'else:') {
        throw new ParseSyntaxError(
          `Unexpected "${text}" without matching "if" on line ${line}.`,
          line,
        );
      }

      // Compound assignment += / -=
      const compoundMatch = /^([A-Za-z_]\w*)\s*(\+=|-=)\s*(.+)$/.exec(text);
      if (compoundMatch) {
        idx += 1;
        const name = compoundMatch[1];
        const op = compoundMatch[2] === '+=' ? '+' : '-';
        stmts.push({
          type: 'assign',
          name,
          value: {
            type: 'binary',
            op,
            left: { type: 'ident', name },
            right: parseExpression(compoundMatch[3], line),
          },
          line,
        });
        continue;
      }

      // Tuple assignment: low, high = 0, len(arr) - 1
      const assignIdx = findSingleEqualsIndex(text);
      if (assignIdx !== -1) {
        const lhs = text.slice(0, assignIdx).trim();
        const rhs = text.slice(assignIdx + 1).trim();
        idx += 1;

        if (lhs.includes(',')) {
          const names = lhs.split(',').map((s) => s.trim());
          const rhsParts = splitTopLevelCommas(rhs);
          if (
            names.some((n) => !/^[A-Za-z_]\w*$/.test(n)) ||
            names.length !== rhsParts.length
          ) {
            throw new ParseSyntaxError(
              `Invalid tuple assignment on line ${line}.`,
              line,
            );
          }
          stmts.push({
            type: 'multi_assign',
            names,
            values: rhsParts.map((part) => parseExpression(part, line)),
            line,
          });
          continue;
        }

        if (!/^[A-Za-z_]\w*$/.test(lhs)) {
          throw new ParseSyntaxError(
            `Invalid assignment target "${lhs}" on line ${line}.`,
            line,
          );
        }

        stmts.push({
          type: 'assign',
          name: lhs,
          value: parseExpression(rhs, line),
          line,
        });
        continue;
      }

      throw new ParseSyntaxError(
        `Unsupported or invalid Python statement "${text}" on line ${line}.`,
        line,
      );
    }

    return stmts;
  };

  const body = parseSuite(bodyLines[0].indent);

  return {
    language: 'python',
    arrParam,
    targetParam,
    body,
  };
}

function findSingleEqualsIndex(line: string): number {
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === '=' && depth === 0) {
      const prev = line[i - 1];
      const next = line[i + 1];
      if (
        prev !== '=' &&
        prev !== '!' &&
        prev !== '<' &&
        prev !== '>' &&
        prev !== '+' &&
        prev !== '-' &&
        next !== '='
      ) {
        return i;
      }
    }
  }
  return -1;
}

// ==================== Safe Isolated AST Interpreter ====================

type RuntimeVal =
  | { kind: 'number'; value: number; isInt: boolean }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'array'; value: readonly number[] };

interface ExecutionSignal {
  type: 'normal' | 'return' | 'break' | 'continue';
  value?: number;
}

function readPointerFromEnv(
  env: Map<string, RuntimeVal>,
  candidates: readonly string[],
): number | null {
  for (const name of candidates) {
    const entry = env.get(name);
    if (entry && entry.kind === 'number' && Number.isFinite(entry.value)) {
      return entry.value;
    }
  }
  return null;
}

function executeParsedFunction(
  fn: ParsedFunction,
  arr: readonly number[],
  target: number,
  options: Required<EvaluatorOptions>,
  captureTrace: boolean,
): {
  result: number;
  iterationsExecuted: number;
  trace: CodeExecutionTraceStep[];
} {
  const env = new Map<string, RuntimeVal>();
  env.set(fn.arrParam, { kind: 'array', value: arr });
  env.set(fn.targetParam, { kind: 'number', value: target, isInt: true });

  const startMs = Date.now();
  let steps = 0;
  let totalLoopIterations = 0;
  const trace: CodeExecutionTraceStep[] = [];

  const checkBudgets = () => {
    steps += 1;
    if (Date.now() - startMs > options.timeoutMs) {
      throw new EvalRuntimeError(
        `Execution timed out after ${options.timeoutMs}ms. Check your loop condition and boundary updates.`,
        'timeout',
      );
    }
    if (steps > options.maxSteps) {
      throw new EvalRuntimeError(
        `Execution stopped after exceeding the safety limit (${options.maxSteps} operations). Your loop may not be narrowing the search range.`,
        'infinite_loop',
      );
    }
  };

  const evalExpr = (node: ExprNode): RuntimeVal => {
    checkBudgets();

    switch (node.type) {
      case 'number':
        return { kind: 'number', value: node.value, isInt: node.isInt };
      case 'boolean':
        return { kind: 'boolean', value: node.value };
      case 'ident': {
        const val = env.get(node.name);
        if (!val) {
          throw new EvalRuntimeError(
            fn.language === 'java'
              ? `Cannot find symbol: variable "${node.name}" was used before initialization.`
              : `NameError: name '${node.name}' is not defined.`,
          );
        }
        return val;
      }
      case 'length': {
        const targetVal = evalExpr(node.target);
        if (targetVal.kind !== 'array') {
          throw new EvalRuntimeError('Length can only be read on the input array.');
        }
        return { kind: 'number', value: targetVal.value.length, isInt: true };
      }
      case 'index': {
        const targetVal = evalExpr(node.target);
        const idxVal = evalExpr(node.index);
        if (targetVal.kind !== 'array') {
          throw new EvalRuntimeError('Indexing is only supported on the input array.');
        }
        if (idxVal.kind !== 'number' || !Number.isFinite(idxVal.value)) {
          throw new EvalRuntimeError('Array index must be a valid integer.');
        }
        if (fn.language === 'python' && !idxVal.isInt) {
          throw new EvalRuntimeError(
            `TypeError: list indices must be integers, not float (${idxVal.value}). Use integer division "//" instead of "/".`,
          );
        }
        const index = Math.trunc(idxVal.value);
        if (index < 0 || index >= targetVal.value.length) {
          throw new EvalRuntimeError(
            fn.language === 'java'
              ? `ArrayIndexOutOfBoundsException: Index ${index} out of bounds for length ${targetVal.value.length}.`
              : `IndexError: list index ${index} out of range (length ${targetVal.value.length}).`,
          );
        }
        return { kind: 'number', value: targetVal.value[index], isInt: true };
      }
      case 'call': {
        if (node.args.length !== 1) {
          throw new EvalRuntimeError(`${node.name}() expects 1 numeric argument.`);
        }
        const arg = evalExpr(node.args[0]);
        if (arg.kind !== 'number') {
          throw new EvalRuntimeError(`${node.name}() requires a numeric argument.`);
        }
        if (node.name === 'floor') {
          return { kind: 'number', value: Math.floor(arg.value), isInt: true };
        }
        if (node.name === 'ceil') {
          return { kind: 'number', value: Math.ceil(arg.value), isInt: true };
        }
        if (node.name === 'int') {
          return { kind: 'number', value: Math.trunc(arg.value), isInt: true };
        }
        throw new EvalRuntimeError(`Unsupported helper "${node.name}".`);
      }
      case 'unary': {
        const v = evalExpr(node.expr);
        if (node.op === '!') {
          const truthy =
            v.kind === 'boolean' ? v.value : v.kind === 'number' ? v.value !== 0 : true;
          return { kind: 'boolean', value: !truthy };
        }
        if (v.kind !== 'number') {
          throw new EvalRuntimeError(`Unary "${node.op}" requires a numeric operand.`);
        }
        return {
          kind: 'number',
          value: node.op === '-' ? -v.value : +v.value,
          isInt: v.isInt,
        };
      }
      case 'binary': {
        if (node.op === '&&') {
          const left = evalExpr(node.left);
          const leftBool =
            left.kind === 'boolean' ? left.value : left.kind === 'number' ? left.value !== 0 : true;
          if (!leftBool) return { kind: 'boolean', value: false };
          const right = evalExpr(node.right);
          const rightBool =
            right.kind === 'boolean' ? right.value : right.kind === 'number' ? right.value !== 0 : true;
          return { kind: 'boolean', value: rightBool };
        }
        if (node.op === '||') {
          const left = evalExpr(node.left);
          const leftBool =
            left.kind === 'boolean' ? left.value : left.kind === 'number' ? left.value !== 0 : true;
          if (leftBool) return { kind: 'boolean', value: true };
          const right = evalExpr(node.right);
          const rightBool =
            right.kind === 'boolean' ? right.value : right.kind === 'number' ? right.value !== 0 : true;
          return { kind: 'boolean', value: rightBool };
        }

        const left = evalExpr(node.left);
        const right = evalExpr(node.right);
        if (left.kind !== 'number' || right.kind !== 'number') {
          throw new EvalRuntimeError(
            `Operator "${node.op}" requires numeric operands.`,
          );
        }

        switch (node.op) {
          case '+':
            return {
              kind: 'number',
              value: left.value + right.value,
              isInt: left.isInt && right.isInt,
            };
          case '-':
            return {
              kind: 'number',
              value: left.value - right.value,
              isInt: left.isInt && right.isInt,
            };
          case '*':
            return {
              kind: 'number',
              value: left.value * right.value,
              isInt: left.isInt && right.isInt,
            };
          case '/':
            if (right.value === 0) {
              throw new EvalRuntimeError(
                fn.language === 'java'
                  ? 'ArithmeticException: / by zero.'
                  : 'ZeroDivisionError: division by zero.',
              );
            }
            if (fn.language === 'java' && left.isInt && right.isInt) {
              return {
                kind: 'number',
                value: Math.trunc(left.value / right.value),
                isInt: true,
              };
            }
            return {
              kind: 'number',
              value: left.value / right.value,
              isInt: false,
            };
          case '//':
            if (right.value === 0) {
              throw new EvalRuntimeError('ZeroDivisionError: integer division by zero.');
            }
            return {
              kind: 'number',
              value: Math.floor(left.value / right.value),
              isInt: true,
            };
          case '%':
            if (right.value === 0) {
              throw new EvalRuntimeError('Division by zero in modulo operation.');
            }
            return {
              kind: 'number',
              value: left.value % right.value,
              isInt: left.isInt && right.isInt,
            };
          case '>>':
            return {
              kind: 'number',
              value: Math.trunc(left.value) >> Math.trunc(right.value),
              isInt: true,
            };
          case '>>>':
            return {
              kind: 'number',
              value: Math.trunc(left.value) >>> Math.trunc(right.value),
              isInt: true,
            };
          case '<':
            return { kind: 'boolean', value: left.value < right.value };
          case '<=':
            return { kind: 'boolean', value: left.value <= right.value };
          case '>':
            return { kind: 'boolean', value: left.value > right.value };
          case '>=':
            return { kind: 'boolean', value: left.value >= right.value };
          case '==':
            return { kind: 'boolean', value: left.value === right.value };
          case '!=':
            return { kind: 'boolean', value: left.value !== right.value };
        }
      }
    }
  };

  const isTruthy = (v: RuntimeVal): boolean => {
    if (v.kind === 'boolean') return v.value;
    if (v.kind === 'number') return v.value !== 0;
    return true;
  };

  const execBlock = (stmts: StmtNode[]): ExecutionSignal => {
    for (const stmt of stmts) {
      checkBudgets();

      switch (stmt.type) {
        case 'assign': {
          const val = evalExpr(stmt.value);
          env.set(stmt.name, val);
          break;
        }
        case 'multi_assign': {
          const evaluated = stmt.values.map((v) => evalExpr(v));
          for (let i = 0; i < stmt.names.length; i++) {
            env.set(stmt.names[i], evaluated[i]);
          }
          break;
        }
        case 'return': {
          const val = evalExpr(stmt.value);
          if (val.kind !== 'number' || !Number.isFinite(val.value)) {
            throw new EvalRuntimeError('Binary Search must return an integer index or -1.');
          }
          return { type: 'return', value: Math.trunc(val.value) };
        }
        case 'break':
          return { type: 'break' };
        case 'continue':
          return { type: 'continue' };
        case 'if': {
          let matched = false;
          for (const branch of stmt.branches) {
            if (isTruthy(evalExpr(branch.condition))) {
              matched = true;
              const sig = execBlock(branch.body);
              if (sig.type !== 'normal') return sig;
              break;
            }
          }
          if (!matched && stmt.elseBody.length > 0) {
            const sig = execBlock(stmt.elseBody);
            if (sig.type !== 'normal') return sig;
          }
          break;
        }
        case 'while': {
          let localIter = 0;
          while (isTruthy(evalExpr(stmt.condition))) {
            localIter += 1;
            totalLoopIterations += 1;
            if (totalLoopIterations > options.maxLoopIterations) {
              throw new EvalRuntimeError(
                `Possible infinite loop detected: exceeded ${options.maxLoopIterations} iterations. Verify that low = mid + 1 or high = mid - 1 strictly shrinks the search range.`,
                'infinite_loop',
              );
            }

            const lowBefore = readPointerFromEnv(env, ['low', 'left', 'l', 'start']);
            const highBefore = readPointerFromEnv(env, ['high', 'right', 'r', 'end']);

            const sig = execBlock(stmt.body);

            if (captureTrace && trace.length < 12) {
              const midVal = readPointerFromEnv(env, ['mid', 'middle', 'm']);
              const lowAfter = readPointerFromEnv(env, ['low', 'left', 'l', 'start']);
              const highAfter = readPointerFromEnv(env, ['high', 'right', 'r', 'end']);
              const validIndex =
                midVal !== null &&
                Number.isInteger(midVal) &&
                midVal >= 0 &&
                midVal < arr.length;
              const arrVal = validIndex ? arr[midVal] : null;

              let note = '';
              if (sig.type === 'return') {
                note = `Returned ${sig.value}`;
              } else if (lowAfter !== lowBefore || highAfter !== highBefore) {
                note = `Updated range to low = ${lowAfter ?? '?'}, high = ${highAfter ?? '?'}`;
              } else {
                note = 'Boundaries did not change during this iteration';
              }

              trace.push({
                iteration: localIter,
                low: lowBefore,
                high: highBefore,
                mid: midVal,
                arrayValue: arrVal,
                nextLow: lowAfter,
                nextHigh: highAfter,
                note,
              });
            }

            if (sig.type === 'return') return sig;
            if (sig.type === 'break') break;
          }
          break;
        }
      }
    }
    return { type: 'normal' };
  };

  const outcome = execBlock(fn.body);
  if (outcome.type === 'return' && outcome.value !== undefined) {
    return {
      result: outcome.value,
      iterationsExecuted: totalLoopIterations,
      trace,
    };
  }

  throw new EvalRuntimeError(
    'Function exited without returning a value. Make sure to return the found index or -1.',
  );
}

/**
 * Authoritative Safe Educational Binary Search Evaluator.
 * Parses Java or Python Binary Search into an AST and evaluates deterministically
 * against the required test cases with zero eval, zero shell execution,
 * strict step/iteration/time limits, and hidden test gating.
 */
export function evaluateCodingLabSubmission(params: {
  language: CodingLanguage;
  mode: CodingLabMode;
  action: 'run' | 'submit';
  code: string;
  options?: EvaluatorOptions;
}): CodingExecutionResponse {
  const { language, mode, action, code } = params;
  const resolvedOptions: Required<EvaluatorOptions> = {
    maxLoopIterations:
      params.options?.maxLoopIterations ?? DEFAULT_MAX_LOOP_ITERATIONS,
    maxSteps: params.options?.maxSteps ?? DEFAULT_MAX_STEPS,
    timeoutMs: params.options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  };

  const revealHidden = action === 'submit';
  const casesToRun = revealHidden
    ? CODING_LAB_TEST_CASES
    : CODING_LAB_TEST_CASES.filter((tc) => !tc.isHidden);
  const totalHidden = CODING_LAB_TEST_CASES.filter((tc) => tc.isHidden).length;

  const makeCompileErrorResponse = (
    message: string,
    line: number | null,
  ): CodingExecutionResponse => ({
    language,
    mode,
    action,
    executionEngine: 'safe_educational_evaluator',
    executionEngineLabel: EXECUTION_ENGINE_LABEL,
    compileError: message,
    compileErrorLine: line,
    allPassed: false,
    passedCount: 0,
    totalCount: casesToRun.length,
    visibleResults: [],
    hiddenSummary: {
      totalHidden,
      revealed: revealHidden,
      ...(revealHidden ? { passedHidden: 0 } : {}),
    },
    traceForOfficialProblem: [],
    timedOut: false,
    infiniteLoopDetected: false,
  });

  if (typeof code !== 'string' || code.trim().length === 0) {
    return makeCompileErrorResponse('Please enter your Binary Search code before running tests.', 1);
  }

  if (code.length > MAX_CODE_LENGTH) {
    return makeCompileErrorResponse(
      `Code exceeds the ${MAX_CODE_LENGTH}-character safety limit. Please keep your implementation concise.`,
      1,
    );
  }

  const securityViolation = checkDisallowedConstructs(code);
  if (securityViolation) {
    return makeCompileErrorResponse(
      `Blocked on line ${securityViolation.line}: ${securityViolation.reason}`,
      securityViolation.line,
    );
  }

  let parsed: ParsedFunction;
  try {
    parsed =
      language === 'java'
        ? parseJavaBinarySearch(code)
        : parsePythonBinarySearch(code);
  } catch (error) {
    if (error instanceof ParseSyntaxError) {
      return makeCompileErrorResponse(error.message, error.line);
    }
    return makeCompileErrorResponse(
      'Unable to parse your Binary Search code. Please check your syntax and try again.',
      1,
    );
  }

  const results: CodingTestCaseResult[] = [];
  let traceForOfficialProblem: CodeExecutionTraceStep[] = [];
  let timedOut = false;
  let infiniteLoopDetected = false;

  for (const tc of casesToRun) {
    const isOfficialTest1 = tc.id === 'test-1';
    try {
      const execResult = executeParsedFunction(
        parsed,
        tc.array,
        tc.target,
        resolvedOptions,
        isOfficialTest1,
      );
      if (isOfficialTest1) {
        traceForOfficialProblem = execResult.trace;
      }
      const passed = execResult.result === tc.expected;
      results.push({
        id: tc.id,
        name: tc.name,
        isHidden: tc.isHidden,
        array: [...tc.array],
        target: tc.target,
        expected: tc.expected,
        actual: execResult.result,
        passed,
        iterationsExecuted: execResult.iterationsExecuted,
      });
    } catch (error) {
      if (error instanceof EvalRuntimeError) {
        if (error.kind === 'timeout') timedOut = true;
        if (error.kind === 'infinite_loop') infiniteLoopDetected = true;
        results.push({
          id: tc.id,
          name: tc.name,
          isHidden: tc.isHidden,
          array: [...tc.array],
          target: tc.target,
          expected: tc.expected,
          actual: null,
          passed: false,
          runtimeError: error.message,
          iterationsExecuted: 0,
        });
      } else {
        results.push({
          id: tc.id,
          name: tc.name,
          isHidden: tc.isHidden,
          array: [...tc.array],
          target: tc.target,
          expected: tc.expected,
          actual: null,
          passed: false,
          runtimeError: 'An unexpected runtime error occurred while evaluating this test case.',
          iterationsExecuted: 0,
        });
      }
    }
  }

  const passedCount = results.filter((r) => r.passed).length;
  const passedHidden = revealHidden
    ? results.filter((r) => r.isHidden && r.passed).length
    : undefined;

  return {
    language,
    mode,
    action,
    executionEngine: 'safe_educational_evaluator',
    executionEngineLabel: EXECUTION_ENGINE_LABEL,
    compileError: null,
    compileErrorLine: null,
    allPassed: passedCount === results.length && results.length > 0,
    passedCount,
    totalCount: results.length,
    visibleResults: results,
    hiddenSummary: {
      totalHidden,
      revealed: revealHidden,
      ...(revealHidden ? { passedHidden } : {}),
    },
    traceForOfficialProblem,
    timedOut,
    infiniteLoopDetected,
  };
}
