import { create } from "zustand";
import { DEFAULT_DASHBOARD_SETTINGS } from "../services/ipc";
import type { WidgetId } from "../types";

export const WIDGET_LABELS: Record<WidgetId, string> = {
  clock: "Clock",
  "now-playing": "Now Playing",
  notes: "Summary & Notes",
  schedule: "Today's Schedule",
  todo: "To-Do List",
  calendar: "Monthly Calendar",
  hub: "Focus & Hub",
};

export const ALL_WIDGET_IDS: WidgetId[] = [
  "clock",
  "now-playing",
  "notes",
  "schedule",
  "todo",
  "calendar",
  "hub",
];

type FourColumns = [WidgetId[], WidgetId[], WidgetId[], WidgetId[]];

interface LayoutStoreState {
  columns: FourColumns;
  hiddenWidgets: WidgetId[];
  isEditLayoutMode: boolean;

  toggleEditLayoutMode: () => void;
  setEditLayoutMode: (enabled: boolean) => void;
  toggleWidgetVisibility: (widgetId: WidgetId) => void;
  moveWidgetWithinColumn: (
    colIndex: number,
    activeId: WidgetId,
    overId: WidgetId
  ) => void;
  moveWidgetToColumn: (
    activeId: WidgetId,
    fromColIndex: number,
    toColIndex: number,
    insertIndex?: number
  ) => void;
  applyLayout: (columns: FourColumns, hiddenWidgets: WidgetId[]) => void;
  resetLayout: () => void;
}

function cloneDefaultColumns(): FourColumns {
  const cols = DEFAULT_DASHBOARD_SETTINGS.layout.columns;
  return [[...cols[0]], [...cols[1]], [...cols[2]], [...cols[3]]];
}

export const useLayoutStore = create<LayoutStoreState>((set) => ({
  columns: cloneDefaultColumns(),
  hiddenWidgets: [...DEFAULT_DASHBOARD_SETTINGS.hiddenWidgets],
  isEditLayoutMode: false,

  toggleEditLayoutMode: () =>
    set((state) => ({ isEditLayoutMode: !state.isEditLayoutMode })),

  setEditLayoutMode: (enabled) => set({ isEditLayoutMode: enabled }),

  toggleWidgetVisibility: (widgetId) =>
    set((state) => {
      const exists = state.hiddenWidgets.includes(widgetId);
      return {
        hiddenWidgets: exists
          ? state.hiddenWidgets.filter((id) => id !== widgetId)
          : [...state.hiddenWidgets, widgetId],
      };
    }),

  moveWidgetWithinColumn: (colIndex, activeId, overId) =>
    set((state) => {
      if (activeId === overId) return state;
      const col = state.columns[colIndex];
      if (!col) return state;
      const oldIndex = col.indexOf(activeId);
      const newIndex = col.indexOf(overId);
      if (oldIndex < 0 || newIndex < 0) return state;

      const updatedCol = [...col];
      const [moved] = updatedCol.splice(oldIndex, 1);
      updatedCol.splice(newIndex, 0, moved);

      const nextCols: FourColumns = [
        [...state.columns[0]],
        [...state.columns[1]],
        [...state.columns[2]],
        [...state.columns[3]],
      ];
      nextCols[colIndex] = updatedCol;
      return { columns: nextCols };
    }),

  moveWidgetToColumn: (activeId, fromColIndex, toColIndex, insertIndex) =>
    set((state) => {
      const nextCols: FourColumns = [
        [...state.columns[0]],
        [...state.columns[1]],
        [...state.columns[2]],
        [...state.columns[3]],
      ];

      const source = nextCols[fromColIndex];
      const dest = nextCols[toColIndex];
      if (!source || !dest) return state;

      const sourceIdx = source.indexOf(activeId);
      if (sourceIdx < 0) return state;

      source.splice(sourceIdx, 1);
      const safeIndex =
        typeof insertIndex === "number"
          ? Math.max(0, Math.min(dest.length, insertIndex))
          : dest.length;

      if (!dest.includes(activeId)) {
        dest.splice(safeIndex, 0, activeId);
      }

      return { columns: nextCols };
    }),

  applyLayout: (columns, hiddenWidgets) =>
    set({
      columns: [
        [...(columns[0] ?? [])],
        [...(columns[1] ?? [])],
        [...(columns[2] ?? [])],
        [...(columns[3] ?? [])],
      ],
      hiddenWidgets: [...hiddenWidgets],
    }),

  resetLayout: () =>
    set({
      columns: cloneDefaultColumns(),
      hiddenWidgets: [],
    }),
}));
