import { create } from "zustand";
import {
  connectCloudProvider,
  createSchedule,
  createTodo,
  deleteSchedule,
  deleteTodo as deleteTodoIpc,
  disconnectCloudProvider,
  getCloudStatus,
  getLocalDateYmd,
  getPomodoroDatesInMonth,
  getRuntimeInfo,
  loadCalendarMarks,
  loadMailCache,
  loadNote,
  loadSchedules,
  loadSystemMetrics,
  loadTodos,
  loadWeather,
  restoreTodo,
  saveNote,
  syncCloudProvider,
  toggleTodo as toggleTodoIpc,
  updateSchedule,
  updateTodo,
  updateTodoTitle,
} from "../services/ipc";
import type {
  AppRuntimeInfo,
  CalendarDayMark,
  CloudConnectionStatus,
  CloudProvider,
  MailPreview,
  NoteDocument,
  ScheduleEvent,
  SystemMetrics,
  TodoCategory,
  TodoFilter,
  TodoItem,
  WeatherSummary,
} from "../types";

interface DeletedTodoUndo {
  item: TodoItem;
  index: number;
}

const pendingTodoDeletes = new Map<string, Promise<unknown>>();
let weatherRequestSeq = 0;

function compareScheduleEvents(a: ScheduleEvent, b: ScheduleEvent): number {
  return (
    a.eventDate.localeCompare(b.eventDate) ||
    a.startTime.localeCompare(b.startTime)
  );
}

interface DashboardDataState {
  runtime: AppRuntimeInfo | null;
  todos: TodoItem[];
  todoFilter: TodoFilter;
  deletedTodoUndo: DeletedTodoUndo | null;
  note: NoteDocument;
  noteSaveStatus: "saved" | "saving";
  schedules: ScheduleEvent[];
  selectedDate: string;
  pomodoroDatesByMonth: Record<string, string[]>;
  gmail: MailPreview[];
  cloudStatus: CloudConnectionStatus;
  isSyncingCloud: boolean;
  weather: WeatherSummary;
  calendarMarks: CalendarDayMark[];
  systemMetrics: SystemMetrics;
  toastText: string | null;

  hydrateAll: () => Promise<void>;
  refreshWeather: (location: string, forceRefresh?: boolean) => Promise<void>;
  refreshSystemMetrics: () => Promise<void>;
  setSelectedDate: (dateYmd: string) => void;
  jumpToToday: () => void;
  refreshPomodoroDatesForMonth: (yearMonth: string) => Promise<void>;
  setTodoFilter: (filter: TodoFilter) => void;
  addTodo: (title: string, category: TodoCategory, dueDate: string | null) => void;
  toggleTodo: (id: string) => void;
  editTodo: (id: string, title: string) => void;
  editTodoFull: (
    id: string,
    title: string,
    category: TodoCategory,
    dueDate: string | null
  ) => void;
  deleteTodo: (id: string) => void;
  undoDeleteTodo: () => void;
  dismissUndoTodo: () => void;
  updateNoteDraft: (content: string) => void;
  persistNoteDraft: (content: string) => Promise<void>;
  addLocalSchedule: (
    title: string,
    eventDate: string,
    startTime: string,
    endTime: string | null
  ) => void;
  editLocalSchedule: (
    id: string,
    title: string,
    eventDate: string,
    startTime: string,
    endTime: string | null
  ) => void;
  removeLocalSchedule: (id: string) => void;
  connectCloud: (
    provider: CloudProvider,
    clientId: string,
    includeMail: boolean
  ) => Promise<void>;
  syncCloud: (
    provider: CloudProvider | "all",
    googleClientId: string,
    outlookClientId: string,
    silent?: boolean
  ) => Promise<void>;
  disconnectCloud: (provider: CloudProvider) => Promise<void>;
  showToast: (text: string) => void;
  clearToast: () => void;
}

export const useDashboardDataStore = create<DashboardDataState>((set, get) => ({
  runtime: null,
  todos: [],
  todoFilter: "All",
  deletedTodoUndo: null,
  note: {
    id: "daily-note",
    title: "Daily Note",
    content: "",
    updatedAt: new Date().toISOString(),
  },
  noteSaveStatus: "saved",
  schedules: [],
  selectedDate: getLocalDateYmd(),
  pomodoroDatesByMonth: {},
  gmail: [],
  cloudStatus: {
    googleConnected: false,
    outlookConnected: false,
    googleEmail: null,
    outlookEmail: null,
    lastSyncedAt: null,
    googleBuiltinConfigured: false,
    outlookBuiltinConfigured: false,
  },
  isSyncingCloud: false,
  weather: {
    tempC: 27,
    condition: "Partly Cloudy",
    aqi: 42,
    aqiLabel: "Good",
    location: "Jakarta",
  },
  calendarMarks: [],
  systemMetrics: {
    cpuPercent: 16,
    ramUsedGb: 6.4,
    ramTotalGb: 16,
    storageUsedGb: 214,
    storageTotalGb: 512,
    netDownMbps: 14.2,
    netUpMbps: 2.8,
  },
  toastText: null,

  hydrateAll: async () => {
    try {
      const currentYearMonth = getLocalDateYmd().slice(0, 7);
      const initialWeatherSeq = weatherRequestSeq;
      const [
        runtime,
        todos,
        note,
        schedules,
        gmail,
        cloudStatus,
        weather,
        calendarMarks,
        systemMetrics,
        pomodoroDates,
      ] = await Promise.all([
        getRuntimeInfo(),
        loadTodos(),
        loadNote(),
        loadSchedules(),
        loadMailCache(),
        getCloudStatus(),
        loadWeather().catch(() => get().weather),
        loadCalendarMarks(),
        loadSystemMetrics(),
        getPomodoroDatesInMonth(currentYearMonth),
      ]);

      set((state) => ({
        runtime,
        todos,
        note,
        noteSaveStatus: "saved",
        schedules,
        gmail,
        cloudStatus,
        weather:
          weatherRequestSeq === initialWeatherSeq ? weather : state.weather,
        calendarMarks,
        systemMetrics,
        pomodoroDatesByMonth: {
          ...state.pomodoroDatesByMonth,
          [currentYearMonth]: pomodoroDates,
        },
      }));
    } catch {
      get().showToast("Could not load local workspace data.");
    }
  },

  refreshWeather: async (location, forceRefresh = false) => {
    const seq = ++weatherRequestSeq;
    try {
      const weather = await loadWeather(location, forceRefresh);
      if (seq === weatherRequestSeq) {
        set({ weather });
      }
    } catch (err: unknown) {
      if (forceRefresh) {
        const message =
          err instanceof Error
            ? err.message
            : typeof err === "string" && err.trim()
              ? err
              : "Could not refresh weather.";
        get().showToast(message);
      }
    }
  },

  refreshSystemMetrics: async () => {
    const systemMetrics = await loadSystemMetrics();
    set({ systemMetrics });
  },

  setSelectedDate: (dateYmd) => {
    const trimmed = dateYmd.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return;
    set({ selectedDate: trimmed });
  },

  jumpToToday: () => set({ selectedDate: getLocalDateYmd() }),

  refreshPomodoroDatesForMonth: async (yearMonth) => {
    const trimmed = yearMonth.trim();
    if (!/^\d{4}-\d{2}$/.test(trimmed)) return;
    try {
      const dates = await getPomodoroDatesInMonth(trimmed);
      set((state) => ({
        pomodoroDatesByMonth: {
          ...state.pomodoroDatesByMonth,
          [trimmed]: dates,
        },
      }));
    } catch {
      // Ignore if pomodoro focus dates cannot be loaded
    }
  },

  setTodoFilter: (todoFilter) => set({ todoFilter }),

  addTodo: (title, category, dueDate) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const normalizedDueDate = dueDate?.trim() ? dueDate.trim() : null;
    const now = new Date().toISOString();
    const tempId = `temp-todo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticItem: TodoItem = {
      id: tempId,
      title: trimmed,
      category,
      isDone: false,
      dueDate: normalizedDueDate,
      createdAt: now,
      updatedAt: now,
    };

    set((state) => ({ todos: [optimisticItem, ...state.todos] }));

    void createTodo({
      title: trimmed,
      category,
      dueDate: normalizedDueDate,
    })
      .then((persisted) => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === tempId ? persisted : item)),
        }));
      })
      .catch(() => {
        set((state) => ({
          todos: state.todos.filter((item) => item.id !== tempId),
        }));
        get().showToast("Could not save new task.");
      });
  },

  toggleTodo: (id) => {
    if (id.startsWith("temp-")) return;
    const previous = get().todos.find((item) => item.id === id);
    if (!previous) return;

    set((state) => ({
      todos: state.todos.map((item) =>
        item.id === id
          ? { ...item, isDone: !item.isDone, updatedAt: new Date().toISOString() }
          : item
      ),
    }));

    void toggleTodoIpc(id)
      .then((persisted) => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? persisted : item)),
        }));
      })
      .catch(() => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? previous : item)),
        }));
        get().showToast("Could not update task status.");
      });
  },

  editTodo: (id, title) => {
    if (id.startsWith("temp-")) return;
    const trimmed = title.trim();
    if (!trimmed) return;
    const previous = get().todos.find((item) => item.id === id);
    if (!previous || previous.title === trimmed) return;

    set((state) => ({
      todos: state.todos.map((item) =>
        item.id === id
          ? { ...item, title: trimmed, updatedAt: new Date().toISOString() }
          : item
      ),
    }));

    void updateTodoTitle(id, trimmed)
      .then((persisted) => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? persisted : item)),
        }));
      })
      .catch(() => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? previous : item)),
        }));
        get().showToast("Could not update task title.");
      });
  },

  editTodoFull: (id, title, category, dueDate) => {
    if (id.startsWith("temp-")) return;
    const trimmed = title.trim();
    if (!trimmed) return;
    const normalizedDueDate = dueDate?.trim() ? dueDate.trim() : null;
    const previous = get().todos.find((item) => item.id === id);
    if (
      !previous ||
      (previous.title === trimmed &&
        previous.category === category &&
        previous.dueDate === normalizedDueDate)
    ) {
      return;
    }

    set((state) => ({
      todos: state.todos.map((item) =>
        item.id === id
          ? {
              ...item,
              title: trimmed,
              category,
              dueDate: normalizedDueDate,
              updatedAt: new Date().toISOString(),
            }
          : item
      ),
    }));

    void updateTodo({
      id,
      title: trimmed,
      category,
      dueDate: normalizedDueDate,
    })
      .then((persisted) => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? persisted : item)),
        }));
      })
      .catch(() => {
        set((state) => ({
          todos: state.todos.map((item) => (item.id === id ? previous : item)),
        }));
        get().showToast("Could not update task.");
      });
  },

  deleteTodo: (id) => {
    if (id.startsWith("temp-")) return;
    const stateBefore = get();
    const index = stateBefore.todos.findIndex((t) => t.id === id);
    if (index < 0) return;
    const item = stateBefore.todos[index];
    const previousUndo = stateBefore.deletedTodoUndo;

    set((state) => ({
      todos: state.todos.filter((t) => t.id !== id),
      deletedTodoUndo: { item, index },
    }));

    const deletePromise = deleteTodoIpc(id)
      .then(() => undefined)
      .catch(() => {
        set((state) => {
          const alreadyPresent = state.todos.some((t) => t.id === item.id);
          const restored = alreadyPresent ? state.todos : [...state.todos];
          if (!alreadyPresent) {
            restored.splice(Math.min(index, restored.length), 0, item);
          }
          return {
            todos: restored,
            deletedTodoUndo: previousUndo,
          };
        });
        get().showToast("Could not delete task.");
      })
      .finally(() => {
        if (pendingTodoDeletes.get(id) === deletePromise) {
          pendingTodoDeletes.delete(id);
        }
      });

    pendingTodoDeletes.set(id, deletePromise);
  },

  undoDeleteTodo: () => {
    const pending = get().deletedTodoUndo;
    if (!pending) return;
    const { item, index } = pending;

    set((state) => {
      const next = state.todos.some((t) => t.id === item.id)
        ? state.todos
        : [...state.todos];
      if (!state.todos.some((t) => t.id === item.id)) {
        next.splice(Math.min(index, next.length), 0, item);
      }
      return {
        todos: next,
        deletedTodoUndo: null,
      };
    });

    void (async () => {
      const inFlightDelete = pendingTodoDeletes.get(item.id);
      if (inFlightDelete) {
        try {
          await inFlightDelete;
        } catch {
          // Proceed to restore even if delete failed
        }
      }

      try {
        const persisted = await restoreTodo(item);
        set((state) => ({
          todos: state.todos.map((t) => (t.id === item.id ? persisted : t)),
        }));
      } catch {
        set((state) => ({
          todos: state.todos.filter((t) => t.id !== item.id),
          deletedTodoUndo: pending,
        }));
        get().showToast("Could not restore deleted task.");
      }
    })();
  },

  dismissUndoTodo: () => set({ deletedTodoUndo: null }),

  updateNoteDraft: (content) =>
    set((state) => ({
      note: { ...state.note, content },
      noteSaveStatus: "saving",
    })),

  persistNoteDraft: async (content) => {
    const current = get().note;
    try {
      const saved = await saveNote({
        id: current.id,
        title: current.title,
        content,
      });
      set((state) => {
        if (state.note.content === content) {
          return { note: saved, noteSaveStatus: "saved" };
        }
        return {
          note: { ...state.note, updatedAt: saved.updatedAt },
        };
      });
    } catch {
      set((state) =>
        state.note.content === content ? { noteSaveStatus: "saved" } : state
      );
      get().showToast("Could not save notes.");
    }
  },

  addLocalSchedule: (title, eventDate, startTime, endTime) => {
    const trimmed = title.trim();
    const trimmedDate = eventDate.trim() || getLocalDateYmd();
    const trimmedStart = startTime.trim();
    if (!trimmed || !trimmedStart) return;
    const normalizedEnd = endTime?.trim() ? endTime.trim() : null;
    const tempId = `temp-sched-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticItem: ScheduleEvent = {
      id: tempId,
      title: trimmed,
      eventDate: trimmedDate,
      startTime: trimmedStart,
      endTime: normalizedEnd,
      source: "local",
      updatedAt: new Date().toISOString(),
    };

    set((state) => ({
      schedules: [...state.schedules, optimisticItem].sort(compareScheduleEvents),
    }));

    void createSchedule({
      title: trimmed,
      eventDate: trimmedDate,
      startTime: trimmedStart,
      endTime: normalizedEnd,
    })
      .then((persisted) => {
        set((state) => ({
          schedules: state.schedules
            .map((item) => (item.id === tempId ? persisted : item))
            .sort(compareScheduleEvents),
        }));
      })
      .catch(() => {
        set((state) => ({
          schedules: state.schedules.filter((item) => item.id !== tempId),
        }));
        get().showToast("Could not save schedule event.");
      });
  },

  editLocalSchedule: (id, title, eventDate, startTime, endTime) => {
    if (id.startsWith("temp-")) return;
    const trimmedTitle = title.trim();
    const trimmedStart = startTime.trim();
    if (!trimmedTitle || !trimmedStart) return;
    const normalizedEnd = endTime?.trim() ? endTime.trim() : null;
    const previous = get().schedules.find((item) => item.id === id);
    if (!previous || previous.source !== "local") return;
    const trimmedDate = eventDate.trim() || previous.eventDate;
    if (
      previous.title === trimmedTitle &&
      previous.eventDate === trimmedDate &&
      previous.startTime === trimmedStart &&
      previous.endTime === normalizedEnd
    ) {
      return;
    }

    set((state) => ({
      schedules: state.schedules
        .map((item) =>
          item.id === id
            ? {
                ...item,
                title: trimmedTitle,
                eventDate: trimmedDate,
                startTime: trimmedStart,
                endTime: normalizedEnd,
                updatedAt: new Date().toISOString(),
              }
            : item
        )
        .sort(compareScheduleEvents),
    }));

    void updateSchedule({
      id,
      title: trimmedTitle,
      eventDate: trimmedDate,
      startTime: trimmedStart,
      endTime: normalizedEnd,
    })
      .then((persisted) => {
        set((state) => ({
          schedules: state.schedules
            .map((item) => (item.id === id ? persisted : item))
            .sort(compareScheduleEvents),
        }));
      })
      .catch(() => {
        set((state) => ({
          schedules: state.schedules
            .map((item) => (item.id === id ? previous : item))
            .sort(compareScheduleEvents),
        }));
        get().showToast("Could not update schedule event.");
      });
  },

  removeLocalSchedule: (id) => {
    if (id.startsWith("temp-")) return;
    const previous = get().schedules.find((s) => s.id === id);
    if (!previous) return;

    set((state) => ({
      schedules: state.schedules.filter((s) => s.id !== id),
    }));

    void deleteSchedule(id).catch(() => {
      set((state) => ({
        schedules: state.schedules.some((s) => s.id === previous.id)
          ? state.schedules
          : [...state.schedules, previous].sort(compareScheduleEvents),
      }));
      get().showToast("Could not remove schedule event.");
    });
  },

  connectCloud: async (provider, clientId, includeMail) => {
    const label = provider === "google" ? "Google" : "Microsoft Outlook";
    set({ isSyncingCloud: true });
    try {
      const result = await connectCloudProvider(provider, clientId, includeMail);
      const [schedules, mail] = await Promise.all([
        loadSchedules(),
        loadMailCache(),
      ]);
      set({
        cloudStatus: result.status,
        schedules,
        gmail: mail,
        isSyncingCloud: false,
      });
      get().showToast(
        `Connected ${label} (${result.schedulesCount} events, ${result.mailCount} messages).`
      );
    } catch (err: unknown) {
      set({ isSyncingCloud: false });
      get().showToast(
        err instanceof Error ? err.message : `Could not connect ${label}.`
      );
    }
  },

  syncCloud: async (
    provider,
    googleClientId,
    outlookClientId,
    silent = false
  ) => {
    if (get().isSyncingCloud) return;
    const label =
      provider === "all"
        ? "cloud accounts"
        : provider === "google"
          ? "Google"
          : "Microsoft Outlook";
    set({ isSyncingCloud: true });
    try {
      const result = await syncCloudProvider(
        provider,
        googleClientId,
        outlookClientId
      );
      const [schedules, mail] = await Promise.all([
        loadSchedules(),
        loadMailCache(),
      ]);
      set({
        cloudStatus: result.status,
        schedules,
        gmail: mail,
        isSyncingCloud: false,
      });
      if (!silent) {
        get().showToast(
          `Synced ${label} (${result.schedulesCount} events, ${result.mailCount} messages).`
        );
      }
    } catch (err: unknown) {
      set({ isSyncingCloud: false });
      if (!silent) {
        get().showToast(
          err instanceof Error ? err.message : `Could not sync ${label}.`
        );
      }
    }
  },

  disconnectCloud: async (provider) => {
    const label = provider === "google" ? "Google" : "Microsoft Outlook";
    set({ isSyncingCloud: true });
    try {
      const status = await disconnectCloudProvider(provider);
      const [schedules, mail] = await Promise.all([
        loadSchedules(),
        loadMailCache(),
      ]);
      set({
        cloudStatus: status,
        schedules,
        gmail: mail,
        isSyncingCloud: false,
      });
      get().showToast(`Disconnected ${label}.`);
    } catch (err: unknown) {
      set({ isSyncingCloud: false });
      get().showToast(
        err instanceof Error ? err.message : `Could not disconnect ${label}.`
      );
    }
  },

  showToast: (toastText) => set({ toastText }),

  clearToast: () => set({ toastText: null }),
}));
