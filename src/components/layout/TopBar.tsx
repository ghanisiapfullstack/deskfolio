import {
  Eye,
  EyeOff,
  LayoutGrid,
  Palette,
  Plus,
  Settings,
} from "lucide-react";
import { useRef, useState } from "react";
import { getLocalDateYmd, launchShortcut } from "../../services/ipc";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import { useLayoutStore } from "../../stores/useLayoutStore";
import { THEME_LIST, useThemeStore } from "../../stores/useThemeStore";
import { AppShortcutIcon } from "./AppShortcutIcon";

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getNextScheduleLabel(
  schedules: { title: string; eventDate: string; startTime: string }[]
): { title: string; startTime: string } | null {
  const todayYmd = getLocalDateYmd();
  const todayEvents = schedules.filter((s) => s.eventDate === todayYmd);
  if (todayEvents.length === 0) return null;
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const upcomingTimed = todayEvents
    .map((s) => {
      const match = /^(\d{1,2}):(\d{2})$/.exec(s.startTime.trim());
      if (!match) return null;
      return {
        event: s,
        minutes: Number(match[1]) * 60 + Number(match[2]),
      };
    })
    .filter(
      (
        entry
      ): entry is {
        event: { title: string; eventDate: string; startTime: string };
        minutes: number;
      } => entry !== null && entry.minutes >= nowMinutes
    )
    .sort((a, b) => a.minutes - b.minutes);
  return upcomingTimed[0]?.event ?? todayEvents[0];
}

export function TopBar() {
  const {
    displayName,
    setDisplayName,
    theme,
    cycleTheme,
    isThemeStudioOpen,
    toggleThemeStudio,
    isWallpaperMode,
    toggleWallpaperMode,
    shortcuts,
    setShortcutsModalOpen,
  } = useThemeStore();

  const { isEditLayoutMode, toggleEditLayoutMode } = useLayoutStore();
  const { todos, schedules, weather, showToast } = useDashboardDataStore();

  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState(displayName);
  const cancelEditRef = useRef(false);

  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const trimmedName = displayName.trim();
  const greetingLabel = `${greeting}${trimmedName ? `, ${trimmedName}` : ""}`;
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(now);

  const nextEvent = getNextScheduleLabel(schedules);
  const completedCount = todos.filter((t) => t.isDone).length;
  const activeThemeMeta = THEME_LIST.find((t) => t.id === theme) ?? THEME_LIST[0];

  const startEditingName = () => {
    cancelEditRef.current = false;
    setDraftName(displayName);
    setIsEditingName(true);
  };

  const commitName = () => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      return;
    }
    setDisplayName(draftName.trim());
    setIsEditingName(false);
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      commitName();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEditRef.current = true;
      setDraftName(displayName);
      setIsEditingName(false);
    }
  };

  const handleShortcutClick = async (shortcutIndex: number) => {
    const shortcut = shortcuts[shortcutIndex];
    if (!shortcut) return;
    const msg = await launchShortcut(shortcut);
    showToast(msg);
  };

  if (isWallpaperMode) {
    return (
      <header className="relative z-20 flex h-11 items-center justify-between px-4">
        <div className="flex items-center gap-2.5 text-xs tracking-wide text-[var(--ink-muted)]">
          <span className="font-medium text-[var(--ink)]">{greetingLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{dateLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {weather.tempC}°C {weather.condition}
          </span>
        </div>

        <button
          type="button"
          onClick={toggleWallpaperMode}
          className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] opacity-75 transition-[transform,opacity] duration-150 hover:opacity-100 active:scale-[0.97] cursor-pointer"
          title="Exit Wallpaper Mode"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Exit Wallpaper Mode</span>
        </button>
      </header>
    );
  }

  return (
    <header className="relative z-20 flex h-12 items-center justify-between gap-4 px-4 pt-2">
      {/* Left Zone: Greeting, Date, compact Weather pill, and App Shortcuts Dock (top-center stays clear for OS notch) */}
      <div className="flex min-w-0 items-center gap-2.5 text-xs">
        {isEditingName ? (
          <div className="flex items-center gap-1.5">
            <span className="font-display text-lg leading-none tracking-tight text-[var(--ink)]">
              {greeting},
            </span>
            <input
              type="text"
              autoFocus
              maxLength={28}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={handleNameKeyDown}
              placeholder="Your name"
              aria-label="Customize greeting name"
              className="w-28 rounded-lg border border-[var(--accent)] bg-[var(--surface-subtle)] px-2 py-0.5 text-sm font-medium text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={startEditingName}
            title="Click to customize your name"
            className="font-display truncate rounded-md px-1 -mx-1 py-0.5 text-left text-lg leading-none tracking-tight text-[var(--ink)] transition-[transform,background-color] duration-150 hover:bg-[var(--surface-subtle)] active:scale-[0.97] cursor-pointer"
          >
            {greetingLabel}
          </button>
        )}
        <span className="shrink-0 text-[var(--border-strong)]" aria-hidden="true">
          /
        </span>
        <span className="shrink-0 font-medium text-[var(--ink-secondary)]">
          {dateLabel}
        </span>
        <span
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)] xl:inline-flex"
          title={`${weather.location} · Air Quality Index: ${
            weather.aqi > 0 ? `${weather.aqi} (${weather.aqiLabel})` : "Unavailable"
          }`}
        >
          <span className="tabular-nums text-[var(--ink-secondary)]">
            {weather.tempC}°C
          </span>
          <span aria-hidden="true">·</span>
          <span>{weather.condition}</span>
          {weather.aqi > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">AQI {weather.aqi}</span>
            </>
          )}
        </span>

        <div
          className="glass-pill ml-1 hidden shrink-0 items-center gap-0.5 rounded-full px-1.5 py-1 lg:flex"
          aria-label="App Shortcuts Dock"
        >
          {shortcuts.slice(0, 6).map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => void handleShortcutClick(idx)}
              title={`${sc.label} · Alt+${idx + 1}`}
              aria-label={`${sc.label} shortcut Alt+${idx + 1}`}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-[transform,background-color,color] duration-150 hover:scale-105 hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] active:scale-[0.97] cursor-pointer"
            >
              <AppShortcutIcon icon={sc.icon} className="h-4 w-4" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            title="Edit App Shortcuts (max 6)"
            aria-label="Manage App Shortcuts"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] text-[var(--ink-muted)] transition-[transform,border-color,color] duration-150 hover:border-[var(--accent)] hover:text-[var(--accent)] active:scale-[0.97] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Right Zone: Next Event Pill, Todo Progress, Compact Edit Layout, Theme Cycle, Wallpaper Mode, Theme Studio */}
      <div className="flex shrink-0 items-center gap-1.5">
        {nextEvent && (
          <div
            className="glass-pill hidden max-w-[200px] items-center gap-1.5 rounded-full px-2.5 py-1 text-xs 2xl:flex"
            title={`Next: ${nextEvent.title} · ${nextEvent.startTime}`}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
            <span className="truncate font-medium text-[var(--ink)]">
              {nextEvent.title}
            </span>
            <span className="font-mono-tabular shrink-0 text-[11px] text-[var(--ink-muted)]">
              {nextEvent.startTime}
            </span>
          </div>
        )}

        <div
          className="hidden items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--ink-muted)] md:flex"
          title="Today's completed tasks"
        >
          <span className="font-mono-tabular font-medium text-[var(--ink)]">
            {completedCount}/{todos.length}
          </span>
          <span>tasks</span>
        </div>

        <button
          type="button"
          onClick={toggleEditLayoutMode}
          aria-pressed={isEditLayoutMode}
          aria-label={isEditLayoutMode ? "Done editing layout" : "Edit layout"}
          className={`flex h-7 w-7 items-center justify-center rounded-full border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] cursor-pointer ${
            isEditLayoutMode
              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
              : "glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          }`}
          title={
            isEditLayoutMode
              ? "Done editing layout (click to lock grid)"
              : "Edit layout (drag and drop widgets)"
          }
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => cycleTheme(1)}
          className="glass-pill flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs text-[var(--ink-secondary)] transition-[transform,color,background-color,border-color] duration-150 hover:text-[var(--ink)] active:scale-[0.97] cursor-pointer"
          title={`Switch theme (${activeThemeMeta.name} · Press [ or ])`}
          aria-label="Cycle theme"
        >
          <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span
            className="h-2 w-2 shrink-0 rounded-full border border-black/15"
            style={{ backgroundColor: activeThemeMeta.swatchAccent }}
            aria-hidden="true"
          />
          <span className="hidden xl:inline">{activeThemeMeta.name}</span>
        </button>

        <button
          type="button"
          onClick={toggleWallpaperMode}
          className="glass-pill flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-[transform,color,background-color] duration-150 hover:text-[var(--ink)] active:scale-[0.97] cursor-pointer"
          title="Wallpaper Mode (hide input chrome)"
          aria-label="Enter Wallpaper Mode"
        >
          <EyeOff className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={toggleThemeStudio}
          aria-expanded={isThemeStudioOpen}
          className={`flex h-7 w-7 items-center justify-center rounded-full border transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.97] cursor-pointer ${
            isThemeStudioOpen
              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "glass-pill text-[var(--ink-secondary)] hover:text-[var(--ink)]"
          }`}
          title="Open Theme Studio"
          aria-label="Toggle Theme Studio"
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
