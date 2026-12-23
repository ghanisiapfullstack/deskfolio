import { Check, ChevronDown, Pencil, Plus, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import { useThemeStore } from "../../stores/useThemeStore";
import type { TodoCategory, TodoFilter, TodoItem } from "../../types";

const FILTER_OPTIONS: TodoFilter[] = ["All", "Due soon", "Work", "Personal"];

type DueDatePreset = "" | "Today" | "Tomorrow";

const QUICK_ADD_DUE_OPTIONS: { value: DueDatePreset; label: string }[] = [
  { value: "", label: "No due" },
  { value: "Today", label: "Today" },
  { value: "Tomorrow", label: "Tomorrow" },
];

const EDIT_DUE_OPTIONS: { value: DueDatePreset; label: string }[] = [
  { value: "", label: "None" },
  { value: "Today", label: "Today" },
  { value: "Tomorrow", label: "Tomorrow" },
];

export function TodoWidget() {
  const {
    todos,
    todoFilter,
    setTodoFilter,
    addTodo,
    toggleTodo,
    editTodoFull,
    deleteTodo,
  } = useDashboardDataStore();
  const { isWallpaperMode } = useThemeStore();

  const [draftTitle, setDraftTitle] = useState("");
  const [draftCategory, setDraftCategory] = useState<TodoCategory>("Work");
  const [draftDueDate, setDraftDueDate] = useState<DueDatePreset>("");
  const [isComposerFocused, setIsComposerFocused] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingCategory, setEditingCategory] = useState<TodoCategory>("Work");
  const [editingDueDate, setEditingDueDate] = useState<string>("");
  const [showCompleted, setShowCompleted] = useState<boolean>(true);

  const filteredTodos = useMemo(() => {
    switch (todoFilter) {
      case "Due soon":
        return todos.filter((item) => !item.isDone && item.dueDate !== null);
      case "Work":
        return todos.filter((item) => item.category === "Work");
      case "Personal":
        return todos.filter((item) => item.category === "Personal");
      case "All":
      default:
        return todos;
    }
  }, [todos, todoFilter]);

  const remainingCount = useMemo(
    () => todos.filter((item) => !item.isDone).length,
    [todos]
  );

  const activeTodos = useMemo(
    () => filteredTodos.filter((item) => !item.isDone),
    [filteredTodos]
  );

  const completedTodos = useMemo(
    () => filteredTodos.filter((item) => item.isDone),
    [filteredTodos]
  );

  const handleAddSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    addTodo(trimmed, draftCategory, draftDueDate || null);
    setDraftTitle("");
    setDraftDueDate("");
  };

  const startEditing = (item: TodoItem) => {
    if (isWallpaperMode) return;
    setEditingId(item.id);
    setEditingTitle(item.title);
    setEditingCategory(item.category);
    setEditingDueDate(item.dueDate ?? "");
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editingTitle.trim();
    if (trimmed) {
      editTodoFull(
        editingId,
        trimmed,
        editingCategory,
        editingDueDate.trim() ? editingDueDate.trim() : null
      );
    }
    setEditingId(null);
    setEditingTitle("");
    setEditingDueDate("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle("");
    setEditingDueDate("");
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancelEdit();
    }
  };

  const toggleDraftCategory = () => {
    setDraftCategory((prev) => (prev === "Work" ? "Personal" : "Work"));
  };

  const cycleDraftDueDate = () => {
    setDraftDueDate((prev) =>
      prev === "" ? "Today" : prev === "Today" ? "Tomorrow" : ""
    );
  };

  const isComposerExpanded =
    isComposerFocused || draftTitle.trim().length > 0;

  const renderTodoItem = (item: TodoItem) => {
    const isEditing = editingId === item.id;

    return (
      <li
        key={item.id}
        className="group flex items-start gap-2.5 py-2.5 first:pt-1"
      >
        {/* Checkbox */}
        <button
          type="button"
          role="checkbox"
          aria-checked={item.isDone}
          aria-label={`Mark "${item.title}" as ${
            item.isDone ? "incomplete" : "complete"
          }`}
          onClick={() => toggleTodo(item.id)}
          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors cursor-pointer ${
            item.isDone
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
              : "border-[var(--border-strong)] bg-transparent hover:border-[var(--accent)]"
          }`}
        >
          {item.isDone && <Check className="h-3 w-3 stroke-[2.5]" />}
        </button>

        {/* Content / Inline Editor */}
        <div className="min-w-0 flex-1">
          {isEditing ? (
            <div className="space-y-1.5">
              <input
                type="text"
                value={editingTitle}
                onChange={(e) => setEditingTitle(e.target.value)}
                onKeyDown={handleEditKeyDown}
                autoFocus
                aria-label="Edit task title"
                className="w-full rounded-md border border-[var(--accent)] bg-[var(--surface-subtle)] px-2 py-1 text-[13px] text-[var(--ink)] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingCategory((prev) =>
                        prev === "Work" ? "Personal" : "Work"
                      )
                    }
                    aria-label={`Edit category: ${editingCategory}`}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {editingCategory}
                  </button>
                  <div
                    role="group"
                    aria-label="Edit task due date"
                    className="flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
                  >
                    {EDIT_DUE_OPTIONS.map((opt) => {
                      const active = editingDueDate === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setEditingDueDate(opt.value)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={commitEdit}
                    disabled={!editingTitle.trim()}
                    aria-label="Save task changes"
                    title="Save"
                    className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    aria-label="Cancel editing task"
                    title="Cancel"
                    className="flex h-5 w-5 items-center justify-center rounded-md border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <span
                onDoubleClick={() => startEditing(item)}
                className={`block text-[13.5px] leading-[1.35] select-text break-words ${
                  item.isDone
                    ? "text-[var(--ink-muted)] line-through decoration-[var(--ink-muted)]/60"
                    : "text-[var(--ink)]"
                }`}
              >
                {item.title}
              </span>

              <div className="mt-1 flex items-center gap-2 text-[10.5px] text-[var(--ink-muted)]">
                <span className="uppercase tracking-[0.06em]">
                  {item.category}
                </span>
                {item.dueDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.dueDate}</span>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Row Actions */}
        {!isWallpaperMode && !isEditing && (
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
            <button
              type="button"
              onClick={() => startEditing(item)}
              aria-label={`Edit "${item.title}"`}
              title="Edit task"
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => deleteTodo(item.id)}
              aria-label={`Delete "${item.title}"`}
              title="Delete task"
              className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header + 1-line filter pills */}
      <div className="shrink-0 px-4 pt-3.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            To-Do
          </h2>
          <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
            {remainingCount} open
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Filter tasks"
          className="mt-2.5 flex items-center gap-1 overflow-x-auto pb-0.5"
        >
          {FILTER_OPTIONS.map((filter) => {
            const isActive = todoFilter === filter;
            return (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTodoFilter(filter)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {filter}
              </button>
            );
          })}
        </div>
      </div>

      {/* Task list */}
      <div className="subtle-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {filteredTodos.length === 0 ? (
          <div className="flex h-full min-h-[120px] flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 text-center">
            <p className="text-xs font-medium text-[var(--ink-secondary)]">
              Nothing in {todoFilter}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              Enjoy the quiet or add a new task below.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {activeTodos.length > 0 && (
              <ul className="divide-y divide-[var(--rule-line)]">
                {activeTodos.map(renderTodoItem)}
              </ul>
            )}

            {completedTodos.length > 0 && (
              <div className={activeTodos.length > 0 ? "pt-1" : ""}>
                <button
                  type="button"
                  onClick={() => setShowCompleted((prev) => !prev)}
                  aria-expanded={showCompleted}
                  className="flex w-full items-center gap-2 py-1 text-left text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-secondary)] cursor-pointer"
                >
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                      showCompleted ? "rotate-0" : "-rotate-90"
                    }`}
                  />
                  <span className="tabular-nums">
                    Completed ({completedTodos.length})
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-px flex-1 bg-[var(--rule-line)]"
                  />
                </button>

                {showCompleted && (
                  <ul className="mt-1 divide-y divide-[var(--rule-line)]">
                    {completedTodos.map(renderTodoItem)}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Subtle filter summary caption */}
      {todoFilter !== "All" && (
        <div className="shrink-0 border-t border-[var(--rule-line)] px-3.5 py-1.5">
          <p className="tabular-nums text-[11px] text-[var(--ink-muted)]">
            Showing {filteredTodos.length} of {todos.length}{" "}
            {todos.length === 1 ? "task" : "tasks"}
          </p>
        </div>
      )}

      {/* Quick-add form (1-row when idle, progressive disclosure on focus/input) */}
      {!isWallpaperMode && (
        <form
          onSubmit={handleAddSubmit}
          onFocus={() => setIsComposerFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsComposerFocused(false);
            }
          }}
          className="flex shrink-0 flex-col gap-1.5 border-t border-[var(--border)] px-3 py-2.5"
        >
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 transition-colors focus-within:border-[var(--accent)]">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !draftTitle.trim()) {
                  e.currentTarget.blur();
                  setIsComposerFocused(false);
                }
              }}
              placeholder="Add a task..."
              aria-label="New task title"
              className="min-w-0 flex-1 bg-transparent text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={cycleDraftDueDate}
              title="Cycle due date (None / Today / Tomorrow)"
              aria-label={
                draftDueDate
                  ? `Due date: ${draftDueDate}. Click to cycle.`
                  : "Set due date. Click to cycle."
              }
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                draftDueDate
                  ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
              }`}
            >
              {draftDueDate || "Due"}
            </button>
            <button
              type="submit"
              disabled={!draftTitle.trim()}
              aria-label="Add task"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          {isComposerExpanded && (
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={toggleDraftCategory}
                title="Toggle category (Work / Personal)"
                aria-label={`Task category: ${draftCategory}. Click to toggle.`}
                className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink)] cursor-pointer"
              >
                {draftCategory}
              </button>
              <div
                role="group"
                aria-label="New task due date"
                className="flex items-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
              >
                {QUICK_ADD_DUE_OPTIONS.map((opt) => {
                  const active = draftDueDate === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDraftDueDate(opt.value)}
                      aria-pressed={active}
                      className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
