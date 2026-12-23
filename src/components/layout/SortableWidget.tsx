import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { EyeOff, GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useLayoutStore, WIDGET_LABELS } from "../../stores/useLayoutStore";
import type { WidgetId } from "../../types";

interface SortableWidgetProps {
  id: WidgetId;
  grow?: boolean;
  children: ReactNode;
}

export function SortableWidget({ id, grow = false, children }: SortableWidgetProps) {
  const { isEditLayoutMode, toggleWidgetVisibility } = useLayoutStore();

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled: !isEditLayoutMode,
  });

  // GPU-composited transform & opacity only
  const style = {
    transform: CSS.Translate.toString(transform),
    transition: isEditLayoutMode ? transition : undefined,
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <section
      ref={setNodeRef}
      style={style}
      data-widget-id={id}
      className={`glass-surface relative flex min-h-0 flex-col overflow-hidden ${
        grow ? "flex-1" : "shrink-0"
      } ${
        isEditLayoutMode
          ? "outline-1 outline-dashed outline-[var(--accent)]/60"
          : ""
      }`}
    >
      {isEditLayoutMode && (
        <div className="flex items-center justify-between border-b border-dashed border-[var(--border-strong)] bg-[var(--accent-soft)] px-3 py-1.5">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="flex flex-1 items-center gap-1.5 text-left text-[11px] font-medium text-[var(--ink)] cursor-grab active:cursor-grabbing"
            aria-label={`Drag ${WIDGET_LABELS[id]} widget`}
          >
            <GripVertical className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{WIDGET_LABELS[id]}</span>
            <span className="ml-auto text-[10px] text-[var(--ink-muted)]">
              Drag
            </span>
          </button>
          <button
            type="button"
            onClick={() => toggleWidgetVisibility(id)}
            className="ml-2 flex h-5 w-5 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            title={`Hide ${WIDGET_LABELS[id]}`}
            aria-label={`Hide ${WIDGET_LABELS[id]}`}
          >
            <EyeOff className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}
