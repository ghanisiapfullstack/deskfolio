import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { GripVertical, Plus } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useLayoutStore, WIDGET_LABELS } from "../../stores/useLayoutStore";
import type { WidgetId } from "../../types";
import { CalendarWidget } from "../widgets/CalendarWidget";
import { ClockWidget } from "../widgets/ClockWidget";
import { HubWidget } from "../widgets/HubWidget";
import { NotesWidget } from "../widgets/NotesWidget";
import { NowPlayingWidget } from "../widgets/NowPlayingWidget";
import { ScheduleWidget } from "../widgets/ScheduleWidget";
import { TodoWidget } from "../widgets/TodoWidget";
import { SortableWidget } from "./SortableWidget";

const EXPANDING_WIDGETS = new Set<WidgetId>(["notes", "schedule", "todo", "hub"]);

function renderWidget(widgetId: WidgetId): ReactNode {
  switch (widgetId) {
    case "clock":
      return <ClockWidget />;
    case "now-playing":
      return <NowPlayingWidget />;
    case "notes":
      return <NotesWidget />;
    case "schedule":
      return <ScheduleWidget />;
    case "todo":
      return <TodoWidget />;
    case "calendar":
      return <CalendarWidget />;
    case "hub":
      return <HubWidget />;
  }
}

function columnDropId(colIndex: number): string {
  return `column-${colIndex}`;
}

function parseColumnDropId(id: string): number | null {
  if (!id.startsWith("column-")) return null;
  const num = Number(id.slice("column-".length));
  return Number.isInteger(num) && num >= 0 && num < 4 ? num : null;
}

interface DroppableColumnProps {
  colIndex: number;
  widgets: WidgetId[];
  isEditLayoutMode: boolean;
}

function DroppableColumn({
  colIndex,
  widgets,
  isEditLayoutMode,
}: DroppableColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: columnDropId(colIndex),
    disabled: !isEditLayoutMode,
  });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-0 flex-col gap-3 rounded-2xl transition-colors ${
        isEditLayoutMode && isOver ? "bg-[var(--accent-soft)]/50" : ""
      }`}
    >
      <SortableContext items={widgets} strategy={verticalListSortingStrategy}>
        {widgets.map((widgetId) => (
          <SortableWidget
            key={widgetId}
            id={widgetId}
            grow={EXPANDING_WIDGETS.has(widgetId) || widgets.length === 1}
          >
            {renderWidget(widgetId)}
          </SortableWidget>
        ))}
      </SortableContext>

      {/* Empty-column dropzone visible in Edit Layout mode */}
      {isEditLayoutMode && widgets.length === 0 && (
        <div className="flex flex-1 min-h-[160px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] p-4 text-center">
          <Plus className="h-4 w-4 text-[var(--ink-muted)]" />
          <div className="text-xs font-medium text-[var(--ink-secondary)]">
            Column {colIndex + 1}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)]">
            Drop any widget here
          </div>
        </div>
      )}
    </div>
  );
}

export function BentoBoard() {
  const {
    columns,
    hiddenWidgets,
    isEditLayoutMode,
    moveWidgetWithinColumn,
    moveWidgetToColumn,
    applyLayout,
  } = useLayoutStore();

  const [activeId, setActiveId] = useState<WidgetId | null>(null);
  const dragStartColumnsRef = useRef<
    [WidgetId[], WidgetId[], WidgetId[], WidgetId[]] | null
  >(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const findColumnOfWidget = (widgetId: WidgetId): number => {
    return columns.findIndex((col) => col.includes(widgetId));
  };

  const applyCrossColumnMove = (
    draggedId: WidgetId,
    overId: string
  ): { fromCol: number; toCol: number; moved: boolean } => {
    const fromCol = findColumnOfWidget(draggedId);
    if (fromCol < 0) {
      return { fromCol: -1, toCol: -1, moved: false };
    }

    const overColDirect = parseColumnDropId(overId);
    if (overColDirect !== null) {
      if (fromCol !== overColDirect) {
        moveWidgetToColumn(draggedId, fromCol, overColDirect);
        return { fromCol, toCol: overColDirect, moved: true };
      }
      return { fromCol, toCol: overColDirect, moved: false };
    }

    const toCol = findColumnOfWidget(overId as WidgetId);
    if (toCol < 0 || fromCol === toCol) {
      return { fromCol, toCol, moved: false };
    }

    const destCol = columns[toCol];
    const insertIndex = destCol.indexOf(overId as WidgetId);
    moveWidgetToColumn(
      draggedId,
      fromCol,
      toCol,
      insertIndex >= 0 ? insertIndex : destCol.length
    );
    return { fromCol, toCol, moved: true };
  };

  const handleDragStart = (event: DragStartEvent) => {
    dragStartColumnsRef.current = [
      [...columns[0]],
      [...columns[1]],
      [...columns[2]],
      [...columns[3]],
    ];
    setActiveId(event.active.id as WidgetId);
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;
    applyCrossColumnMove(active.id as WidgetId, String(over.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    dragStartColumnsRef.current = null;
    if (!over) return;

    const draggedId = active.id as WidgetId;
    const overId = String(over.id);
    const result = applyCrossColumnMove(draggedId, overId);
    if (result.moved || result.fromCol < 0 || result.toCol < 0) return;

    if (result.fromCol === result.toCol && parseColumnDropId(overId) === null) {
      moveWidgetWithinColumn(result.fromCol, draggedId, overId as WidgetId);
    }
  };

  const handleDragCancel = () => {
    setActiveId(null);
    const snapshot = dragStartColumnsRef.current;
    dragStartColumnsRef.current = null;
    if (snapshot) {
      applyLayout(snapshot, hiddenWidgets);
    }
  };

  return (
    <main className="relative z-10 px-4 pt-3 pb-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="bento-grid">
          {columns.map((colWidgets, colIndex) => {
            const visibleWidgets = colWidgets.filter(
              (id) => !hiddenWidgets.includes(id)
            );
            return (
              <DroppableColumn
                key={colIndex}
                colIndex={colIndex}
                widgets={visibleWidgets}
                isEditLayoutMode={isEditLayoutMode}
              />
            );
          })}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeId ? (
            <div className="glass-surface flex items-center gap-2 border-[var(--accent)] px-4 py-3 shadow-lg">
              <GripVertical className="h-4 w-4 text-[var(--accent)]" />
              <span className="font-display text-base text-[var(--ink)]">
                {WIDGET_LABELS[activeId]}
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </main>
  );
}
