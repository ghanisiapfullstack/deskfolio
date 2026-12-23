import {
  Check,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Monitor,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GoogleLogo, OutlookLogo } from "../common/ProviderIcons";
import {
  clearWallpaperFiles,
  getAutostartEnabled,
  isTauriRuntime,
  pickAndSaveWallpaper,
  resetSettings,
  resolveWallpaperUrl,
  saveSettings,
  setAutostartEnabled,
  syncOsWallpaper,
} from "../../services/ipc";
import { buildCurrentSettingsSnapshot } from "../../services/settingsSnapshot";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import {
  ALL_WIDGET_IDS,
  useLayoutStore,
  WIDGET_LABELS,
} from "../../stores/useLayoutStore";
import { useMediaStore } from "../../stores/useMediaStore";
import { useRuntimeStore } from "../../stores/useRuntimeStore";
import { THEME_LIST, useThemeStore } from "../../stores/useThemeStore";
import type {
  AppShortcut,
  ClockStyle,
  DashboardSettings,
  FontPairingId,
  HubTabId,
  ShortcutIconId,
  ThemeId,
  WidgetId,
} from "../../types";

const VALID_THEME_IDS = new Set<ThemeId>(THEME_LIST.map((item) => item.id));
const VALID_FONT_IDS = new Set<FontPairingId>([
  "editorial-serif",
  "clean-sans",
  "monospace",
]);
const VALID_CLOCK_STYLES = new Set<ClockStyle>([
  "slot-roll",
  "breathing-colon",
]);
const VALID_WIDGET_IDS = new Set<WidgetId>(ALL_WIDGET_IDS);
const VALID_HUB_TABS = new Set<HubTabId>(["inbox", "focus", "system"]);
const VALID_SHORTCUT_ICONS = new Set<ShortcutIconId>([
  "explorer",
  "terminal",
  "vscode",
  "browser",
  "spotify",
  "notion",
  "mail",
  "calendar",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function parseImportedSettings(
  raw: unknown,
  current: DashboardSettings
): DashboardSettings | null {
  if (!isRecord(raw)) return null;

  const knownKeys = [
    "displayName",
    "weatherLocation",
    "theme",
    "glass",
    "wallpaper",
    "font",
    "clockStyle",
    "showSeconds",
    "showLyricsPanel",
    "hiddenWidgets",
    "hubTabs",
    "googleClientId",
    "outlookClientId",
    "wallpaperHookEnabled",
    "layout",
    "shortcuts",
  ];
  const hasRecognizedKey = knownKeys.some((key) => key in raw);
  if (!hasRecognizedKey) return null;

  const displayName =
    typeof raw.displayName === "string"
      ? raw.displayName.slice(0, 28)
      : current.displayName;

  const weatherLocation =
    typeof raw.weatherLocation === "string"
      ? raw.weatherLocation.trim().slice(0, 60)
      : current.weatherLocation;

  const rawTheme =
    raw.theme === "warm-espresso" ? "floating-glass" : raw.theme;
  const theme =
    typeof rawTheme === "string" && VALID_THEME_IDS.has(rawTheme as ThemeId)
      ? (rawTheme as ThemeId)
      : current.theme;

  const rawGlass = isRecord(raw.glass) ? raw.glass : null;
  const glass = {
    blur: Math.round(clampNumber(rawGlass?.blur, 0, 32, current.glass.blur)),
    opacity: Number(
      clampNumber(rawGlass?.opacity, 0.1, 0.98, current.glass.opacity).toFixed(2)
    ),
    radius: Math.round(clampNumber(rawGlass?.radius, 4, 28, current.glass.radius)),
  };

  const rawWallpaper = isRecord(raw.wallpaper) ? raw.wallpaper : null;
  const wallpaper = {
    filename:
      rawWallpaper &&
      (typeof rawWallpaper.filename === "string" || rawWallpaper.filename === null)
        ? rawWallpaper.filename
        : current.wallpaper.filename,
    dim: Number(
      clampNumber(rawWallpaper?.dim, 0, 0.65, current.wallpaper.dim).toFixed(2)
    ),
  };

  const font =
    typeof raw.font === "string" && VALID_FONT_IDS.has(raw.font as FontPairingId)
      ? (raw.font as FontPairingId)
      : current.font;

  const clockStyle =
    typeof raw.clockStyle === "string" &&
    VALID_CLOCK_STYLES.has(raw.clockStyle as ClockStyle)
      ? (raw.clockStyle as ClockStyle)
      : current.clockStyle;

  const showSeconds =
    typeof raw.showSeconds === "boolean" ? raw.showSeconds : current.showSeconds;

  const showLyricsPanel =
    typeof raw.showLyricsPanel === "boolean"
      ? raw.showLyricsPanel
      : current.showLyricsPanel;

  let hiddenWidgets: WidgetId[] = [...current.hiddenWidgets];
  if (Array.isArray(raw.hiddenWidgets)) {
    const seenHidden = new Set<WidgetId>();
    hiddenWidgets = raw.hiddenWidgets.filter((item): item is WidgetId => {
      if (typeof item !== "string" || !VALID_WIDGET_IDS.has(item as WidgetId)) {
        return false;
      }
      const id = item as WidgetId;
      if (seenHidden.has(id)) return false;
      seenHidden.add(id);
      return true;
    });
  }

  let columns: [WidgetId[], WidgetId[], WidgetId[], WidgetId[]] = [
    [...current.layout.columns[0]],
    [...current.layout.columns[1]],
    [...current.layout.columns[2]],
    [...current.layout.columns[3]],
  ];
  const rawLayout = isRecord(raw.layout) ? raw.layout : null;
  if (rawLayout && Array.isArray(rawLayout.columns) && rawLayout.columns.length === 4) {
    const allArrays = rawLayout.columns.every((col) => Array.isArray(col));
    if (allArrays) {
      const seenWidgets = new Set<WidgetId>();
      const parsedCols: [WidgetId[], WidgetId[], WidgetId[], WidgetId[]] = [
        [],
        [],
        [],
        [],
      ];
      rawLayout.columns.forEach((col, colIndex) => {
        (col as unknown[]).forEach((entry) => {
          if (
            typeof entry === "string" &&
            VALID_WIDGET_IDS.has(entry as WidgetId) &&
            !seenWidgets.has(entry as WidgetId)
          ) {
            const widgetId = entry as WidgetId;
            seenWidgets.add(widgetId);
            parsedCols[colIndex].push(widgetId);
          }
        });
      });
      ALL_WIDGET_IDS.forEach((widgetId) => {
        if (!seenWidgets.has(widgetId)) {
          parsedCols[3].push(widgetId);
        }
      });
      columns = parsedCols;
    }
  }

  let shortcuts: AppShortcut[] = structuredClone(current.shortcuts);
  if (Array.isArray(raw.shortcuts)) {
    const parsedShortcuts: AppShortcut[] = [];
    raw.shortcuts.slice(0, 6).forEach((entry, idx) => {
      if (!isRecord(entry)) return;
      const label = typeof entry.label === "string" ? entry.label.trim() : "";
      const target = typeof entry.target === "string" ? entry.target.trim() : "";
      const icon =
        typeof entry.icon === "string" &&
        VALID_SHORTCUT_ICONS.has(entry.icon as ShortcutIconId)
          ? (entry.icon as ShortcutIconId)
          : "browser";
      const id =
        typeof entry.id === "string" && entry.id.trim()
          ? entry.id.trim()
          : `sc-import-${idx + 1}`;
      if (label && target) {
        parsedShortcuts.push({ id, label, icon, target });
      }
    });
    if (parsedShortcuts.length > 0 || raw.shortcuts.length === 0) {
      shortcuts = parsedShortcuts;
    }
  }

  let hubTabs: HubTabId[] = [...current.hubTabs];
  if (Array.isArray(raw.hubTabs)) {
    const seenHubTabs = new Set<HubTabId>();
    const parsedHubTabs = raw.hubTabs.filter((item): item is HubTabId => {
      if (typeof item !== "string" || !VALID_HUB_TABS.has(item as HubTabId)) {
        return false;
      }
      const id = item as HubTabId;
      if (seenHubTabs.has(id)) return false;
      seenHubTabs.add(id);
      return true;
    });
    if (parsedHubTabs.length > 0) {
      hubTabs = parsedHubTabs;
    }
  }

  const googleClientId =
    typeof raw.googleClientId === "string"
      ? raw.googleClientId.trim().slice(0, 200)
      : current.googleClientId;

  const outlookClientId =
    typeof raw.outlookClientId === "string"
      ? raw.outlookClientId.trim().slice(0, 200)
      : current.outlookClientId;

  const wallpaperHookEnabled =
    typeof raw.wallpaperHookEnabled === "boolean"
      ? raw.wallpaperHookEnabled
      : false;

  return {
    displayName,
    weatherLocation,
    theme,
    glass,
    wallpaper,
    font,
    clockStyle,
    showSeconds,
    showLyricsPanel,
    hiddenWidgets,
    hubTabs,
    googleClientId,
    outlookClientId,
    wallpaperHookEnabled,
    layout: { columns },
    shortcuts,
  };
}

const FONT_OPTIONS: { id: FontPairingId; label: string; sample: string }[] = [
  { id: "editorial-serif", label: "Editorial Serif", sample: "Aa" },
  { id: "clean-sans", label: "Clean Sans", sample: "Aa" },
  { id: "monospace", label: "Monospace", sample: "01" },
];

const CLOCK_STYLES: { id: ClockStyle; label: string }[] = [
  { id: "slot-roll", label: "Vertical Slot Roll" },
  { id: "breathing-colon", label: "Breathing Colon + Day Bar" },
];

const HUB_MODULE_OPTIONS: { id: HubTabId; label: string }[] = [
  { id: "inbox", label: "Inbox (Gmail & Outlook)" },
  { id: "focus", label: "Focus (Pomodoro)" },
  { id: "system", label: "System HUD" },
];

export function ThemeStudio() {
  const {
    displayName,
    setDisplayName,
    weatherLocation,
    setWeatherLocation,
    theme,
    glass,
    wallpaperFilename,
    wallpaperDim,
    wallpaperPreviewUrl,
    font,
    clockStyle,
    showSeconds,
    hubTabs,
    googleClientId,
    outlookClientId,
    wallpaperHookEnabled,
    isThemeStudioOpen,
    themeStudioFocusSection,
    setThemeStudioOpen,
    clearThemeStudioFocusSection,
    setTheme,
    setGlass,
    setWallpaperFilename,
    setWallpaperDim,
    setWallpaperPreviewUrl,
    setFont,
    setClockStyle,
    setShowSeconds,
    toggleHubTab,
    setGoogleClientId,
    setOutlookClientId,
    setWallpaperHookEnabled,
    applySettings,
  } = useThemeStore();

  const {
    hiddenWidgets,
    isEditLayoutMode,
    toggleEditLayoutMode,
    toggleWidgetVisibility,
    applyLayout,
    resetLayout,
  } = useLayoutStore();

  const { setShowLyricsPanel } = useMediaStore();
  const {
    isAutoPaused,
    autoPauseReason,
    wallpaperHook,
    updateResult,
    isCheckingUpdates,
    isInstallingUpdate,
    toggleWallpaperHook,
    checkUpdates,
    installUpdate,
  } = useRuntimeStore();
  const runtime = useDashboardDataStore((s) => s.runtime);
  const cloudStatus = useDashboardDataStore((s) => s.cloudStatus);
  const isSyncingCloud = useDashboardDataStore((s) => s.isSyncingCloud);
  const connectCloud = useDashboardDataStore((s) => s.connectCloud);
  const syncCloud = useDashboardDataStore((s) => s.syncCloud);
  const disconnectCloud = useDashboardDataStore((s) => s.disconnectCloud);
  const refreshWeather = useDashboardDataStore((s) => s.refreshWeather);
  const showToast = useDashboardDataStore((s) => s.showToast);

  const [autostartEnabled, setAutostartEnabledState] = useState(false);
  const [isUpdatingAutostart, setIsUpdatingAutostart] = useState(false);
  const [isUpdatingWallpaperHook, setIsUpdatingWallpaperHook] = useState(false);
  const [isSyncingWallpaper, setIsSyncingWallpaper] = useState(false);
  const [isRefreshingWeather, setIsRefreshingWeather] = useState(false);
  const [includeGoogleMail, setIncludeGoogleMail] = useState(true);
  const [includeOutlookMail, setIncludeOutlookMail] = useState(true);
  const [highlightAccounts, setHighlightAccounts] = useState(false);

  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const accountsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isThemeStudioOpen) {
      setHighlightAccounts(false);
      return;
    }
    if (themeStudioFocusSection !== "accounts") return;

    const frameId = window.requestAnimationFrame(() => {
      accountsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setHighlightAccounts(true);
      clearThemeStudioFocusSection();
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    isThemeStudioOpen,
    themeStudioFocusSection,
    clearThemeStudioFocusSection,
  ]);

  useEffect(() => {
    if (!highlightAccounts) return;
    const timeoutId = window.setTimeout(() => {
      setHighlightAccounts(false);
    }, 1400);
    return () => window.clearTimeout(timeoutId);
  }, [highlightAccounts]);

  useEffect(() => {
    if (!isThemeStudioOpen) return;
    let active = true;
    void getAutostartEnabled()
      .then((enabled) => {
        if (active) setAutostartEnabledState(enabled);
      })
      .catch(() => {
        // Ignore if launch-at-login status cannot be read
      });
    return () => {
      active = false;
    };
  }, [isThemeStudioOpen]);

  if (!isThemeStudioOpen) return null;

  const revokeIfBlobUrl = (url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  };

  const handleRefreshWeather = async () => {
    if (isRefreshingWeather) return;
    setIsRefreshingWeather(true);
    try {
      await refreshWeather(weatherLocation, true);
    } finally {
      setIsRefreshingWeather(false);
    }
  };

  const handleUploadWallpaperClick = async () => {
    if (!isTauriRuntime()) {
      wallpaperInputRef.current?.click();
      return;
    }

    try {
      const asset = await pickAndSaveWallpaper();
      if (!asset) return;
      revokeIfBlobUrl(wallpaperPreviewUrl);
      setWallpaperFilename(asset.filename);
      setWallpaperPreviewUrl(asset.url);
      showToast("Wallpaper saved locally.");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not save wallpaper."
      );
    }
  };

  const handleSyncOsWallpaper = async () => {
    setIsSyncingWallpaper(true);
    try {
      const asset = await syncOsWallpaper();
      revokeIfBlobUrl(wallpaperPreviewUrl);
      setWallpaperFilename(asset.filename);
      setWallpaperPreviewUrl(asset.url);
      showToast("Synced current OS desktop wallpaper.");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not sync OS wallpaper."
      );
    } finally {
      setIsSyncingWallpaper(false);
    }
  };

  const handleWallpaperPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      showToast("Wallpaper image must be 25 MB or smaller.");
      e.target.value = "";
      return;
    }
    revokeIfBlobUrl(wallpaperPreviewUrl);
    const objectUrl = URL.createObjectURL(file);
    setWallpaperFilename(null);
    setWallpaperPreviewUrl(objectUrl);
    showToast("Wallpaper preview active for this session.");
    e.target.value = "";
  };

  const handleClearWallpaper = () => {
    revokeIfBlobUrl(wallpaperPreviewUrl);
    setWallpaperFilename(null);
    setWallpaperPreviewUrl(null);
    void clearWallpaperFiles().catch(() => {
      // Ignore cleanup errors if wallpaper directory is already empty
    });
  };

  const handleToggleAutostart = async (next: boolean) => {
    setIsUpdatingAutostart(true);
    setAutostartEnabledState(next);
    try {
      const applied = await setAutostartEnabled(next);
      setAutostartEnabledState(applied);
      showToast(
        applied ? "Launch at login enabled." : "Launch at login disabled."
      );
    } catch (err: unknown) {
      setAutostartEnabledState(!next);
      showToast(
        err instanceof Error
          ? err.message
          : "Could not update launch at login."
      );
    } finally {
      setIsUpdatingAutostart(false);
    }
  };

  const handleToggleWallpaperHook = async (next: boolean) => {
    setIsUpdatingWallpaperHook(true);
    setWallpaperHookEnabled(next);
    try {
      const status = await toggleWallpaperHook(next);
      setWallpaperHookEnabled(status.active);
      showToast(
        status.active
          ? "Desktop wallpaper layer enabled."
          : status.note || "Desktop wallpaper layer disabled."
      );
    } catch (err: unknown) {
      setWallpaperHookEnabled(!next);
      showToast(
        err instanceof Error
          ? err.message
          : "Could not update desktop wallpaper layer."
      );
    } finally {
      setIsUpdatingWallpaperHook(false);
    }
  };

  const handleCheckUpdates = async () => {
    try {
      const result = await checkUpdates();
      if (result.updateAvailable && result.latestVersion) {
        showToast(`Update v${result.latestVersion} is ready to install.`);
      } else if (!result.configured) {
        showToast(result.notes || "Auto-updater is not configured yet.");
      } else {
        showToast(`You are up to date (v${result.currentVersion}).`);
      }
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not check for updates."
      );
    }
  };

  const handleInstallUpdate = async () => {
    try {
      const message = await installUpdate();
      showToast(message || "Installing update and restarting...");
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not install update."
      );
    }
  };

  const handleExportJson = () => {
    const payload = buildCurrentSettingsSnapshot();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "wallpaper-dashboard-settings.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Exported dashboard settings JSON.");
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 262_144) {
      showToast("Settings JSON file exceeds the 256 KB safety limit.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        const currentSnapshot = buildCurrentSettingsSnapshot();
        const validated = parseImportedSettings(parsed, currentSnapshot);
        if (!validated) {
          showToast("Invalid settings JSON file.");
          return;
        }

        void saveSettings(validated)
          .then((saved) => {
            applySettings(saved);
            applyLayout(saved.layout.columns, saved.hiddenWidgets);
            setShowLyricsPanel(saved.showLyricsPanel);
            void refreshWeather(saved.weatherLocation, false);
            if (saved.wallpaper.filename) {
              void resolveWallpaperUrl(saved.wallpaper.filename)
                .then((url) => {
                  revokeIfBlobUrl(wallpaperPreviewUrl);
                  setWallpaperPreviewUrl(url);
                })
                .catch(() => {
                  revokeIfBlobUrl(wallpaperPreviewUrl);
                  setWallpaperPreviewUrl(null);
                });
            } else {
              revokeIfBlobUrl(wallpaperPreviewUrl);
              setWallpaperPreviewUrl(null);
            }
            showToast("Imported and saved settings JSON.");
          })
          .catch(() => {
            showToast("Could not import settings to disk.");
          });
      } catch {
        showToast("Invalid settings JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleResetAll = () => {
    handleClearWallpaper();
    if (wallpaperHook.active) {
      void toggleWallpaperHook(false).catch(() => {
        // Ignore wallpaper layer cleanup errors during reset
      });
    }
    void resetSettings()
      .then((defaults) => {
        applySettings(defaults);
        applyLayout(defaults.layout.columns, defaults.hiddenWidgets);
        setShowLyricsPanel(defaults.showLyricsPanel);
        void refreshWeather(defaults.weatherLocation, false);
        showToast("Restored default theme, glass, and 4-column layout.");
      })
      .catch(() => {
        showToast("Could not restore default settings.");
      });
  };

  return (
    <aside
      aria-label="Theme Studio"
      className="fixed top-14 right-4 bottom-4 z-30 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col glass-surface overflow-hidden"
    >
      {/* Non-blocking drawer header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div>
          <h2 className="font-display text-lg leading-none text-[var(--ink)]">
            Theme Studio
          </h2>
          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Live non-blocking controls · Use <kbd className="font-mono-tabular">[</kbd> /{" "}
            <kbd className="font-mono-tabular">]</kbd>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setThemeStudioOpen(false)}
          className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          aria-label="Close Theme Studio"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable controls */}
      <div className="subtle-scroll flex-1 space-y-5 overflow-y-auto px-4 py-4 text-xs">
        {/* 0. Profile & Weather */}
        <section className="space-y-3">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Profile &amp; Weather
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="theme-studio-greeting-name"
              className="block text-[11px] text-[var(--ink-secondary)]"
            >
              Greeting Name
            </label>
            <input
              id="theme-studio-greeting-name"
              type="text"
              maxLength={28}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Your name (optional)"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="theme-studio-weather-city"
              className="block text-[11px] text-[var(--ink-secondary)]"
            >
              Weather City
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="theme-studio-weather-city"
                type="text"
                maxLength={60}
                value={weatherLocation}
                onChange={(e) => setWeatherLocation(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleRefreshWeather();
                  }
                }}
                placeholder="e.g. Jakarta, Bekasi, Bandung"
                className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="button"
                disabled={isRefreshingWeather}
                onClick={() => void handleRefreshWeather()}
                title="Update weather for this city"
                aria-label="Update weather"
                className="flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-[transform,border-color,color] duration-150 hover:border-[var(--accent)] hover:text-[var(--ink)] active:scale-[0.97] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshingWeather ? "animate-spin" : ""}`}
                />
                <span>Update</span>
              </button>
            </div>
          </div>
        </section>

        {/* 1. 6 Final Themes (2-col grid) */}
        <section className="border-t border-[var(--border)] pt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              6 Editorial Themes
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {THEME_LIST.map((item) => {
              const active = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  className={`group flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex items-center gap-1">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: item.swatchBg }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: item.swatchSurface }}
                      />
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: item.swatchAccent }}
                      />
                    </div>
                    {active && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-[var(--ink)]">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Wallpaper & Dim */}
        <section className="space-y-2.5 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Wallpaper Backdrop
            </span>
            {(wallpaperPreviewUrl || wallpaperFilename) && (
              <button
                type="button"
                onClick={handleClearWallpaper}
                className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <input
            ref={wallpaperInputRef}
            type="file"
            accept="image/*"
            onChange={handleWallpaperPick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => void handleUploadWallpaperClick()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>
              {wallpaperPreviewUrl ? "Change Wallpaper" : "Upload Wallpaper"}
            </span>
          </button>
          <button
            type="button"
            disabled={isSyncingWallpaper}
            onClick={() => void handleSyncOsWallpaper()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)] disabled:opacity-60 cursor-pointer"
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>
              {isSyncingWallpaper ? "Syncing OS Wallpaper..." : "Sync OS Wallpaper"}
            </span>
          </button>

          <SliderRow
            label="Wallpaper Dim"
            valueLabel={`${Math.round(wallpaperDim * 100)}%`}
            min={0}
            max={65}
            value={Math.round(wallpaperDim * 100)}
            onChange={(val) => setWallpaperDim(val / 100)}
          />
        </section>

        {/* 3. Glass Surface Sliders */}
        <section className="space-y-3 border-t border-[var(--border)] pt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Glass Surface
          </span>
          <SliderRow
            label="Blur"
            valueLabel={`${glass.blur}px`}
            min={0}
            max={32}
            value={glass.blur}
            onChange={(blur) => setGlass({ blur })}
          />
          <SliderRow
            label="Opacity"
            valueLabel={`${Math.round(glass.opacity * 100)}%`}
            min={10}
            max={98}
            value={Math.round(glass.opacity * 100)}
            onChange={(val) => setGlass({ opacity: val / 100 })}
          />
          <SliderRow
            label="Border Radius"
            valueLabel={`${glass.radius}px`}
            min={4}
            max={28}
            value={glass.radius}
            onChange={(radius) => setGlass({ radius })}
          />
        </section>

        {/* 4. Typography Pairing */}
        <section className="space-y-2 border-t border-[var(--border)] pt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Font Pairing
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {FONT_OPTIONS.map((opt) => {
              const active = font === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFont(opt.id)}
                  className={`rounded-xl border px-2 py-2 text-center transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                      : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
                  }`}
                >
                  <div className="text-base font-medium leading-tight">{opt.sample}</div>
                  <div className="mt-1 text-[10px] leading-tight text-[var(--ink-muted)]">
                    {opt.label}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 5. Clock Style */}
        <section className="space-y-2 border-t border-[var(--border)] pt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Clock Motion
          </span>
          <div className="grid grid-cols-1 gap-1.5">
            {CLOCK_STYLES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setClockStyle(opt.id)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left cursor-pointer ${
                  clockStyle === opt.id
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]"
                    : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
                }`}
              >
                <span>{opt.label}</span>
                {clockStyle === opt.id && (
                  <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between pt-1 text-[var(--ink-secondary)] cursor-pointer">
            <span>Show seconds (per-minute default)</span>
            <input
              type="checkbox"
              checked={showSeconds}
              onChange={(e) => setShowSeconds(e.target.checked)}
              className="accent-[var(--accent)]"
            />
          </label>
        </section>

        {/* 6. Board Layout & Widget Visibility */}
        <section className="space-y-2.5 border-t border-[var(--border)] pt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Board & Widgets
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleEditLayoutMode}
              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 font-medium cursor-pointer ${
                isEditLayoutMode
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>{isEditLayoutMode ? "Lock Board" : "Edit Layout"}</span>
            </button>
            <button
              type="button"
              onClick={resetLayout}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Layout</span>
            </button>
          </div>

          <div className="space-y-1">
            {ALL_WIDGET_IDS.map((widgetId) => {
              const hidden = hiddenWidgets.includes(widgetId);
              return (
                <button
                  key={widgetId}
                  type="button"
                  onClick={() => toggleWidgetVisibility(widgetId)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <span
                    className={
                      hidden
                        ? "text-[var(--ink-muted)] line-through"
                        : "text-[var(--ink-secondary)]"
                    }
                  >
                    {WIDGET_LABELS[widgetId]}
                  </span>
                  {hidden ? (
                    <EyeOff className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* 7. Hub Modules */}
        <section className="space-y-2 border-t border-[var(--border)] pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
              Hub Modules
            </span>
            {hubTabs.length === 1 && (
              <span className="text-[10px] text-[var(--ink-muted)]">
                Min. 1 active
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {HUB_MODULE_OPTIONS.map((mod) => {
              const enabled = hubTabs.includes(mod.id);
              const isLastActive = enabled && hubTabs.length <= 1;
              return (
                <label
                  key={mod.id}
                  title={
                    isLastActive
                      ? "At least one Hub module must stay active"
                      : undefined
                  }
                  className={`flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--ink-secondary)] ${
                    isLastActive ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                  }`}
                >
                  <span>{mod.label}</span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    disabled={isLastActive}
                    onChange={() => toggleHubTab(mod.id)}
                    className="accent-[var(--accent)] disabled:cursor-not-allowed"
                  />
                </label>
              );
            })}
          </div>
        </section>

        {/* 8. Connected Accounts */}
        <section
          ref={accountsSectionRef}
          className={`space-y-2.5 border-t border-[var(--border)] pt-4 transition-colors duration-300 ${
            highlightAccounts
              ? "rounded-xl ring-1 ring-[var(--accent)]/60 bg-[var(--accent-soft)]/20 px-2 -mx-2 pb-2"
              : ""
          }`}
        >
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Connected Accounts
          </span>

          {/* Google Card */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                  <GoogleLogo className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Google
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)]">
                    Calendar &amp; Gmail
                  </div>
                </div>
              </div>
              <span
                className={`max-w-[160px] truncate rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  cloudStatus.googleConnected
                    ? "border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--ink-muted)]"
                }`}
                title={
                  cloudStatus.googleConnected
                    ? `Connected · ${cloudStatus.googleEmail ?? "Google"}`
                    : cloudStatus.googleBuiltinConfigured
                      ? "Ready to connect"
                      : "Not connected"
                }
              >
                {cloudStatus.googleConnected
                  ? `Connected · ${cloudStatus.googleEmail ?? "Account"}`
                  : cloudStatus.googleBuiltinConfigured
                    ? "Ready"
                    : "Not connected"}
              </span>
            </div>

            {(!cloudStatus.googleBuiltinConfigured ||
              googleClientId.trim().length > 0) && (
              <input
                type="text"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="Google OAuth Client ID (BYOK / Testing)"
                aria-label="Google OAuth Client ID"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            )}

            <label className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] cursor-pointer">
              <span>Include Gmail inbox</span>
              <input
                type="checkbox"
                checked={includeGoogleMail}
                onChange={(e) => setIncludeGoogleMail(e.target.checked)}
                className="accent-[var(--accent)]"
              />
            </label>

            {cloudStatus.googleConnected ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() =>
                    void syncCloud(
                      "google",
                      googleClientId.trim(),
                      outlookClientId.trim()
                    )
                  }
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isSyncingCloud ? "animate-spin" : ""}`}
                  />
                  <span>Sync</span>
                </button>
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() => void disconnectCloud("google")}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() =>
                  void connectCloud(
                    "google",
                    googleClientId.trim(),
                    includeGoogleMail
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3 py-2 text-[11.5px] font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
              >
                <GoogleLogo className="h-3.5 w-3.5" />
                <span>
                  {isSyncingCloud
                    ? "Waiting for Google..."
                    : "Continue with Google"}
                </span>
              </button>
            )}
          </div>

          {/* Microsoft Outlook Card */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                  <OutlookLogo className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    Microsoft Outlook
                  </div>
                  <div className="text-[10px] text-[var(--ink-muted)]">
                    Calendar &amp; Mail
                  </div>
                </div>
              </div>
              <span
                className={`max-w-[160px] truncate rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                  cloudStatus.outlookConnected
                    ? "border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--ink-muted)]"
                }`}
                title={
                  cloudStatus.outlookConnected
                    ? `Connected · ${cloudStatus.outlookEmail ?? "Outlook"}`
                    : cloudStatus.outlookBuiltinConfigured
                      ? "Ready to connect"
                      : "Not connected"
                }
              >
                {cloudStatus.outlookConnected
                  ? `Connected · ${cloudStatus.outlookEmail ?? "Account"}`
                  : cloudStatus.outlookBuiltinConfigured
                    ? "Ready"
                    : "Not connected"}
              </span>
            </div>

            {(!cloudStatus.outlookBuiltinConfigured ||
              outlookClientId.trim().length > 0) && (
              <input
                type="text"
                value={outlookClientId}
                onChange={(e) => setOutlookClientId(e.target.value)}
                placeholder="Microsoft Entra Client ID"
                aria-label="Microsoft Entra Client ID"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            )}

            <label className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)] cursor-pointer">
              <span>Include Outlook inbox</span>
              <input
                type="checkbox"
                checked={includeOutlookMail}
                onChange={(e) => setIncludeOutlookMail(e.target.checked)}
                className="accent-[var(--accent)]"
              />
            </label>

            {cloudStatus.outlookConnected ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() =>
                    void syncCloud(
                      "outlook",
                      googleClientId.trim(),
                      outlookClientId.trim()
                    )
                  }
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isSyncingCloud ? "animate-spin" : ""}`}
                  />
                  <span>Sync</span>
                </button>
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() => void disconnectCloud("outlook")}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-60 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Disconnect</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isSyncingCloud}
                onClick={() =>
                  void connectCloud(
                    "outlook",
                    outlookClientId.trim(),
                    includeOutlookMail
                  )
                }
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-hover)] px-3 py-2 text-[11.5px] font-semibold text-[var(--ink)] transition-colors hover:border-[var(--accent)] disabled:opacity-60 cursor-pointer"
              >
                <OutlookLogo className="h-3.5 w-3.5" />
                <span>Continue with Outlook</span>
              </button>
            )}
          </div>
        </section>

        {/* 9. Desktop Startup & Runtime */}
        <section className="space-y-2.5 border-t border-[var(--border)] pt-4">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Desktop Startup &amp; Runtime
          </span>

          <label className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--ink-secondary)] cursor-pointer">
            <span>Launch at Login</span>
            <input
              type="checkbox"
              checked={autostartEnabled}
              disabled={isUpdatingAutostart}
              onChange={(e) => void handleToggleAutostart(e.target.checked)}
              className="accent-[var(--accent)]"
            />
          </label>

          {/* Desktop Wallpaper Layer (feature-flagged) */}
          <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
            <label className="flex items-center justify-between gap-2 text-[var(--ink-secondary)] cursor-pointer">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--ink)]">
                    Desktop Wallpaper Layer
                  </span>
                  <span className="rounded-full border border-[var(--border)] px-1.5 py-0 text-[9px] uppercase tracking-wider text-[var(--ink-muted)]">
                    Beta
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={wallpaperHookEnabled}
                disabled={isUpdatingWallpaperHook}
                onChange={(e) =>
                  void handleToggleWallpaperHook(e.target.checked)
                }
                className="accent-[var(--accent)]"
              />
            </label>
            <p className="text-[10.5px] leading-snug text-[var(--ink-muted)]">
              {wallpaperHook.note}
            </p>
          </div>

          {/* Smart Auto-Pause live status */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  isAutoPaused
                    ? "bg-[var(--accent)]"
                    : "bg-[var(--dot-focus)]"
                }`}
              />
              <span className="truncate text-[11px] text-[var(--ink-secondary)]">
                {isAutoPaused
                  ? `Paused (${autoPauseReason || "Fullscreen app active"})`
                  : "Smart Auto-Pause: Ready"}
              </span>
            </div>
          </div>

          {/* Auto-Updater */}
          <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--ink)]">
                App Updates
              </span>
              <span className="font-mono-tabular text-[10.5px] text-[var(--ink-muted)]">
                v{updateResult?.currentVersion ?? runtime?.version ?? "0.1.0"}
              </span>
            </div>

            <button
              type="button"
              disabled={isCheckingUpdates || isInstallingUpdate}
              onClick={() => void handleCheckUpdates()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink)] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3 w-3 ${isCheckingUpdates ? "animate-spin" : ""}`}
              />
              <span>
                {isCheckingUpdates ? "Checking..." : "Check for Updates"}
              </span>
            </button>

            {updateResult?.updateAvailable && (
              <div className="space-y-1.5 border-t border-[var(--border)] pt-2">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-medium text-[var(--accent)]">
                    New version available
                  </span>
                  {updateResult.latestVersion && (
                    <span className="font-mono-tabular text-[var(--ink)]">
                      v{updateResult.latestVersion}
                    </span>
                  )}
                </div>
                {updateResult.notes && (
                  <p className="text-[10.5px] leading-snug text-[var(--ink-muted)]">
                    {updateResult.notes}
                  </p>
                )}
                <button
                  type="button"
                  disabled={isInstallingUpdate}
                  onClick={() => void handleInstallUpdate()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {isInstallingUpdate ? "Updating..." : "Update & Restart"}
                  </span>
                </button>
              </div>
            )}

            {updateResult && !updateResult.updateAvailable && (
              <p className="text-[10.5px] leading-snug text-[var(--ink-muted)]">
                {updateResult.notes ||
                  `You are on the latest version (v${updateResult.currentVersion}).`}
              </p>
            )}
          </div>
        </section>

        {/* 8. Backup & Reset */}
        <section className="space-y-2 border-t border-[var(--border)] pt-4 pb-2">
          <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            Configuration Backup
          </span>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJson}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2 text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleResetAll}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>
        </section>
      </div>

      {runtime && (
        <div className="shrink-0 border-t border-[var(--border)] px-4 py-2 text-center font-mono-tabular text-[10px] text-[var(--ink-muted)]">
          v{runtime.version}
        </div>
      )}
    </aside>
  );
}

interface SliderRowProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  valueLabel,
  min,
  max,
  value,
  onChange,
}: SliderRowProps) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--ink-secondary)]">{label}</span>
        <span className="font-mono-tabular text-[var(--ink-muted)]">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--border-strong)] accent-[var(--accent)]"
      />
    </label>
  );
}
