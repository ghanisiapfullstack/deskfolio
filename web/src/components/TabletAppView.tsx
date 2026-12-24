import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DEMO_THEMES, type DemoThemeId, type DemoThemeSpec } from "../data/themes";
import {
  createDefaultTabletState,
  formatLocalDateKey,
  loadTabletState,
  saveTabletState,
  type TabletScheduleItem,
  type TabletStateSnapshot,
  type TabletTodoCategory,
  type TabletTodoItem,
} from "../utils/tabletStorage";
import {
  fetchTabletWeather,
  type TabletWeatherData,
} from "../utils/tabletWeather";
import type { AppRoute } from "./Navbar";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

export interface TabletAppViewProps {
  onNavigate: (route: AppRoute) => void;
}

type AmbientSound = "off" | "rain" | "brown";
type TodoFilter = "all" | "today" | "work" | "personal";

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getDayOfYear(date: Date): { day: number; total: number } {
  const start = new Date(date.getFullYear(), 0, 1);
  const diff = date.getTime() - start.getTime();
  const day = Math.floor(diff / 86_400_000) + 1;
  const isLeap =
    (date.getFullYear() % 4 === 0 && date.getFullYear() % 100 !== 0) ||
    date.getFullYear() % 400 === 0;
  return { day, total: isLeap ? 366 : 365 };
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function shiftDateKey(key: string, deltaDays: number): string {
  const dt = parseDateKey(key);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalDateKey(dt);
}

function formatReadableDate(key: string, todayKey: string): string {
  if (key === todayKey) return "Today";
  if (key === shiftDateKey(todayKey, 1)) return "Tomorrow";
  if (key === shiftDateKey(todayKey, -1)) return "Yesterday";
  return parseDateKey(key).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function renderSimpleMarkdown(md: string): string[] {
  return md.split("\n");
}

function renderInlineEmphasis(text: string): Array<string | { type: "b" | "i"; text: string }> {
  const tokens: Array<string | { type: "b" | "i"; text: string }> = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "b", text: raw.slice(2, -2) });
    } else {
      tokens.push({ type: "i", text: raw.slice(1, -1) });
    }
    lastIndex = match.index + raw.length;
    match = regex.exec(text);
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function TabletAppView({ onNavigate }: TabletAppViewProps) {
  const [state, setState] = useState<TabletStateSnapshot>(() =>
    createDefaultTabletState()
  );
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const todayKey = formatLocalDateKey(now);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [calendarMonth, setCalendarMonth] = useState<Date>(
    () => new Date(now.getFullYear(), now.getMonth(), 1)
  );
  const [weather, setWeather] = useState<TabletWeatherData | null>(null);

  // Notes & UI state
  const [noteDraft, setNoteDraft] = useState(state.noteMarkdown);
  const [noteMode, setNoteMode] = useState<"write" | "preview">("preview");
  const [noteSavedLabel, setNoteSavedLabel] = useState<"Saved" | "Saving...">("Saved");
  const [todoFilter, setTodoFilter] = useState<TodoFilter>("all");
  const [todoInput, setTodoInput] = useState("");
  const [todoCategory, setTodoCategory] = useState<TabletTodoCategory>("work");
  const [todoDueOption, setTodoDueOption] = useState<"none" | "today" | "tomorrow">("today");
  const [todoComposerFocused, setTodoComposerFocused] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [undoTodo, setUndoTodo] = useState<TabletTodoItem | null>(null);

  // Schedule Modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState(todayKey);
  const [eventAllDay, setEventAllDay] = useState(false);
  const [eventStart, setEventStart] = useState("10:00");
  const [eventEnd, setEventEnd] = useState("11:00");

  // Settings / Theme Drawer
  const [studioOpen, setStudioOpen] = useState(false);
  const [cityInput, setCityInput] = useState("Jakarta");
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");

  // Focus Pomodoro + Ambient Audio
  const [focusPresetMin, setFocusPresetMin] = useState<25 | 5 | 15>(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [ambient, setAmbient] = useState<AmbientSound>("off");
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Tablet PWA Capabilities: Wake Lock, Fullscreen, Install Prompt
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installTipOpen, setInstallTipOpen] = useState(false);

  const isStandalone = useMemo(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true
    );
  }, []);

  // Hydrate from IndexedDB once on mount
  useEffect(() => {
    let mounted = true;
    loadTabletState().then((loaded) => {
      if (!mounted) return;
      setState(loaded);
      setNoteDraft(loaded.noteMarkdown);
      setCityInput(loaded.weatherCity);
      setHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Persist to IndexedDB (debounced 500ms)
  useEffect(() => {
    if (!hydrated) return;
    const handle = window.setTimeout(() => {
      void saveTabletState(state);
    }, 500);
    return () => window.clearTimeout(handle);
  }, [state, hydrated]);

  // Debounced notes auto-save (600ms)
  useEffect(() => {
    if (!hydrated) return;
    if (noteDraft === state.noteMarkdown) return;
    setNoteSavedLabel("Saving...");
    const handle = window.setTimeout(() => {
      setState((prev) => ({ ...prev, noteMarkdown: noteDraft }));
      setNoteSavedLabel("Saved");
    }, 600);
    return () => window.clearTimeout(handle);
  }, [noteDraft, hydrated, state.noteMarkdown]);

  // Live Clock ticker
  useEffect(() => {
    const intervalMs = state.showSeconds ? 1000 : 15_000;
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [state.showSeconds]);

  // Live Open-Meteo Weather & 30-min refresh
  useEffect(() => {
    let active = true;
    const load = () => {
      fetchTabletWeather(state.weatherCity).then((data) => {
        if (active && data) setWeather(data);
      });
    };
    load();
    const id = window.setInterval(load, 30 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [state.weatherCity]);

  // Keyboard [ ] theme switching
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "[" || e.key === "]") {
        const delta = e.key === "]" ? 1 : -1;
        setState((prev) => {
          const idx = DEMO_THEMES.findIndex((t) => t.id === prev.themeId);
          const next =
            DEMO_THEMES[(idx + delta + DEMO_THEMES.length) % DEMO_THEMES.length];
          return { ...prev, themeId: next.id };
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Capture Android Chrome Install Prompt
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Wake Lock manager
  const requestWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return false;
    try {
      const sentinel = await nav.wakeLock.request("screen");
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      return true;
    } catch {
      setWakeLockActive(false);
      return false;
    }
  }, []);

  const toggleWakeLock = async () => {
    if (wakeLockActive && wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }
    await requestWakeLock();
  };

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && wakeLockActive) {
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      void wakeLockRef.current?.release().catch(() => undefined);
    };
  }, [wakeLockActive, requestWakeLock]);

  // Pomodoro countdown
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (focusPresetMin === 25) {
            const key = formatLocalDateKey(new Date());
            setState((s) => ({
              ...s,
              pomodoroByDate: {
                ...s.pomodoroByDate,
                [key]: (s.pomodoroByDate[key] ?? 0) + 1,
              },
            }));
          }
          return focusPresetMin * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, focusPresetMin]);

  // Ambient Web Audio generator (Rain / Brown Noise)
  const stopAmbientAudio = useCallback(() => {
    try {
      audioSourceRef.current?.stop();
    } catch {
      // already stopped
    }
    audioSourceRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  }, []);

  useEffect(() => {
    stopAmbientAudio();
    if (ambient === "off") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (ambient === "brown") {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 2.2;
        } else {
          lastOut = 0.86 * lastOut + 0.14 * white;
          data[i] = lastOut * 0.45;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = ambient === "rain" ? "bandpass" : "lowpass";
      filter.frequency.value = ambient === "rain" ? 950 : 320;

      const gain = ctx.createGain();
      gain.gain.value = ambient === "rain" ? 0.14 : 0.2;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      audioCtxRef.current = ctx;
      audioSourceRef.current = source;
    } catch {
      setAmbient("off");
    }
    return () => stopAmbientAudio();
  }, [ambient, stopAmbientAudio]);

  // Undo toast auto-dismiss
  useEffect(() => {
    if (!undoTodo) return;
    const id = window.setTimeout(() => setUndoTodo(null), 5000);
    return () => window.clearTimeout(id);
  }, [undoTodo]);

  // Derived theme & styles
  const activeTheme: DemoThemeSpec = useMemo(
    () =>
      DEMO_THEMES.find((t) => t.id === state.themeId) ?? DEMO_THEMES[0],
    [state.themeId]
  );

  const subtleSurface = activeTheme.isDark
    ? "rgba(255, 255, 255, 0.07)"
    : activeTheme.useWallpaper
      ? "rgba(255, 255, 255, 0.56)"
      : "rgba(30, 29, 26, 0.045)";

  const hairline = activeTheme.isDark
    ? "rgba(255, 255, 255, 0.12)"
    : "rgba(30, 29, 26, 0.11)";

  const cardStyle: CSSProperties = {
    backgroundColor: activeTheme.useWallpaper
      ? "rgba(255, 255, 255, 0.52)"
      : activeTheme.cardBg,
    borderColor: activeTheme.cardBorder,
    borderRadius: activeTheme.radius,
    backdropFilter:
      activeTheme.blur === "0px"
        ? undefined
        : activeTheme.useWallpaper
          ? "blur(24px) saturate(165%)"
          : `blur(${activeTheme.blur})`,
    WebkitBackdropFilter:
      activeTheme.blur === "0px"
        ? undefined
        : activeTheme.useWallpaper
          ? "blur(24px) saturate(165%)"
          : `blur(${activeTheme.blur})`,
    boxShadow: activeTheme.isDark
      ? "0 12px 32px -20px rgba(0,0,0,0.55)"
      : "0 12px 32px -22px rgba(30,29,26,0.2)",
  };

  const canvasStyle: CSSProperties = activeTheme.useWallpaper
    ? {
        backgroundColor: "#d5e6f8",
        backgroundImage: [
          "radial-gradient(56% 62% at 20% 24%, rgba(255, 255, 255, 0.92) 0%, rgba(220, 237, 255, 0.55) 45%, rgba(180, 212, 248, 0) 75%)",
          "radial-gradient(62% 70% at 76% 36%, rgba(92, 160, 232, 0.68) 0%, rgba(124, 182, 242, 0.36) 46%, rgba(160, 204, 248, 0) 78%)",
          "radial-gradient(68% 64% at 48% 82%, rgba(56, 128, 212, 0.58) 0%, rgba(114, 176, 238, 0.28) 52%, rgba(204, 226, 248, 0) 80%)",
          "linear-gradient(145deg, #eef6ff 0%, #cce1f8 52%, #9dc4ee 100%)",
        ].join(", "),
        color: activeTheme.ink,
      }
    : {
        background: activeTheme.canvasBg,
        color: activeTheme.ink,
      };

  // Clock & date computations
  const clockHours = String(now.getHours()).padStart(2, "0");
  const clockMinutes = String(now.getMinutes()).padStart(2, "0");
  const clockSeconds = String(now.getSeconds()).padStart(2, "0");
  const dayProgress =
    ((now.getHours() * 60 + now.getMinutes()) / (24 * 60)) * 100;
  const { day: dayOfYear, total: daysInYear } = getDayOfYear(now);
  const topDateLabel = now.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const fullDateLabel = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  // Schedules for selected date & upcoming
  const selectedDayEvents = useMemo(
    () =>
      state.schedules
        .filter((ev) => ev.eventDate === selectedDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [state.schedules, selectedDate]
  );

  const upcomingEvents = useMemo(
    () =>
      state.schedules
        .filter((ev) => ev.eventDate > selectedDate)
        .sort((a, b) =>
          `${a.eventDate} ${a.startTime}`.localeCompare(
            `${b.eventDate} ${b.startTime}`
          )
        )
        .slice(0, 3),
    [state.schedules, selectedDate]
  );

  // Calendar grid for current month
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysCount = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number; key: string } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysCount; d++) {
      cells.push({
        day: d,
        key: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      });
    }
    return cells;
  }, [calendarMonth]);

  const scheduleDateSet = useMemo(
    () => new Set(state.schedules.map((s) => s.eventDate)),
    [state.schedules]
  );

  const taskDateSet = useMemo(
    () =>
      new Set(
        state.todos
          .filter((t) => !t.completed && t.dueDate)
          .map((t) => t.dueDate as string)
      ),
    [state.todos]
  );

  // Filtered todos
  const { openTodos, completedTodos, totalDone } = useMemo(() => {
    const allOpen = state.todos.filter((t) => !t.completed);
    const allDone = state.todos.filter((t) => t.completed);
    const filteredOpen = allOpen.filter((t) => {
      if (todoFilter === "today") return t.dueDate === todayKey;
      if (todoFilter === "work") return t.category === "work";
      if (todoFilter === "personal") return t.category === "personal";
      return true;
    });
    return {
      openTodos: filteredOpen,
      completedTodos: allDone,
      totalDone: allDone.length,
    };
  }, [state.todos, todoFilter, todayKey]);

  // Actions
  const handleAddTodo = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = todoInput.trim();
    if (!trimmed) return;
    const dueDate =
      todoDueOption === "today"
        ? todayKey
        : todoDueOption === "tomorrow"
          ? shiftDateKey(todayKey, 1)
          : null;
    const next: TabletTodoItem = {
      id: `td-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      completed: false,
      category: todoCategory,
      dueDate,
      createdAt: Date.now(),
    };
    setState((prev) => ({ ...prev, todos: [next, ...prev.todos] }));
    setTodoInput("");
  };

  const toggleTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t
      ),
    }));
  };

  const deleteTodo = (item: TabletTodoItem) => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => t.id !== item.id),
    }));
    setUndoTodo(item);
  };

  const restoreDeletedTodo = () => {
    if (!undoTodo) return;
    setState((prev) => ({
      ...prev,
      todos: [undoTodo, ...prev.todos],
    }));
    setUndoTodo(null);
  };

  const addQuickDeepWork = () => {
    const baseHour = Math.min(21, Math.max(9, now.getHours() + 1));
    const startTime = `${String(baseHour).padStart(2, "0")}:00`;
    const endTime = `${String(baseHour + 1).padStart(2, "0")}:00`;
    const next: TabletScheduleItem = {
      id: `ev-${Date.now()}`,
      title: "Deep Work",
      eventDate: selectedDate,
      startTime,
      endTime,
      tag: "Focus 1h",
    };
    setState((prev) => ({ ...prev, schedules: [...prev.schedules, next] }));
  };

  const openNewEventModal = () => {
    setEventTitle("");
    setEventDate(selectedDate);
    setEventAllDay(false);
    setEventStart("10:00");
    setEventEnd("11:00");
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = (e: FormEvent) => {
    e.preventDefault();
    const title = eventTitle.trim();
    if (!title) return;
    const next: TabletScheduleItem = {
      id: `ev-${Date.now()}`,
      title,
      eventDate,
      startTime: eventAllDay ? "All day" : eventStart,
      endTime: eventAllDay ? undefined : eventEnd || undefined,
    };
    setState((prev) => ({ ...prev, schedules: [...prev.schedules, next] }));
    setSelectedDate(eventDate);
    setScheduleModalOpen(false);
  };

  const deleteSchedule = (id: string) => {
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((s) => s.id !== id),
    }));
  };

  const handleInstallPwa = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
      return;
    }
    setInstallTipOpen(true);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser rejected fullscreen
    }
  };

  const todayPomodoros = state.pomodoroByDate[todayKey] ?? 0;
  const timerMin = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const timerSec = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div
      style={canvasStyle}
      className="min-h-dvh w-full flex flex-col px-3 sm:px-4 lg:px-5 py-3 select-none"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = nameDraft.trim() || "Friend";
                setState((prev) => ({ ...prev, displayName: cleaned }));
                setEditingName(false);
              }}
              className="inline-flex items-center gap-1.5"
            >
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => {
                  const cleaned = nameDraft.trim() || state.displayName;
                  setState((prev) => ({ ...prev, displayName: cleaned }));
                  setEditingName(false);
                }}
                autoFocus
                maxLength={24}
                aria-label="Your name"
                style={{
                  backgroundColor: subtleSurface,
                  borderColor: hairline,
                  color: activeTheme.ink,
                }}
                className="h-8 w-32 rounded-lg border px-2 text-sm font-medium outline-none"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(state.displayName);
                setEditingName(true);
              }}
              title="Tap to customize name"
              className="tactile-btn text-left text-sm sm:text-base font-medium tracking-tight cursor-pointer"
              style={{ color: activeTheme.ink }}
            >
              {getGreeting(now.getHours())}, {state.displayName}
            </button>
          )}

          <span
            className="text-xs sm:text-[13px]"
            style={{ color: activeTheme.inkMuted }}
          >
            / {topDateLabel}
          </span>

          {weather && (
            <span
              style={{
                backgroundColor: subtleSurface,
                borderColor: hairline,
                color: activeTheme.ink,
              }}
              className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
            >
              <span>{weather.temperatureC}°C</span>
              <span style={{ color: activeTheme.inkMuted }}>·</span>
              <span>{weather.condition}</span>
              {weather.aqi !== null && (
                <>
                  <span style={{ color: activeTheme.inkMuted }}>·</span>
                  <span>AQI {weather.aqi}</span>
                </>
              )}
            </span>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!isStandalone && (
            <button
              type="button"
              onClick={handleInstallPwa}
              style={{
                backgroundColor: activeTheme.accent,
                color: activeTheme.accentInk,
              }}
              className="tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleWakeLock}
            title="Keep tablet screen awake on desk stand"
            style={{
              backgroundColor: wakeLockActive
                ? activeTheme.accent
                : subtleSurface,
              borderColor: wakeLockActive ? activeTheme.accent : hairline,
              color: wakeLockActive ? activeTheme.accentInk : activeTheme.ink,
            }}
            className="tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium cursor-pointer"
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">
              {wakeLockActive ? "Awake On" : "Keep Awake"}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            style={{
              backgroundColor: subtleSurface,
              borderColor: hairline,
              color: activeTheme.ink,
            }}
            className="tactile-btn inline-flex h-9 w-9 items-center justify-center rounded-full border cursor-pointer"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            style={{
              backgroundColor: subtleSurface,
              borderColor: hairline,
              color: activeTheme.ink,
            }}
            className="tactile-btn inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium cursor-pointer"
          >
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: activeTheme.accent }}
            />
            <span className="hidden sm:inline">{activeTheme.name}</span>
            <Settings2 className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Responsive Bento Board: 4-col landscape tablet, 2-col portrait tablet, 1-col mobile */}
      <main className="flex-1 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 min-h-0">
        {/* Column 1: Clock + Summary & Notes */}
        <div className="flex flex-col gap-3.5 min-h-0">
          {/* Editorial Clock Card */}
          <section
            style={cardStyle}
            className="border p-5 flex flex-col justify-between"
          >
            <div className="flex items-baseline gap-1">
              <span
                className="font-display tabular-nums text-[56px] sm:text-[64px] leading-none tracking-[-0.03em]"
                style={{ color: activeTheme.ink }}
              >
                {clockHours}:{clockMinutes}
              </span>
              {state.showSeconds && (
                <span
                  className="font-mono-tabular text-base ml-1"
                  style={{ color: activeTheme.inkMuted }}
                >
                  {clockSeconds}
                </span>
              )}
            </div>

            <div className="mt-4">
              <div
                className="h-[2px] w-full rounded-full overflow-hidden"
                style={{ backgroundColor: hairline }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${dayProgress.toFixed(1)}%`,
                    backgroundColor: activeTheme.accent,
                  }}
                />
              </div>
              <div
                className="mt-2.5 flex items-center justify-between text-xs"
                style={{ color: activeTheme.inkMuted }}
              >
                <span>{fullDateLabel}</span>
                <span className="font-mono-tabular">
                  Day {dayOfYear}/{daysInYear}
                </span>
              </div>
            </div>
          </section>

          {/* Summary & Notes Card */}
          <section
            style={cardStyle}
            className="border p-4 flex-1 flex flex-col min-h-[260px]"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: hairline }}>
              <div className="flex items-center gap-2">
                <h2
                  className="text-[11px] font-semibold uppercase tracking-[0.11em]"
                  style={{ color: activeTheme.inkMuted }}
                >
                  Summary & Notes
                </h2>
                <span
                  className="text-[11px]"
                  style={{ color: activeTheme.inkMuted }}
                >
                  {noteSavedLabel}
                </span>
              </div>

              <div
                className="inline-flex rounded-full p-0.5 text-[11px]"
                style={{ backgroundColor: subtleSurface }}
              >
                <button
                  type="button"
                  onClick={() => setNoteMode("write")}
                  style={
                    noteMode === "write"
                      ? {
                          backgroundColor: activeTheme.accent,
                          color: activeTheme.accentInk,
                        }
                      : { color: activeTheme.inkMuted }
                  }
                  className="tactile-btn rounded-full px-2.5 py-1 font-medium cursor-pointer"
                >
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setNoteMode("preview")}
                  style={
                    noteMode === "preview"
                      ? {
                          backgroundColor: activeTheme.accent,
                          color: activeTheme.accentInk,
                        }
                      : { color: activeTheme.inkMuted }
                  }
                  className="tactile-btn rounded-full px-2.5 py-1 font-medium cursor-pointer"
                >
                  Preview
                </button>
              </div>
            </div>

            {noteMode === "write" ? (
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write notes, meeting thoughts, or scratchpad items..."
                style={{ color: activeTheme.ink }}
                className="mt-3 flex-1 w-full resize-none bg-transparent text-sm leading-relaxed outline-none select-text"
              />
            ) : (
              <div
                onClick={() => setNoteMode("write")}
                className="mt-3 flex-1 overflow-y-auto space-y-1.5 text-sm leading-relaxed cursor-text select-text"
              >
                {renderSimpleMarkdown(noteDraft).map((line, i) => {
                  if (!line.trim()) return <div key={i} className="h-2" />;
                  if (line.startsWith("# ")) {
                    return (
                      <h3
                        key={i}
                        className="font-display text-xl tracking-tight"
                        style={{ color: activeTheme.ink }}
                      >
                        {line.slice(2)}
                      </h3>
                    );
                  }
                  if (line.startsWith("- ") || line.startsWith("* ")) {
                    return (
                      <div key={i} className="flex items-start gap-2">
                        <span
                          className="mt-2 h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: activeTheme.accent }}
                        />
                        <span>
                          {renderInlineEmphasis(line.slice(2)).map((tok, idx) =>
                            typeof tok === "string" ? (
                              <span key={idx}>{tok}</span>
                            ) : tok.type === "b" ? (
                              <strong key={idx}>{tok.text}</strong>
                            ) : (
                              <em key={idx}>{tok.text}</em>
                            )
                          )}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <p key={i} className="m-0">
                      {renderInlineEmphasis(line).map((tok, idx) =>
                        typeof tok === "string" ? (
                          <span key={idx}>{tok}</span>
                        ) : tok.type === "b" ? (
                          <strong key={idx}>{tok.text}</strong>
                        ) : (
                          <em key={idx}>{tok.text}</em>
                        )
                      )}
                    </p>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Column 2: Linked Schedule */}
        <section
          style={cardStyle}
          className="border p-4 flex flex-col min-h-[340px]"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: hairline }}>
            <div>
              <h2
                className="text-[11px] font-semibold uppercase tracking-[0.11em]"
                style={{ color: activeTheme.inkMuted }}
              >
                {formatReadableDate(selectedDate, todayKey)}&apos;s Schedule
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, -1))}
                aria-label="Previous day"
                style={{ color: activeTheme.inkMuted }}
                className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-full hover:opacity-80 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, 1))}
                aria-label="Next day"
                style={{ color: activeTheme.inkMuted }}
                className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-full hover:opacity-80 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={openNewEventModal}
                aria-label="Add schedule event"
                style={{
                  backgroundColor: activeTheme.accent,
                  color: activeTheme.accentInk,
                }}
                className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="mt-3 flex-1 flex flex-col gap-2.5 overflow-y-auto">
            {selectedDayEvents.length === 0 ? (
              <div
                style={{
                  backgroundColor: subtleSurface,
                  borderColor: hairline,
                }}
                className="rounded-2xl border p-4 text-center"
              >
                <p
                  className="m-0 text-sm font-semibold"
                  style={{ color: activeTheme.ink }}
                >
                  Clear day
                </p>
                <p
                  className="mt-1 mb-3 text-xs"
                  style={{ color: activeTheme.inkMuted }}
                >
                  Nothing scheduled yet. Block a focused session or add an event.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={openNewEventModal}
                    style={{
                      backgroundColor: activeTheme.accent,
                      color: activeTheme.accentInk,
                    }}
                    className="tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={addQuickDeepWork}
                    style={{
                      backgroundColor: activeTheme.cardBg,
                      borderColor: hairline,
                      color: activeTheme.ink,
                    }}
                    className="tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium cursor-pointer"
                  >
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>+ Deep Work 1h</span>
                  </button>
                </div>
              </div>
            ) : (
              selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    backgroundColor: subtleSurface,
                    borderColor: hairline,
                  }}
                  className="group rounded-2xl border px-3.5 py-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div
                      className="font-mono-tabular text-[11px] font-medium"
                      style={{ color: activeTheme.accent }}
                    >
                      {ev.startTime}
                      {ev.endTime ? ` - ${ev.endTime}` : ""}
                    </div>
                    <div
                      className="mt-0.5 text-sm font-semibold truncate"
                      style={{ color: activeTheme.ink }}
                    >
                      {ev.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteSchedule(ev.id)}
                    aria-label={`Delete ${ev.title}`}
                    style={{ color: activeTheme.inkMuted }}
                    className="tactile-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}

            {upcomingEvents.length > 0 && (
              <div className="mt-auto pt-3 border-t" style={{ borderColor: hairline }}>
                <div
                  className="text-[10px] font-semibold uppercase tracking-[0.12em] mb-2"
                  style={{ color: activeTheme.inkMuted }}
                >
                  Upcoming
                </div>
                <div className="space-y-1.5">
                  {upcomingEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedDate(ev.eventDate)}
                      style={{
                        backgroundColor: subtleSurface,
                        color: activeTheme.ink,
                      }}
                      className="tactile-btn w-full rounded-xl px-3 py-2 text-left flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-medium truncate">{ev.title}</span>
                      <span
                        className="font-mono-tabular shrink-0 text-[11px]"
                        style={{ color: activeTheme.inkMuted }}
                      >
                        {formatReadableDate(ev.eventDate, todayKey)} · {ev.startTime}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Column 3: To-Do List */}
        <section
          style={cardStyle}
          className="border p-4 flex flex-col min-h-[340px]"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5">
            <h2
              className="text-[11px] font-semibold uppercase tracking-[0.11em]"
              style={{ color: activeTheme.inkMuted }}
            >
              To-Do List
            </h2>
            <span
              className="font-mono-tabular text-xs"
              style={{ color: activeTheme.inkMuted }}
            >
              {totalDone}/{state.todos.length} done
            </span>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b" style={{ borderColor: hairline }}>
            {(
              [
                { id: "all", label: "All" },
                { id: "today", label: "Today" },
                { id: "work", label: "Work" },
                { id: "personal", label: "Personal" },
              ] as const
            ).map((f) => {
              const active = todoFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTodoFilter(f.id)}
                  style={
                    active
                      ? {
                          backgroundColor: activeTheme.accent,
                          color: activeTheme.accentInk,
                        }
                      : {
                          backgroundColor: subtleSurface,
                          color: activeTheme.inkMuted,
                        }
                  }
                  className="tactile-btn rounded-full px-3 py-1 text-xs font-medium cursor-pointer"
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          {/* Todo List Items */}
          <div className="mt-2.5 flex-1 overflow-y-auto space-y-1.5">
            {openTodos.length === 0 ? (
              <p
                className="py-6 text-center text-xs"
                style={{ color: activeTheme.inkMuted }}
              >
                All clear in this filter.
              </p>
            ) : (
              openTodos.map((item) => (
                <div
                  key={item.id}
                  style={{ borderColor: hairline }}
                  className="flex items-start gap-2.5 rounded-xl px-2 py-2 border-b"
                >
                  <button
                    type="button"
                    onClick={() => toggleTodo(item.id)}
                    aria-label={`Complete ${item.title}`}
                    style={{ borderColor: activeTheme.inkMuted }}
                    className="tactile-btn mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm leading-snug"
                      style={{ color: activeTheme.ink }}
                    >
                      {item.title}
                    </div>
                    <div
                      className="mt-0.5 text-[11px] uppercase tracking-wider"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      {item.category}
                      {item.dueDate
                        ? ` · ${formatReadableDate(item.dueDate, todayKey)}`
                        : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteTodo(item)}
                    aria-label={`Delete ${item.title}`}
                    style={{ color: activeTheme.inkMuted }}
                    className="tactile-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))
            )}

            {completedTodos.length > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowCompleted((s) => !s)}
                  className="text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                  style={{ color: activeTheme.inkMuted }}
                >
                  {showCompleted ? "v" : ">"} Completed ({completedTodos.length})
                </button>
                {showCompleted && (
                  <div className="mt-1.5 space-y-1">
                    {completedTodos.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 px-2 py-1.5 opacity-65"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTodo(item.id)}
                          aria-label={`Reopen ${item.title}`}
                          style={{
                            backgroundColor: activeTheme.accent,
                            color: activeTheme.accentInk,
                          }}
                          className="tactile-btn flex h-5 w-5 shrink-0 items-center justify-center rounded-md cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <span className="flex-1 text-xs line-through truncate">
                          {item.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteTodo(item)}
                          aria-label={`Delete ${item.title}`}
                          style={{ color: activeTheme.inkMuted }}
                          className="tactile-btn inline-flex h-7 w-7 items-center justify-center rounded-full cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Progressive-disclosure 1-row Composer */}
          <form
            onSubmit={handleAddTodo}
            onFocus={() => setTodoComposerFocused(true)}
            className="mt-3 pt-2.5 border-t"
            style={{ borderColor: hairline }}
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={todoInput}
                onChange={(e) => setTodoInput(e.target.value)}
                placeholder="Add a task..."
                style={{
                  backgroundColor: subtleSurface,
                  borderColor: hairline,
                  color: activeTheme.ink,
                }}
                className="h-10 flex-1 rounded-xl border px-3 text-sm outline-none select-text"
              />
              <button
                type="submit"
                aria-label="Add task"
                style={{
                  backgroundColor: activeTheme.accent,
                  color: activeTheme.accentInk,
                }}
                className="tactile-btn inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {(todoComposerFocused || todoInput.trim().length > 0) && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="inline-flex gap-1">
                  {(["work", "personal"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTodoCategory(cat)}
                      style={
                        todoCategory === cat
                          ? {
                              backgroundColor: activeTheme.accent,
                              color: activeTheme.accentInk,
                            }
                          : {
                              backgroundColor: subtleSurface,
                              color: activeTheme.inkMuted,
                            }
                      }
                      className="tactile-btn rounded-full px-2.5 py-1 capitalize cursor-pointer"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="inline-flex gap-1">
                  {(
                    [
                      { id: "none", label: "No due" },
                      { id: "today", label: "Today" },
                      { id: "tomorrow", label: "Tomorrow" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTodoDueOption(opt.id)}
                      style={
                        todoDueOption === opt.id
                          ? {
                              backgroundColor: activeTheme.accent,
                              color: activeTheme.accentInk,
                            }
                          : {
                              backgroundColor: subtleSurface,
                              color: activeTheme.inkMuted,
                            }
                      }
                      className="tactile-btn rounded-full px-2.5 py-1 cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </section>

        {/* Column 4: Calendar + Focus Pomodoro Hub */}
        <div className="flex flex-col gap-3.5 min-h-0">
          {/* Interactive Calendar */}
          <section style={cardStyle} className="border p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2
                className="font-display text-xl tracking-tight"
                style={{ color: activeTheme.ink }}
              >
                {calendarMonth.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setCalendarMonth(
                      new Date(now.getFullYear(), now.getMonth(), 1)
                    );
                    setSelectedDate(todayKey);
                  }}
                  style={{ color: activeTheme.inkMuted }}
                  className="tactile-btn px-2 py-1 text-xs font-medium cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      (m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)
                    )
                  }
                  aria-label="Previous month"
                  style={{ color: activeTheme.inkMuted }}
                  className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      (m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)
                    )
                  }
                  aria-label="Next month"
                  style={{ color: activeTheme.inkMuted }}
                  className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: activeTheme.inkMuted }}
            >
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-1 text-center">
              {calendarDays.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} />;
                const isSelected = cell.key === selectedDate;
                const isToday = cell.key === todayKey;
                const hasPlan = scheduleDateSet.has(cell.key);
                const hasTask = taskDateSet.has(cell.key);
                const hasFocus = (state.pomodoroByDate[cell.key] ?? 0) > 0;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDate(cell.key)}
                    className="tactile-btn flex flex-col items-center justify-center py-1 cursor-pointer"
                  >
                    <span
                      style={
                        isSelected
                          ? {
                              backgroundColor: activeTheme.accent,
                              color: activeTheme.accentInk,
                            }
                          : isToday
                            ? {
                                borderColor: activeTheme.accent,
                                color: activeTheme.ink,
                              }
                            : { color: activeTheme.ink }
                      }
                      className={`font-mono-tabular inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium ${
                        isToday && !isSelected ? "border" : ""
                      }`}
                    >
                      {cell.day}
                    </span>
                    <span className="mt-0.5 flex items-center gap-0.5 h-1.5">
                      {hasPlan && (
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: activeTheme.accent }}
                        />
                      )}
                      {hasTask && (
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: activeTheme.ink }}
                        />
                      )}
                      {hasFocus && (
                        <span
                          className="h-1 w-1 rounded-full"
                          style={{ backgroundColor: "#4A7850" }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className="mt-2.5 pt-2 border-t flex items-center justify-center gap-4 text-[10px]"
              style={{ borderColor: hairline, color: activeTheme.inkMuted }}
            >
              <span className="inline-flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: activeTheme.accent }}
                />
                Plan
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: activeTheme.ink }}
                />
                Task
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "#4A7850" }}
                />
                Focus
              </span>
            </div>
          </section>

          {/* Focus Timer + Ambient Sound Card */}
          <section
            style={cardStyle}
            className="border p-4 flex-1 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-[11px] font-semibold uppercase tracking-[0.11em]"
                style={{ color: activeTheme.inkMuted }}
              >
                Focus & Ambient
              </h2>
              <span
                className="font-mono-tabular text-[11px]"
                style={{ color: activeTheme.inkMuted }}
              >
                {todayPomodoros} today
              </span>
            </div>

            <div className="my-4 text-center">
              <div
                className="font-mono-tabular text-4xl sm:text-5xl font-semibold tracking-tight"
                style={{ color: activeTheme.ink }}
              >
                {timerMin}:{timerSec}
              </div>

              <div className="mt-3 flex items-center justify-center gap-1.5">
                {([25, 5, 15] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setFocusPresetMin(m);
                      setSecondsLeft(m * 60);
                    }}
                    style={
                      focusPresetMin === m
                        ? {
                            backgroundColor: activeTheme.accent,
                            color: activeTheme.accentInk,
                          }
                        : {
                            backgroundColor: subtleSurface,
                            color: activeTheme.inkMuted,
                          }
                    }
                    className="tactile-btn font-mono-tabular rounded-full px-3 py-1 text-xs font-medium cursor-pointer"
                  >
                    {m}m
                  </button>
                ))}
              </div>

              <div className="mt-3.5 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  style={{
                    backgroundColor: activeTheme.accent,
                    color: activeTheme.accentInk,
                  }}
                  className="tactile-btn inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-semibold cursor-pointer"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Start Focus</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(focusPresetMin * 60);
                  }}
                  aria-label="Reset timer"
                  style={{
                    backgroundColor: subtleSurface,
                    color: activeTheme.ink,
                  }}
                  className="tactile-btn inline-flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div
              className="pt-3 border-t flex items-center justify-between gap-2"
              style={{ borderColor: hairline }}
            >
              <span
                className="inline-flex items-center gap-1.5 text-xs font-medium"
                style={{ color: activeTheme.inkMuted }}
              >
                {ambient === "off" ? (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Ambient</span>
              </span>
              <div className="inline-flex gap-1">
                {(
                  [
                    { id: "off", label: "Off" },
                    { id: "rain", label: "Rain" },
                    { id: "brown", label: "Brown" },
                  ] as const
                ).map((snd) => (
                  <button
                    key={snd.id}
                    type="button"
                    onClick={() => setAmbient(snd.id)}
                    style={
                      ambient === snd.id
                        ? {
                            backgroundColor: activeTheme.accent,
                            color: activeTheme.accentInk,
                          }
                        : {
                            backgroundColor: subtleSurface,
                            color: activeTheme.inkMuted,
                          }
                    }
                    className="tactile-btn rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer"
                  >
                    {snd.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Undo Toast for deleted To-Do */}
      {undoTodo && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 animate-pop-in flex items-center gap-3 rounded-full bg-[#1E1D1A] px-4 py-2.5 text-xs text-[#FFFDF9] shadow-lg"
        >
          <span>Deleted &quot;{undoTodo.title.slice(0, 28)}&quot;</span>
          <button
            type="button"
            onClick={restoreDeletedTodo}
            className="font-semibold text-[#F6C28B] underline underline-offset-2 cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

      {/* New Event Modal */}
      {scheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveSchedule}
            className="animate-pop-in w-full max-w-md rounded-3xl border border-[#1E1D1A]/15 bg-[#FFFDF9] p-5 text-[#1E1D1A] shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#1E1D1A]/10">
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="text-sm font-medium text-[#6F6960] cursor-pointer"
              >
                Cancel
              </button>
              <span className="text-sm font-semibold">New Event</span>
              <button
                type="submit"
                className="text-sm font-semibold text-[#B45E38] cursor-pointer"
              >
                Add
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event title (e.g. Lab Seminar)"
                autoFocus
                required
                className="h-11 w-full rounded-xl border border-[#1E1D1A]/15 bg-[#F6F2E9]/70 px-3.5 text-sm outline-none select-text"
              />

              <div className="flex items-center justify-between rounded-xl border border-[#1E1D1A]/10 px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#49453E]">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  Date
                </span>
                <input
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="font-mono-tabular text-xs font-medium bg-transparent outline-none"
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-[#1E1D1A]/10 px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#49453E]">
                  All-day event
                </span>
                <input
                  type="checkbox"
                  checked={eventAllDay}
                  onChange={(e) => setEventAllDay(e.target.checked)}
                  className="h-4 w-4 accent-[#B45E38]"
                />
              </label>

              {!eventAllDay && (
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="rounded-xl border border-[#1E1D1A]/10 px-3 py-2">
                    <span className="block text-[10px] uppercase tracking-wider text-[#6F6960]">
                      Starts
                    </span>
                    <input
                      type="time"
                      value={eventStart}
                      onChange={(e) => setEventStart(e.target.value)}
                      className="font-mono-tabular mt-1 w-full text-sm font-medium bg-transparent outline-none"
                    />
                  </label>
                  <label className="rounded-xl border border-[#1E1D1A]/10 px-3 py-2">
                    <span className="block text-[10px] uppercase tracking-wider text-[#6F6960]">
                      Ends
                    </span>
                    <input
                      type="time"
                      value={eventEnd}
                      onChange={(e) => setEventEnd(e.target.value)}
                      className="font-mono-tabular mt-1 w-full text-sm font-medium bg-transparent outline-none"
                    />
                  </label>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Install Guide Modal (fallback when browser doesn't expose beforeinstallprompt) */}
      {installTipOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="animate-pop-in w-full max-w-sm rounded-3xl border border-[#1E1D1A]/15 bg-[#FFFDF9] p-5 text-[#1E1D1A] shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Install on Tablet</h3>
              <button
                type="button"
                onClick={() => setInstallTipOpen(false)}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-3 space-y-2.5 pl-4 text-xs leading-relaxed text-[#49453E]">
              <li>
                <strong className="text-[#1E1D1A]">Android Chrome:</strong> Tap
                the top-right menu (3 dots) -&gt;{" "}
                <strong className="text-[#1E1D1A]">Add to Home screen</strong>{" "}
                -&gt; <strong className="text-[#1E1D1A]">Install</strong>.
              </li>
              <li>
                <strong className="text-[#1E1D1A]">iPad Safari:</strong> Tap the
                Share button -&gt;{" "}
                <strong className="text-[#1E1D1A]">Add to Home Screen</strong>.
              </li>
              <li>
                Open the new <strong className="text-[#1E1D1A]">Deskfolio</strong>{" "}
                icon for fullscreen mode and toggle{" "}
                <strong className="text-[#1E1D1A]">Keep Awake</strong> when on a
                desk stand.
              </li>
            </ol>
          </div>
        </div>
      )}

      {/* Theme & Settings Drawer */}
      {studioOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-xs">
          <div className="animate-pop-in h-full w-full max-w-sm overflow-y-auto bg-[#FFFDF9] p-5 text-[#1E1D1A] shadow-2xl flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-[#1E1D1A]/10 pb-3">
              <div>
                <h3 className="text-base font-semibold">Tablet Studio</h3>
                <p className="m-0 text-xs text-[#6F6960]">
                  Saved locally in your tablet browser
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStudioOpen(false)}
                aria-label="Close studio"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* 6 Editorial Themes */}
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6F6960] mb-2">
                Editorial Themes
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_THEMES.map((t) => {
                  const active = t.id === state.themeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          themeId: t.id as DemoThemeId,
                        }))
                      }
                      className={`tactile-btn rounded-xl border p-2.5 text-left cursor-pointer ${
                        active
                          ? "border-[#B45E38] bg-[#B45E38]/8"
                          : "border-[#1E1D1A]/12 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: t.swatchBg }}
                        />
                        <span className="text-xs font-semibold truncate">
                          {t.name}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#6F6960] truncate">
                        {t.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weather City */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = cityInput.trim() || "Jakarta";
                setState((prev) => ({ ...prev, weatherCity: cleaned }));
              }}
              className="space-y-2"
            >
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6F6960]">
                Weather City (Open-Meteo)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="e.g. Jakarta, Bandung, Tokyo"
                  className="h-10 flex-1 rounded-xl border border-[#1E1D1A]/15 bg-[#F6F2E9]/70 px-3 text-sm outline-none select-text"
                />
                <button
                  type="submit"
                  className="tactile-btn rounded-xl bg-[#1E1D1A] px-3.5 text-xs font-semibold text-[#FFFDF9] cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>

            {/* Clock Seconds Toggle */}
            <label className="flex items-center justify-between rounded-xl border border-[#1E1D1A]/12 px-3.5 py-3 cursor-pointer">
              <span className="inline-flex items-center gap-2 text-xs font-medium">
                <Eye className="h-4 w-4 text-[#6F6960]" aria-hidden="true" />
                Show seconds on clock
              </span>
              <input
                type="checkbox"
                checked={state.showSeconds}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    showSeconds: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#B45E38]"
              />
            </label>

            <div className="mt-auto pt-4 border-t border-[#1E1D1A]/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setStudioOpen(false);
                  onNavigate("/");
                }}
                className="tactile-btn inline-flex items-center gap-1.5 text-xs font-semibold text-[#49453E] hover:text-[#1E1D1A] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Deskfolio.app</span>
              </button>
              <span className="font-mono-tabular text-[11px] text-[#6F6960]">
                PWA v0.1.0
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TabletAppView;
