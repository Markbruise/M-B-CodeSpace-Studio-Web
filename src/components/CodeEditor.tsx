import React, { useMemo, useRef, useState } from 'react';
import {
  Redo2,
  Save,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import {
  detectFileLanguage,
  getCompletions,
  TokenKind,
  tokenizeCodeLines,
} from '../core/studioLanguage';

interface CodeEditorProps {
  fileName: string;
  value: string;
  onChange: (next: string) => void;
  onSave: () => void;
  onNewFile: () => void;
  onClose: () => void;
}

const TOKEN_COLOR_CLASS: Record<TokenKind, string> = {
  normal: 'text-[var(--editor-fg)]',
  keyword: 'text-[var(--editor-keyword)] font-medium',
  string: 'text-[var(--editor-string)]',
  comment: 'text-[var(--editor-comment)] italic',
  number: 'text-[var(--editor-number)]',
  tag: 'text-[var(--editor-tag)]',
  attr: 'text-[var(--editor-attr)]',
  operator: 'text-[var(--editor-operator)]',
};

export function CodeEditor({
  fileName,
  value,
  onChange,
  onSave,
  onNewFile,
  onClose,
}: CodeEditorProps) {
  const language = useMemo(() => detectFileLanguage(fileName), [fileName]);
  const tokenizedLines = useMemo(
    () => tokenizeCodeLines(value, language),
    [value, language],
  );

  const [history, setHistory] = useState<{ stack: string[]; index: number }>({
    stack: [value],
    index: 0,
  });
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchStatus, setMatchStatus] = useState<string | null>(null);
  const [completions, setCompletions] = useState<string[]>([]);
  const [cursorWordStart, setCursorWordStart] = useState<number>(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const lastFileRef = useRef(fileName);

  // Reset undo history when switching files
  if (lastFileRef.current !== fileName) {
    lastFileRef.current = fileName;
    if (history.stack[history.index] !== value) {
      setHistory({ stack: [value], index: 0 });
    }
    setMatchStatus(null);
    setCompletions([]);
  }

  const pushChange = (next: string) => {
    onChange(next);
    setHistory((prev) => {
      const sliced = prev.stack.slice(0, prev.index + 1);
      if (sliced[sliced.length - 1] === next) return prev;
      const updated = [...sliced, next].slice(-100);
      return { stack: updated, index: updated.length - 1 };
    });
  };

  const canUndo = history.index > 0;
  const canRedo = history.index < history.stack.length - 1;

  const undo = () => {
    if (!canUndo) return;
    const nextIndex = history.index - 1;
    const prevValue = history.stack[nextIndex];
    setHistory({ stack: history.stack, index: nextIndex });
    onChange(prevValue);
  };

  const redo = () => {
    if (!canRedo) return;
    const nextIndex = history.index + 1;
    const nextValue = history.stack[nextIndex];
    setHistory({ stack: history.stack, index: nextIndex });
    onChange(nextValue);
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCompletions = (text: string, pos: number) => {
    let start = pos;
    while (start > 0 && /[A-Za-z0-9_]/.test(text[start - 1])) {
      start--;
    }
    const prefix = text.slice(start, pos);
    if (prefix.length >= 2) {
      setCursorWordStart(start);
      setCompletions(getCompletions(language, prefix).slice(0, 6));
    } else {
      setCompletions([]);
    }
  };

  const applyCompletion = (word: string) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const end = ta.selectionStart;
    const next = value.slice(0, cursorWordStart) + word + value.slice(end);
    pushChange(next);
    setCompletions([]);
    requestAnimationFrame(() => {
      ta.focus();
      const caret = cursorWordStart + word.length;
      ta.setSelectionRange(caret, caret);
    });
  };

  const handleFindNext = () => {
    if (!findText || !textareaRef.current) return;
    const ta = textareaRef.current;
    const from = ta.selectionEnd;
    const lowerVal = value.toLowerCase();
    const lowerQuery = findText.toLowerCase();
    let idx = lowerVal.indexOf(lowerQuery, from);
    if (idx === -1) idx = lowerVal.indexOf(lowerQuery, 0);
    if (idx === -1) {
      setMatchStatus('No matches found');
      return;
    }
    ta.focus();
    ta.setSelectionRange(idx, idx + findText.length);
    const lineNum = value.slice(0, idx).split('\n').length;
    setMatchStatus(`Line ${lineNum}`);
  };

  const handleReplaceAll = () => {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const matches = value.match(regex);
    if (!matches || matches.length === 0) {
      setMatchStatus('No matches found');
      return;
    }
    const next = value.replace(regex, replaceText);
    pushChange(next);
    setMatchStatus(`Replaced ${matches.length}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        onSave();
        return;
      }
      if (key === 'n') {
        e.preventDefault();
        onNewFile();
        return;
      }
      if (key === 'w') {
        e.preventDefault();
        onClose();
        return;
      }
      if (key === 'f') {
        e.preventDefault();
        setShowFindReplace(true);
        return;
      }
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return;
      }
      if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
        return;
      }
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = value.slice(0, start) + '  ' + value.slice(end);
      pushChange(next);
      requestAnimationFrame(() => {
        ta.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--editor-bg)]">
      {/* Editor toolbar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] px-2 py-1">
        <button
          type="button"
          onClick={onSave}
          className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-[var(--studio-primary)] transition-colors hover:bg-[var(--studio-surface)] whitespace-nowrap shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          Save file
        </button>
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[var(--studio-text)] transition-colors hover:bg-[var(--studio-surface)] disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Undo2 className="h-3.5 w-3.5" />
          Undo
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[var(--studio-text)] transition-colors hover:bg-[var(--studio-surface)] disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Redo2 className="h-3.5 w-3.5" />
          Redo
        </button>
        <button
          type="button"
          onClick={() => setShowFindReplace((v) => !v)}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 ${
            showFindReplace
              ? 'bg-[var(--studio-primary-container)] text-[var(--studio-on-primary-container)]'
              : 'text-[var(--studio-text)] hover:bg-[var(--studio-surface)]'
          }`}
        >
          <Search className="h-3.5 w-3.5" />
          Find / Replace
        </button>
        <span className="ml-auto px-2 text-xs text-[var(--studio-text-muted)] whitespace-nowrap shrink-0">
          {language}
        </span>
      </div>

      {/* Find / Replace bar */}
      {showFindReplace && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-2 text-xs">
          <input
            type="text"
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
            placeholder="Find"
            className="min-w-[140px] flex-1 rounded border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <input
            type="text"
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace"
            className="min-w-[140px] flex-1 rounded border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleFindNext}
            className="rounded px-2.5 py-1.5 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)] whitespace-nowrap shrink-0"
          >
            Next
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="rounded px-2.5 py-1.5 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-surface-variant)] whitespace-nowrap shrink-0"
          >
            Replace all
          </button>
          {matchStatus && (
            <span className="text-[var(--studio-text-muted)] tabular-nums">{matchStatus}</span>
          )}
          <button
            type="button"
            onClick={() => setShowFindReplace(false)}
            className="rounded p-1 text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            aria-label="Close find bar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Completion strip */}
      {completions.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--studio-outline)] bg-[var(--studio-surface)] px-3 py-1 text-xs">
          <span className="mr-1 text-[var(--studio-text-muted)]">Suggestions:</span>
          {completions.map((word) => (
            <button
              key={word}
              type="button"
              onClick={() => applyCompletion(word)}
              className="rounded bg-[var(--studio-surface-variant)] px-2 py-0.5 font-mono text-[var(--studio-primary)] hover:bg-[var(--studio-primary-container)] hover:text-[var(--studio-on-primary-container)]"
            >
              {word}
            </button>
          ))}
        </div>
      )}

      {/* Code area with line numbers and syntax highlight overlay */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden font-mono text-[13px] leading-[1.6]">
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="select-none overflow-hidden border-r border-[var(--studio-outline)]/60 bg-[var(--editor-bg)] py-3 pr-3 pl-3 text-right text-[var(--editor-line-num)] tabular-nums"
          style={{ minWidth: '3.25rem' }}
        >
          {tokenizedLines.map((_, idx) => (
            <div key={idx} className="h-[20.8px]">
              {idx + 1}
            </div>
          ))}
        </div>

        {/* Highlighted layer + transparent textarea */}
        <div className="relative min-w-0 flex-1">
          <pre
            ref={highlightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 font-mono text-[13px] leading-[1.6]"
          >
            {tokenizedLines.map((tokens, lineIdx) => (
              <div key={lineIdx} className="min-h-[20.8px]">
                {tokens.length === 0 ? (
                  '\u200b'
                ) : (
                  tokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={TOKEN_COLOR_CLASS[tok.kind]}>
                      {tok.text}
                    </span>
                  ))
                )}
              </div>
            ))}
          </pre>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              pushChange(e.target.value);
              updateCompletions(e.target.value, e.target.selectionStart);
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            onClick={(e) => updateCompletions(value, e.currentTarget.selectionStart)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Code editor text"
            className="absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono text-[13px] leading-[1.6] text-transparent caret-[var(--editor-fg)] selection:bg-[var(--studio-primary)]/25 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
