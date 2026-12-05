import { useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, SyntheticEvent, UIEvent } from 'react';
import type { CodingLanguage } from '../types/codingLab';

interface CodeEditorProps {
  code: string;
  language: CodingLanguage;
  onChange: (nextCode: string) => void;
  errorLine?: number | null;
  disabled?: boolean;
  onRunShortcut?: () => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
}

type TokenKind =
  | 'plain'
  | 'comment'
  | 'keyword'
  | 'builtin'
  | 'number'
  | 'string'
  | 'operator';

interface CodeToken {
  kind: TokenKind;
  value: string;
}

const JAVA_KEYWORDS = new Set([
  'public',
  'private',
  'protected',
  'class',
  'static',
  'final',
  'int',
  'long',
  'double',
  'float',
  'boolean',
  'void',
  'if',
  'else',
  'while',
  'for',
  'return',
  'break',
  'continue',
  'true',
  'false',
  'null',
]);

const PYTHON_KEYWORDS = new Set([
  'def',
  'if',
  'elif',
  'else',
  'while',
  'for',
  'in',
  'return',
  'break',
  'continue',
  'and',
  'or',
  'not',
  'pass',
  'True',
  'False',
  'None',
]);

const BUILTINS = new Set([
  'binarySearch',
  'binary_search',
  'Main',
  'Math',
  'floor',
  'ceil',
  'length',
  'len',
  'arr',
  'target',
]);

function tokenizeLine(line: string, language: CodingLanguage): CodeToken[] {
  const tokens: CodeToken[] = [];
  const keywords = language === 'java' ? JAVA_KEYWORDS : PYTHON_KEYWORDS;
  let i = 0;

  while (i < line.length) {
    if (
      (language === 'java' && line.startsWith('//', i)) ||
      (language === 'python' && line[i] === '#')
    ) {
      tokens.push({ kind: 'comment', value: line.slice(i) });
      break;
    }

    if (language === 'java' && line.startsWith('/*', i)) {
      const endIdx = line.indexOf('*/', i + 2);
      const end = endIdx === -1 ? line.length : endIdx + 2;
      tokens.push({ kind: 'comment', value: line.slice(i, end) });
      i = end;
      continue;
    }

    if (line[i] === '"' || line[i] === "'") {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length && line[j] !== quote) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
        } else {
          j += 1;
        }
      }
      const end = j < line.length ? j + 1 : line.length;
      tokens.push({ kind: 'string', value: line.slice(i, end) });
      i = end;
      continue;
    }

    if (/[0-9]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[0-9.]/.test(line[j])) {
        j += 1;
      }
      tokens.push({ kind: 'number', value: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[A-Za-z_]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) {
        j += 1;
      }
      const word = line.slice(i, j);
      if (keywords.has(word)) {
        tokens.push({ kind: 'keyword', value: word });
      } else if (BUILTINS.has(word)) {
        tokens.push({ kind: 'builtin', value: word });
      } else {
        tokens.push({ kind: 'plain', value: word });
      }
      i = j;
      continue;
    }

    if (/[+\-*/%=<>!&|?:;()[\]{},.]/.test(line[i])) {
      tokens.push({ kind: 'operator', value: line[i] });
      i += 1;
      continue;
    }

    let j = i;
    while (
      j < line.length &&
      !/[A-Za-z0-9_"'#+\-*/%=<>!&|?:;()[\]{},.]/.test(line[j])
    ) {
      j += 1;
    }
    tokens.push({ kind: 'plain', value: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

const TOKEN_CLASS: Record<TokenKind, string> = {
  plain: 'text-[#111827]',
  comment: 'text-[#6B7280] italic',
  keyword: 'font-semibold text-[#465685]',
  builtin: 'text-[#1E3A5F]',
  number: 'text-[#9A3412]',
  string: 'text-[#166534]',
  operator: 'text-[#4B5563]',
};

function computeLineCol(text: string, selectionStart: number): {
  line: number;
  col: number;
} {
  const before = text.slice(0, selectionStart);
  const parts = before.split('\n');
  return {
    line: parts.length,
    col: parts[parts.length - 1].length + 1,
  };
}

export function CodeEditor({
  code,
  language,
  onChange,
  errorLine = null,
  disabled = false,
  onRunShortcut,
  onCursorChange,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [activeLine, setActiveLine] = useState<number>(1);

  const lines = useMemo(() => code.split('\n'), [code]);

  const highlightedLines = useMemo(
    () => lines.map((line) => tokenizeLine(line, language)),
    [lines, language],
  );

  const syncCursor = (target: HTMLTextAreaElement) => {
    const pos = computeLineCol(target.value, target.selectionStart);
    setActiveLine(pos.line);
    onCursorChange?.(pos);
  };

  const handleSelect = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    syncCursor(event.currentTarget);
  };

  const handleScroll = (event: UIEvent<HTMLTextAreaElement>) => {
    const target = event.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = target.scrollTop;
      preRef.current.scrollLeft = target.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = target.scrollTop;
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!disabled) {
        onRunShortcut?.();
      }
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    event.preventDefault();
    const textarea = event.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    if (event.shiftKey) {
      const lineStart = code.lastIndexOf('\n', start - 1) + 1;
      const linePrefix = code.slice(lineStart, start);
      const spacesToRemove = Math.min(
        4,
        linePrefix.length - linePrefix.trimStart().length,
      );
      if (spacesToRemove > 0) {
        const nextCode =
          code.slice(0, lineStart) + code.slice(lineStart + spacesToRemove);
        onChange(nextCode);
        const nextCursor = Math.max(lineStart, start - spacesToRemove);
        window.requestAnimationFrame(() => {
          textarea.setSelectionRange(nextCursor, nextCursor);
          syncCursor(textarea);
        });
      }
      return;
    }

    const indent = '    ';
    const nextCode = code.slice(0, start) + indent + code.slice(end);
    onChange(nextCode);
    const nextPos = start + indent.length;
    window.requestAnimationFrame(() => {
      textarea.setSelectionRange(nextPos, nextPos);
      syncCursor(textarea);
    });
  };

  const editorHeightClass = 'h-[400px] sm:h-[480px] xl:h-[560px]';

  return (
    <div className="relative flex overflow-hidden bg-[#FFFFFF] focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#465685]/25">
      {/* Line-number gutter */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className={`${editorHeightClass} w-12 shrink-0 select-none overflow-hidden border-r border-[#ECEEF2] bg-[#F8F9FB] py-4 text-right font-mono text-[12.5px] leading-[1.68] text-[#9CA3AF]`}
      >
        {lines.map((_, idx) => {
          const lineNumber = idx + 1;
          const isError = errorLine === lineNumber;
          const isActive = activeLine === lineNumber;
          return (
            <div
              key={lineNumber}
              className={`pr-3 tabular-nums ${
                isError
                  ? 'bg-[#FEF2F2] font-semibold text-[#B91C1C]'
                  : isActive
                    ? 'font-medium text-[#111827]'
                    : ''
              }`}
            >
              {lineNumber}
            </div>
          );
        })}
      </div>

      {/* Layered syntax-highlighted display + accessible textarea */}
      <div className={`relative flex-1 overflow-hidden ${editorHeightClass}`}>
        <pre
          ref={preRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre px-4 py-4 font-mono text-[13.5px] leading-[1.68] sm:text-[14px]"
        >
          {highlightedLines.map((tokens, lineIdx) => {
            const lineNumber = lineIdx + 1;
            const isError = errorLine === lineNumber;
            const isActive = activeLine === lineNumber;
            return (
              <div
                key={lineNumber}
                className={`min-h-[1.68em] ${
                  isError
                    ? '-mx-4 bg-[#FEF2F2]/90 px-4'
                    : isActive
                      ? '-mx-4 bg-[#F8F9FB]/85 px-4'
                      : ''
                }`}
              >
                {tokens.length === 0 ? (
                  '\u00A0'
                ) : (
                  tokens.map((token, tokenIdx) => (
                    <span key={tokenIdx} className={TOKEN_CLASS[token.kind]}>
                      {token.value}
                    </span>
                  ))
                )}
              </div>
            );
          })}
        </pre>

        <textarea
          ref={textareaRef}
          value={code}
          onChange={(event) => {
            onChange(event.target.value);
            syncCursor(event.currentTarget);
          }}
          onSelect={handleSelect}
          onKeyUp={handleSelect}
          onClick={handleSelect}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
          aria-label={`${language === 'java' ? 'Java' : 'Python'} Binary Search code editor`}
          className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent px-4 py-4 font-mono text-[13.5px] leading-[1.68] text-transparent caret-[#111827] selection:bg-[#465685]/20 focus:outline-none disabled:cursor-not-allowed sm:text-[14px]"
        />
      </div>
    </div>
  );
}
