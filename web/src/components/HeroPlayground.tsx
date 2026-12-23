import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  Code2,
  Compass,
  Download,
  FileText,
  Mail,
  Pause,
  Play,
  Plus,
  Terminal,
  X,
} from "lucide-react";
import {
  DEMO_THEMES,
  WIN_EXE_DOWNLOAD_URL,
  type DemoThemeSpec,
} from "../data/themes";

export type WebRoute = "/" | "/portal" | "/privacy" | "/terms";

export interface HeroPlaygroundProps {
  onNavigate: (route: WebRoute) => void;
}

interface DemoTodo {
  id: string;
  label: string;
  done: boolean;
}

interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  tag: string;
  removable?: boolean;
}

interface InboxItem {
  id: string;
  sender: string;
  subject: string;
  time: string;
  unread: boolean;
}

const INITIAL_TODOS: DemoTodo[] = [
  { id: "t1", label: "Finalize chapter 3 architecture diagram", done: true },
  { id: "t2", label: "Audit Tauri v2 capability permissions", done: false },
  { id: "t3", label: "Check Swiss E-Ink contrast ratios", done: false },
  { id: "t4", label: "Prep slides for Thursday seminar", done: false },
];

const LYRIC_LINES = [
  { time: "01:12", text: "Gold on the collar, slow rhythm in the room" },
  { time: "01:24", text: "Quiet morning light while the city starts to hum" },
  { time: "01:39", text: "Every beat lands easy like a window open wide" },
];

const THURSDAY_EVENTS: ScheduleItem[] = [
  {
    id: "e-reeng",
    time: "09:30 - 11:00",
    title: "Code Reengineering",
    tag: "Studio B",
  },
  {
    id: "e-cloud",
    time: "13:30 - 15:00",
    title: "Cloud Infrastructure",
    tag: "Lab 402",
  },
];

const INBOX_ITEMS: InboxItem[] = [
  {
    id: "m1",
    sender: "Dr. Hendra",
    subject: "Seminar reading notes for Thursday",
    time: "09:42",
    unread: true,
  },
  {
    id: "m2",
    sender: "GitHub Actions",
    subject: "deskfolio v0.1.0 Windows NSIS ready",
    time: "08:15",
    unread: true,
  },
  {
    id: "m3",
    sender: "Nadia",
    subject: "Updated bento spacing tokens",
    time: "Yesterday",
    unread: false,
  },
];

const APP_DOCK = [
  { label: "Editor", icon: Code2, bg: "#2B5B84", fg: "#FFFFFF" },
  { label: "Browser", icon: Compass, bg: "#B45E38", fg: "#FFFDF9" },
  { label: "Notes", icon: FileText, bg: "#4A7850", fg: "#F7FBF4" },
  { label: "Terminal", icon: Terminal, bg: "#26282E", fg: "#F1F0EC" },
];

const DEC_2026_DAYS: Array<number | null> = [
  null,
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21,
  22,
  23,
  24,
  25,
  26,
  27,
  28,
  29,
  30,
  31,
  null,
  null,
  null,
];

const PLAN_DOT_DAYS = new Set([23, 24, 26, 29]);
const TASK_DOT_DAYS = new Set([23, 25, 28]);

function formatLiveClock(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function HeroPlayground({ onNavigate }: HeroPlaygroundProps) {
  const [themeIndex, setThemeIndex] = useState(0);
  const [clockText, setClockText] = useState<string>(() =>
    formatLiveClock(new Date())
  );
  const [isPlaying, setIsPlaying] = useState(true);
  const [lyricIndex, setLyricIndex] = useState(1);
  const [selectedDay, setSelectedDay] = useState<23 | 24>(23);
  const [wedEvents, setWedEvents] = useState<ScheduleItem[]>([]);
  const [todos, setTodos] = useState<DemoTodo[]>(INITIAL_TODOS);
  const [inboxFilter, setInboxFilter] = useState<"unread" | "all">("unread");

  const activeTheme: DemoThemeSpec = DEMO_THEMES[themeIndex];

  const cycleTheme = (delta: number) => {
    setThemeIndex(
      (prev) => (prev + delta + DEMO_THEMES.length) % DEMO_THEMES.length
    );
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "[") {
        event.preventDefault();
        setThemeIndex(
          (prev) => (prev - 1 + DEMO_THEMES.length) % DEMO_THEMES.length
        );
      } else if (event.key === "]") {
        event.preventDefault();
        setThemeIndex((prev) => (prev + 1) % DEMO_THEMES.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(formatLiveClock(new Date()));
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setLyricIndex((prev) => (prev + 1) % LYRIC_LINES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const completedCount = useMemo(
    () => todos.filter((item) => item.done).length,
    [todos]
  );

  const visibleInbox = useMemo(
    () =>
      inboxFilter === "unread"
        ? INBOX_ITEMS.filter((item) => item.unread)
        : INBOX_ITEMS,
    [inboxFilter]
  );

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const addDeepWork = () => {
    setWedEvents((prev) => {
      const slotIndex = prev.length;
      const startHour = 10 + slotIndex;
      const endHour = startHour + 1;
      return [
        ...prev,
        {
          id: `dw-${Date.now()}-${slotIndex}`,
          time: `${String(startHour).padStart(2, "0")}:30 - ${String(
            endHour
          ).padStart(2, "0")}:30`,
          title: "Deep Work",
          tag: "Focus 1h",
          removable: true,
        },
      ];
    });
  };

  const removeWedEvent = (id: string) => {
    setWedEvents((prev) => prev.filter((item) => item.id !== id));
  };

  const dayEvents = selectedDay === 23 ? wedEvents : THURSDAY_EVENTS;

  const cardStyle: CSSProperties = {
    backgroundColor: activeTheme.cardBg,
    borderColor: activeTheme.cardBorder,
    borderRadius: activeTheme.radius,
    backdropFilter:
      activeTheme.blur === "0px" ? undefined : `blur(${activeTheme.blur})`,
    WebkitBackdropFilter:
      activeTheme.blur === "0px" ? undefined : `blur(${activeTheme.blur})`,
  };

  const subtleSurface = activeTheme.isDark
    ? "rgba(255, 255, 255, 0.06)"
    : activeTheme.useWallpaper
      ? "rgba(255, 255, 255, 0.48)"
      : "rgba(30, 29, 26, 0.045)";

  const hairlineBorder = activeTheme.isDark
    ? "rgba(255, 255, 255, 0.1)"
    : "rgba(30, 29, 26, 0.1)";

  const bloomWallpaperStyle: CSSProperties = {
    backgroundColor: "#d5e6f8",
    backgroundImage: [
      "radial-gradient(56% 62% at 24% 26%, rgba(255, 255, 255, 0.92) 0%, rgba(220, 237, 255, 0.55) 45%, rgba(180, 212, 248, 0) 75%)",
      "radial-gradient(62% 70% at 72% 38%, rgba(92, 160, 232, 0.68) 0%, rgba(124, 182, 242, 0.36) 46%, rgba(160, 204, 248, 0) 78%)",
      "radial-gradient(68% 64% at 48% 82%, rgba(56, 128, 212, 0.58) 0%, rgba(114, 176, 238, 0.28) 52%, rgba(204, 226, 248, 0) 80%)",
      "linear-gradient(145deg, #eef6ff 0%, #cce1f8 52%, #9dc4ee 100%)",
    ].join(", "),
  };

  const progressRatio = (lyricIndex + 1) / LYRIC_LINES.length;

  return (
    <section className="relative pt-10 pb-16 sm:pt-14 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Centered Editorial Headline */}
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="font-display text-5xl sm:text-6xl md:text-[68px] leading-[1.02] tracking-[-0.025em] text-[var(--ink)]">
            Your desktop, finally{" "}
            <span className="relative inline-block">
              calm.
              <svg
                aria-hidden="true"
                viewBox="0 0 168 18"
                fill="none"
                className="pointer-events-none absolute -bottom-1.5 left-0 w-full h-3.5 text-[var(--accent)]"
                preserveAspectRatio="none"
              >
                <path
                  d="M3 12.5C38 5.2 114 3.4 164 9.5"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
                <path
                  d="M18 15.2C64 11.4 121 10.6 154 13.4"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  opacity="0.55"
                />
              </svg>
            </span>
          </h1>

          <p className="mt-6 max-w-xl mx-auto text-[15px] sm:text-base leading-relaxed text-[var(--ink-secondary)]">
            A playful <span className="tabular-nums">4</span>-column editorial
            wallpaper for Windows, Linux, and macOS. Local SQLite, live music
            lyrics, and <span className="tabular-nums">1</span>-click Google
            sync in <span className="tabular-nums font-medium text-[var(--ink)]">45 MB</span> RAM.
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href={WIN_EXE_DOWNLOAD_URL}
              download="Deskfolio-0.1.0-x64-setup.exe"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("deskfolio:download-started", {
                    detail: { file: "Deskfolio-0.1.0-x64-setup.exe" },
                  })
                );
                document
                  .getElementById("download")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="tactile-btn inline-flex h-11 items-center gap-2.5 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] shadow-sm hover:opacity-95"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download for Windows</span>
              <span className="font-mono-tabular rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-medium">
                4.64 MB
              </span>
            </a>

            <button
              type="button"
              onClick={() => onNavigate("/portal")}
              className="tactile-btn inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--paper-surface)] px-5 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--paper-subtle)] cursor-pointer"
            >
              <span>Open Sync Portal</span>
              <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Playful Tactile Atelier Toy Strip */}
        <div className="mt-10 sm:mt-12 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="sticker-tilt-left inline-flex items-center gap-1.5 rounded-xl border border-[var(--butter-border)] bg-[var(--butter)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] select-none">
              <span>Psst: click any swatch or press [ ] keys!</span>
            </div>

            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Cycle theme with brackets">
              <button
                type="button"
                onClick={() => cycleTheme(-1)}
                aria-label="Previous theme"
                className="keycap inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--paper-surface)] px-2.5 font-mono-tabular text-xs font-semibold text-[var(--ink)] cursor-pointer"
              >
                [
              </button>
              <button
                type="button"
                onClick={() => cycleTheme(1)}
                aria-label="Next theme"
                className="keycap inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--paper-surface)] px-2.5 font-mono-tabular text-xs font-semibold text-[var(--ink)] cursor-pointer"
              >
                ]
              </button>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="radiogroup"
            aria-label="Deskfolio theme presets"
          >
            {DEMO_THEMES.map((theme, idx) => {
              const isSelected = idx === themeIndex;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setThemeIndex(idx)}
                  className={`tactile-btn inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium cursor-pointer ${
                    isSelected
                      ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper-surface)]"
                      : "border-[var(--border)] bg-[var(--paper-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span
                    className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border border-black/15"
                    style={{ backgroundColor: theme.swatchBg }}
                    aria-hidden="true"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: theme.swatchAccent }}
                    />
                  </span>
                  <span>{theme.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Interactive 4-Column Deskfolio Desktop Canvas */}
        <div className="paper-card mt-4 rounded-[28px] p-2 sm:p-3">
          <div
            className="relative overflow-hidden rounded-[20px] border p-3.5 sm:p-5 transition-colors duration-200"
            style={{
              ...(activeTheme.useWallpaper
                ? bloomWallpaperStyle
                : { background: activeTheme.canvasBg }),
              borderColor: activeTheme.cardBorder,
              color: activeTheme.ink,
            }}
          >
            {/* Notch-safe TopBar */}
            <header
              className="flex flex-wrap items-center justify-between gap-3 border px-3.5 py-2.5 transition-colors duration-200"
              style={cardStyle}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <div className="text-xs sm:text-[13px] font-semibold tracking-tight leading-tight">
                    Good morning, Ghani
                  </div>
                  <div
                    className="mt-0.5 text-[11px] tabular-nums"
                    style={{ color: activeTheme.inkMuted }}
                  >
                    Wed, Dec 23 · 27°C Jakarta
                  </div>
                </div>

                <span
                  className="hidden sm:block h-5 w-px"
                  style={{ backgroundColor: hairlineBorder }}
                  aria-hidden="true"
                />

                {/* Mini App Shortcuts Dock */}
                <div
                  className="flex items-center gap-1.5"
                  aria-label="App shortcuts dock"
                >
                  {APP_DOCK.map((app) => {
                    const Icon = app.icon;
                    return (
                      <span
                        key={app.label}
                        title={app.label}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg shadow-xs"
                        style={{ backgroundColor: app.bg, color: app.fg }}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: subtleSurface,
                    borderColor: hairlineBorder,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: activeTheme.accent }}
                    aria-hidden="true"
                  />
                  {completedCount}/{todos.length} tasks
                </span>

                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    backgroundColor: subtleSurface,
                    borderColor: hairlineBorder,
                    color: activeTheme.inkMuted,
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: activeTheme.swatchAccent }}
                    aria-hidden="true"
                  />
                  <span>{activeTheme.name}</span>
                </span>
              </div>
            </header>

            {/* 4-Column Bento Grid */}
            <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
              {/* Column 1: Editorial Clock + Interactive Now Playing */}
              <div className="flex flex-col gap-3 lg:col-span-3">
                {/* Editorial Clock */}
                <div
                  className="border p-4 transition-colors duration-200"
                  style={cardStyle}
                >
                  <div className="flex items-baseline justify-between">
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      Local Time
                    </span>
                    <span
                      className="font-mono-tabular text-[11px]"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      Day 357/365
                    </span>
                  </div>

                  <div className="font-display tabular-nums mt-2 text-5xl sm:text-[54px] leading-none tracking-tight">
                    {clockText}
                  </div>

                  <div className="mt-3.5">
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: subtleSurface }}
                    >
                      <div
                        className="h-full w-full origin-left rounded-full"
                        style={{
                          backgroundColor: activeTheme.accent,
                          transform: "scaleX(0.978)",
                        }}
                      />
                    </div>
                    <div
                      className="mt-1.5 flex items-center justify-between text-[10px] font-mono-tabular"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      <span>Year progress</span>
                      <span>97.8%</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Now Playing */}
                <div
                  className="flex-1 border p-4 transition-colors duration-200"
                  style={cardStyle}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-black/10"
                        style={{
                          background:
                            "linear-gradient(135deg, #d89b72 0%, #b45e38 100%)",
                          color: "#FFFDF9",
                        }}
                        aria-hidden="true"
                      >
                        <span className="h-3.5 w-3.5 rounded-full border-2 border-white/80" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold tracking-tight">
                          CHANEL
                        </div>
                        <div
                          className="truncate text-[11px]"
                          style={{ color: activeTheme.inkMuted }}
                        >
                          Tyla · Now Playing
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsPlaying((prev) => !prev)}
                      aria-label={isPlaying ? "Pause lyrics" : "Play lyrics"}
                      className="tactile-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full cursor-pointer"
                      style={{
                        backgroundColor: activeTheme.accent,
                        color: activeTheme.accentInk,
                      }}
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 translate-x-[0.5px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Interactive 3-Line Lyrics */}
                  <div className="mt-3 space-y-1.5">
                    {LYRIC_LINES.map((line, idx) => {
                      const active = idx === lyricIndex;
                      return (
                        <button
                          key={line.time}
                          type="button"
                          onClick={() => setLyricIndex(idx)}
                          className="tactile-btn block w-full rounded-lg px-2 py-1 text-left text-[11px] leading-snug cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? subtleSurface
                              : "transparent",
                            color: active
                              ? activeTheme.ink
                              : activeTheme.inkMuted,
                            opacity: active ? 1 : 0.62,
                            fontWeight: active ? 600 : 400,
                          }}
                        >
                          {line.text}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <div
                      className="h-1 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: subtleSurface }}
                    >
                      <div
                        className="h-full w-full origin-left rounded-full transition-transform duration-300"
                        style={{
                          backgroundColor: activeTheme.accent,
                          transform: `scaleX(${progressRatio})`,
                        }}
                      />
                    </div>
                    <div
                      className="mt-1 flex items-center justify-between font-mono-tabular text-[10px]"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      <span>{LYRIC_LINES[lyricIndex].time}</span>
                      <span>{isPlaying ? "Live SMTC" : "Paused"}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Column 2: Today's Schedule */}
              <div
                className="flex flex-col border p-4 lg:col-span-3 transition-colors duration-200"
                style={cardStyle}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold tracking-tight">
                      Today&apos;s Schedule
                    </div>
                    <div
                      className="text-[11px] tabular-nums"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      {selectedDay === 23 ? "Wed, Dec 23" : "Thu, Dec 24"}
                    </div>
                  </div>

                  <div
                    className="inline-flex items-center rounded-full border p-0.5"
                    style={{
                      backgroundColor: subtleSurface,
                      borderColor: hairlineBorder,
                    }}
                    role="group"
                    aria-label="Select schedule day"
                  >
                    {([23, 24] as const).map((day) => {
                      const active = selectedDay === day;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className="tactile-btn font-mono-tabular rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? activeTheme.accent
                              : "transparent",
                            color: active
                              ? activeTheme.accentInk
                              : activeTheme.inkMuted,
                          }}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-3.5 flex-1 space-y-2">
                  {dayEvents.length === 0 ? (
                    <div
                      className="flex h-full min-h-[150px] flex-col items-center justify-center rounded-xl border border-dashed px-3 py-5 text-center"
                      style={{ borderColor: hairlineBorder }}
                    >
                      <CalendarDays
                        className="h-5 w-5 opacity-60"
                        style={{ color: activeTheme.inkMuted }}
                        aria-hidden="true"
                      />
                      <div className="mt-2 text-xs font-medium">
                        Clear day today
                      </div>
                      <p
                        className="mt-0.5 text-[11px]"
                        style={{ color: activeTheme.inkMuted }}
                      >
                        Drop a quick focus block right onto your desk.
                      </p>
                      <button
                        type="button"
                        onClick={addDeepWork}
                        className="tactile-btn mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: activeTheme.accent,
                          color: activeTheme.accentInk,
                        }}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Deep Work 1h</span>
                      </button>
                    </div>
                  ) : (
                    <>
                      {dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="animate-pop-in flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5"
                          style={{
                            backgroundColor: subtleSurface,
                            borderColor: hairlineBorder,
                          }}
                        >
                          <div className="min-w-0">
                            <div
                              className="font-mono-tabular text-[10px]"
                              style={{ color: activeTheme.inkMuted }}
                            >
                              {ev.time}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-semibold">
                              {ev.title}
                            </div>
                            <div
                              className="mt-0.5 text-[10px]"
                              style={{ color: activeTheme.inkMuted }}
                            >
                              {ev.tag}
                            </div>
                          </div>
                          {ev.removable && (
                            <button
                              type="button"
                              onClick={() => removeWedEvent(ev.id)}
                              aria-label={`Remove ${ev.title}`}
                              className="tactile-btn inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 cursor-pointer"
                              style={{ color: activeTheme.inkMuted }}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}

                      {selectedDay === 23 && wedEvents.length < 3 && (
                        <button
                          type="button"
                          onClick={addDeepWork}
                          className="tactile-btn mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed py-2 text-[11px] font-medium cursor-pointer"
                          style={{
                            borderColor: hairlineBorder,
                            color: activeTheme.inkMuted,
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>+ Deep Work 1h</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Column 3: Interactive To-Do */}
              <div
                className="flex flex-col border p-4 lg:col-span-3 transition-colors duration-200"
                style={cardStyle}
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold tracking-tight">
                    To-Do
                  </div>
                  <span
                    className="font-mono-tabular text-[11px]"
                    style={{ color: activeTheme.inkMuted }}
                  >
                    {completedCount}/{todos.length}
                  </span>
                </div>

                <ul className="mt-3 flex-1 space-y-1.5" aria-label="Interactive tasks">
                  {todos.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.done}
                        onClick={() => toggleTodo(item.id)}
                        className="tactile-btn flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left cursor-pointer"
                        style={{
                          backgroundColor: item.done
                            ? "transparent"
                            : subtleSurface,
                          borderColor: item.done
                            ? "transparent"
                            : hairlineBorder,
                        }}
                      >
                        <span
                          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors duration-150"
                          style={{
                            backgroundColor: item.done
                              ? activeTheme.accent
                              : "transparent",
                            borderColor: item.done
                              ? activeTheme.accent
                              : activeTheme.inkMuted,
                            color: activeTheme.accentInk,
                          }}
                          aria-hidden="true"
                        >
                          {item.done && <Check className="h-3 w-3 stroke-[2.6]" />}
                        </span>
                        <span
                          className={`text-xs leading-snug ${
                            item.done ? "line-through opacity-55" : ""
                          }`}
                        >
                          {item.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>

                <div
                  className="mt-3 border-t pt-2.5 text-[11px] font-mono-tabular"
                  style={{
                    borderColor: hairlineBorder,
                    color: activeTheme.inkMuted,
                  }}
                >
                  {completedCount === todos.length
                    ? "All 4 tasks checked off."
                    : `${todos.length - completedCount} remaining · click any item`}
                </div>
              </div>

              {/* Column 4: Mini December 2026 Calendar + Inbox */}
              <div className="flex flex-col gap-3 lg:col-span-3">
                {/* Mini Calendar */}
                <div
                  className="border p-3.5 transition-colors duration-200"
                  style={cardStyle}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-tight">
                      December 2026
                    </span>
                    <div
                      className="flex items-center gap-2 text-[10px]"
                      style={{ color: activeTheme.inkMuted }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: activeTheme.accent }}
                        />
                        Plan
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--sage)]" />
                        Task
                      </span>
                    </div>
                  </div>

                  <div
                    className="mt-2.5 grid grid-cols-7 text-center text-[10px] font-medium"
                    style={{ color: activeTheme.inkMuted }}
                  >
                    {["M", "T", "W", "T", "F", "S", "S"].map((day, idx) => (
                      <span key={`${day}-${idx}`} className="py-0.5">
                        {day}
                      </span>
                    ))}
                  </div>

                  <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center font-mono-tabular text-[11px]">
                    {DEC_2026_DAYS.map((day, idx) => {
                      if (day === null) {
                        return <span key={`empty-${idx}`} className="h-6" />;
                      }
                      const isInteractive = day === 23 || day === 24;
                      const isSelected = day === selectedDay;
                      const hasPlan = PLAN_DOT_DAYS.has(day);
                      const hasTask = TASK_DOT_DAYS.has(day);

                      const content = (
                        <>
                          <span>{day}</span>
                          <span className="mt-0.5 flex items-center justify-center gap-0.5 h-1">
                            {hasPlan && (
                              <span
                                className="h-1 w-1 rounded-full"
                                style={{
                                  backgroundColor: isSelected
                                    ? activeTheme.accentInk
                                    : activeTheme.accent,
                                }}
                              />
                            )}
                            {hasTask && (
                              <span
                                className="h-1 w-1 rounded-full"
                                style={{
                                  backgroundColor: isSelected
                                    ? activeTheme.accentInk
                                    : "#4A7850",
                                }}
                              />
                            )}
                          </span>
                        </>
                      );

                      if (isInteractive) {
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => setSelectedDay(day)}
                            aria-label={`View December ${day}`}
                            className="tactile-btn mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-lg cursor-pointer"
                            style={{
                              backgroundColor: isSelected
                                ? activeTheme.accent
                                : subtleSurface,
                              color: isSelected
                                ? activeTheme.accentInk
                                : activeTheme.ink,
                              fontWeight: isSelected ? 700 : 500,
                            }}
                          >
                            {content}
                          </button>
                        );
                      }

                      return (
                        <div
                          key={day}
                          className="mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-lg opacity-80"
                        >
                          {content}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Inbox */}
                <div
                  className="flex-1 border p-3.5 transition-colors duration-200"
                  style={cardStyle}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight">
                      <Mail className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                      <span>Inbox</span>
                    </div>

                    <div
                      className="inline-flex items-center rounded-full border p-0.5"
                      style={{
                        backgroundColor: subtleSurface,
                        borderColor: hairlineBorder,
                      }}
                      role="group"
                      aria-label="Filter inbox messages"
                    >
                      {(["unread", "all"] as const).map((tab) => {
                        const active = inboxFilter === tab;
                        return (
                          <button
                            key={tab}
                            type="button"
                            onClick={() => setInboxFilter(tab)}
                            className="tactile-btn rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? activeTheme.accent
                                : "transparent",
                              color: active
                                ? activeTheme.accentInk
                                : activeTheme.inkMuted,
                            }}
                          >
                            {tab}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {visibleInbox.map((mail) => (
                      <div
                        key={mail.id}
                        className="rounded-lg border px-2.5 py-2"
                        style={{
                          backgroundColor: subtleSurface,
                          borderColor: hairlineBorder,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 truncate text-[11px] font-semibold">
                            {mail.unread && (
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: activeTheme.accent }}
                                aria-hidden="true"
                              />
                            )}
                            <span className="truncate">{mail.sender}</span>
                          </span>
                          <span
                            className="font-mono-tabular shrink-0 text-[10px]"
                            style={{ color: activeTheme.inkMuted }}
                          >
                            {mail.time}
                          </span>
                        </div>
                        <div
                          className="mt-0.5 truncate text-[11px]"
                          style={{ color: activeTheme.inkMuted }}
                        >
                          {mail.subject}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroPlayground;
