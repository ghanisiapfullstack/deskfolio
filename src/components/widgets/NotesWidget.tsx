import { Check, Eye, PenLine } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import { useThemeStore } from "../../stores/useThemeStore";

type NotesViewMode = "write" | "preview";

const INLINE_MARKDOWN_REGEX = /(`[^`]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;

function renderInlineMarkdown(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let keyIndex = 0;

  for (const match of text.matchAll(INLINE_MARKDOWN_REGEX)) {
    const token = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      nodes.push(<span key={`t-${keyIndex++}`}>{text.slice(lastIndex, start)}</span>);
    }

    if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
      nodes.push(
        <code
          key={`c-${keyIndex++}`}
          className="font-mono-tabular rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1 py-0.5 text-[11.5px] text-[var(--accent)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      nodes.push(
        <strong key={`b-${keyIndex++}`} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      nodes.push(
        <em key={`i-${keyIndex++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(<span key={`f-${keyIndex++}`}>{token}</span>);
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(<span key={`t-${keyIndex++}`}>{text.slice(lastIndex)}</span>);
  }

  return nodes.length > 0 ? nodes : [<span key="empty">{text}</span>];
}

function renderMarkdownPreview(content: string): ReactNode {
  const lines = content.split("\n");
  if (lines.every((line) => line.trim() === "")) {
    return (
      <p className="text-[13px] italic text-[var(--ink-muted)]">
        No notes yet. Switch to Write to jot down thoughts.
      </p>
    );
  }

  return (
    <div className="space-y-1.5 text-[13.5px] leading-[1.6] text-[var(--ink)] select-text">
      {lines.map((rawLine, index) => {
        const line = rawLine.trimEnd();
        if (line.trim() === "") {
          return <div key={index} className="h-2" aria-hidden="true" />;
        }

        if (line.startsWith("## ")) {
          return (
            <h4
              key={index}
              className="pt-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-secondary)]"
            >
              {renderInlineMarkdown(line.slice(3))}
            </h4>
          );
        }

        if (line.startsWith("# ")) {
          return (
            <h3
              key={index}
              className="font-display text-[19px] leading-snug tracking-tight text-[var(--ink)]"
            >
              {renderInlineMarkdown(line.slice(2))}
            </h3>
          );
        }

        if (line.startsWith("- ")) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span
                aria-hidden="true"
                className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]"
              />
              <span className="min-w-0 flex-1 text-[var(--ink-secondary)]">
                {renderInlineMarkdown(line.slice(2))}
              </span>
            </div>
          );
        }

        return (
          <p key={index} className="text-[var(--ink-secondary)]">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

export function NotesWidget() {
  const { note, noteSaveStatus, updateNoteDraft, persistNoteDraft } =
    useDashboardDataStore();
  const { isWallpaperMode } = useThemeStore();

  const [mode, setMode] = useState<NotesViewMode>("write");
  const debounceTimerRef = useRef<number | null>(null);
  const latestContentRef = useRef<string>(note.content);
  const hasPendingSaveRef = useRef<boolean>(false);
  const persistNoteDraftRef = useRef(persistNoteDraft);

  latestContentRef.current = note.content;
  persistNoteDraftRef.current = persistNoteDraft;

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (hasPendingSaveRef.current) {
        hasPendingSaveRef.current = false;
        void persistNoteDraftRef.current(latestContentRef.current);
      }
    };
  }, []);

  const handleChange = (nextContent: string) => {
    latestContentRef.current = nextContent;
    hasPendingSaveRef.current = true;
    updateNoteDraft(nextContent);

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      hasPendingSaveRef.current = false;
      void persistNoteDraftRef.current(nextContent);
    }, 600);
  };

  const effectiveMode: NotesViewMode = isWallpaperMode ? "preview" : mode;

  return (
    <div className="flex h-full min-h-0 flex-col px-4 pt-3.5 pb-3">
      {/* Header */}
      <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Summary &amp; Notes
          </h2>

          {!isWallpaperMode && (
            <span
              aria-live="polite"
              className="inline-flex items-center gap-1 text-[10.5px] text-[var(--ink-muted)]"
            >
              {noteSaveStatus === "saving" ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] opacity-80" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check className="h-2.5 w-2.5 text-[var(--ink-muted)]" />
                  <span>Saved</span>
                </>
              )}
            </span>
          )}
        </div>

        {!isWallpaperMode && (
          <div
            role="group"
            aria-label="Notes view mode"
            className="flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setMode("write")}
              aria-pressed={mode === "write"}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                mode === "write"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <PenLine className="h-2.5 w-2.5" />
              <span>Write</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              aria-pressed={mode === "preview"}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                mode === "preview"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Eye className="h-2.5 w-2.5" />
              <span>Preview</span>
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {effectiveMode === "write" ? (
          <textarea
            value={note.content}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="# Today's notes..."
            spellCheck={false}
            aria-label="Daily notes"
            className="notebook-ruled subtle-scroll h-full w-full resize-none overflow-y-auto bg-transparent px-0.5 pt-[4px] pb-4 text-[13.5px] leading-[24px] text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 focus:outline-none select-text"
          />
        ) : (
          <div className="subtle-scroll h-full overflow-y-auto pr-1 pb-4">
            {renderMarkdownPreview(note.content)}
          </div>
        )}
      </div>
    </div>
  );
}
