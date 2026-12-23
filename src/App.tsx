import { RotateCcw, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { BentoBoard } from "./components/layout/BentoBoard";
import { ShortcutsModal } from "./components/layout/ShortcutsModal";
import { ThemeStudio } from "./components/layout/ThemeStudio";
import { TopBar } from "./components/layout/TopBar";
import {
  getLastSyncedSettingsJson,
  isTauriRuntime,
  launchShortcut,
  loadSettings,
  resolveWallpaperUrl,
  saveSettings,
  subscribeAutoPause,
  subscribeTrayActions,
} from "./services/ipc";
import { buildCurrentSettingsSnapshot } from "./services/settingsSnapshot";
import { useDashboardDataStore } from "./stores/useDashboardDataStore";
import { useLayoutStore } from "./stores/useLayoutStore";
import { useMediaStore } from "./stores/useMediaStore";
import { useRuntimeStore } from "./stores/useRuntimeStore";
import { useThemeStore } from "./stores/useThemeStore";

function isSafeWallpaperUrl(url: string | null): url is string {
  if (!url) return false;
  return (
    url.startsWith("asset://") ||
    url.startsWith("http://asset.localhost/") ||
    url.startsWith("https://asset.localhost/") ||
    url.startsWith("blob:")
  );
}

function toSafeCssBackgroundUrl(url: string): string {
  const escaped = url.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]/g, "");
  return `url("${escaped}")`;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function App() {
  const {
    displayName,
    weatherLocation,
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
    shortcuts,
    applySettings,
    cycleTheme,
    setThemeStudioOpen,
    setShortcutsModalOpen,
  } = useThemeStore();

  const { columns, hiddenWidgets, applyLayout, setEditLayoutMode } =
    useLayoutStore();
  const { showLyricsPanel, setShowLyricsPanel, hydrateMedia } = useMediaStore();
  const isAutoPaused = useRuntimeStore((s) => s.isAutoPaused);
  const {
    hydrateAll,
    cloudStatus,
    syncCloud,
    deletedTodoUndo,
    undoDeleteTodo,
    dismissUndoTodo,
    toastText,
    showToast,
    clearToast,
  } = useDashboardDataStore();

  const hasHydratedSettingsRef = useRef(false);
  const lastSavedSettingsJsonRef = useRef<string | null>(null);
  const hasRunStartupCloudSyncRef = useRef(false);
  const lastAutoSyncMsRef = useRef<number>(0);

  // Tag document root with runtime so desktop-only transparent themes apply in Tauri
  useEffect(() => {
    document.documentElement.dataset.runtime = isTauriRuntime()
      ? "tauri"
      : "browser";
  }, []);

  // Sync Smart Auto-Pause state to document root for CSS animation pausing
  useEffect(() => {
    document.documentElement.dataset.autoPaused = isAutoPaused
      ? "true"
      : "false";
  }, [isAutoPaused]);

  // Hydrate persisted settings, local data, runtime status, tray events, and media listener via ipc.ts
  useEffect(() => {
    let active = true;
    let unsubscribeMedia: (() => void) | undefined;
    let unsubscribeTray: (() => void) | undefined;
    let unsubscribeAutoPause: (() => void) | undefined;

    void useRuntimeStore.getState().hydrateRuntime();

    void loadSettings()
      .then((settings) => {
        if (!active) return;
        applySettings(settings);
        applyLayout(settings.layout.columns, settings.hiddenWidgets);
        setShowLyricsPanel(settings.showLyricsPanel);

        const hydratedSnapshot = buildCurrentSettingsSnapshot();
        lastSavedSettingsJsonRef.current = JSON.stringify(hydratedSnapshot);
        hasHydratedSettingsRef.current = true;

        void useDashboardDataStore
          .getState()
          .refreshWeather(settings.weatherLocation, false);

        if (settings.wallpaperHookEnabled && isTauriRuntime()) {
          void useRuntimeStore
            .getState()
            .toggleWallpaperHook(true)
            .then((status) => {
              if (!active) return;
              if (!status.active) {
                useThemeStore.getState().setWallpaperHookEnabled(false);
              }
            })
            .catch(() => {
              if (active) {
                useThemeStore.getState().setWallpaperHookEnabled(false);
              }
            });
        }

        if (settings.wallpaper.filename) {
          void resolveWallpaperUrl(settings.wallpaper.filename)
            .then((url) => {
              if (active && url) {
                useThemeStore.getState().setWallpaperPreviewUrl(url);
              }
            })
            .catch(() => {
              // Ignore missing wallpaper file on startup
            });
        }
      })
      .catch(() => {
        if (!active) return;
        hasHydratedSettingsRef.current = true;
        showToast("Could not load saved settings.");
      });

    void hydrateAll();

    void hydrateMedia().then((unsub) => {
      if (active) {
        unsubscribeMedia = unsub;
      } else {
        unsub();
      }
    });

    void subscribeAutoPause((state) => {
      if (!active) return;
      useRuntimeStore.getState().setAutoPauseState(state);
    })
      .then((unsub) => {
        if (active) {
          unsubscribeAutoPause = unsub;
        } else {
          unsub();
        }
      })
      .catch(() => {
        // Ignore auto-pause subscription errors when unavailable
      });

    void subscribeTrayActions((action) => {
      if (!active) return;
      if (action === "theme-studio") {
        const themeState = useThemeStore.getState();
        if (themeState.isWallpaperMode) {
          themeState.setWallpaperMode(false);
        }
        themeState.setThemeStudioOpen(true);
      } else if (action === "edit-layout") {
        const themeState = useThemeStore.getState();
        if (themeState.isWallpaperMode) {
          themeState.setWallpaperMode(false);
        }
        useLayoutStore.getState().toggleEditLayoutMode();
      } else if (action === "wallpaper-mode") {
        useThemeStore.getState().toggleWallpaperMode();
      } else if (action === "wallpaper-layer") {
        const themeState = useThemeStore.getState();
        const nextEnabled = !themeState.wallpaperHookEnabled;
        themeState.setWallpaperHookEnabled(nextEnabled);
        void useRuntimeStore
          .getState()
          .toggleWallpaperHook(nextEnabled)
          .then((status) => {
            if (!active) return;
            useThemeStore.getState().setWallpaperHookEnabled(status.active);
            showToast(
              status.active
                ? "Desktop wallpaper layer enabled."
                : status.note || "Desktop wallpaper layer disabled."
            );
          })
          .catch((err: unknown) => {
            if (!active) return;
            useThemeStore.getState().setWallpaperHookEnabled(!nextEnabled);
            showToast(
              err instanceof Error
                ? err.message
                : "Could not toggle desktop wallpaper layer."
            );
          });
      }
    })
      .then((unsub) => {
        if (active) {
          unsubscribeTray = unsub;
        } else {
          unsub();
        }
      })
      .catch(() => {
        // Ignore tray subscription errors when unavailable
      });

    return () => {
      active = false;
      unsubscribeMedia?.();
      unsubscribeTray?.();
      unsubscribeAutoPause?.();
    };
  }, [
    applySettings,
    applyLayout,
    setShowLyricsPanel,
    hydrateAll,
    hydrateMedia,
    showToast,
  ]);

  // Debounced persistence of settings changes after initial hydration
  useEffect(() => {
    if (!hasHydratedSettingsRef.current) return;

    const snapshot = buildCurrentSettingsSnapshot();

    const serialized = JSON.stringify(snapshot);
    if (
      serialized === lastSavedSettingsJsonRef.current ||
      serialized === getLastSyncedSettingsJson()
    ) {
      lastSavedSettingsJsonRef.current = serialized;
      return;
    }

    const timer = window.setTimeout(() => {
      lastSavedSettingsJsonRef.current = serialized;
      void saveSettings(snapshot).catch(() => {
        lastSavedSettingsJsonRef.current = null;
        showToast("Could not save settings.");
      });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    displayName,
    weatherLocation,
    theme,
    glass,
    wallpaperFilename,
    wallpaperDim,
    font,
    clockStyle,
    showSeconds,
    hubTabs,
    googleClientId,
    outlookClientId,
    wallpaperHookEnabled,
    shortcuts,
    columns,
    hiddenWidgets,
    showLyricsPanel,
    showToast,
  ]);

  // Sync CSS theme, font pairing, and glass variables to :root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.font = font;
    root.style.setProperty("--glass-blur", `${glass.blur}px`);
    root.style.setProperty("--glass-opacity", String(glass.opacity));
    root.style.setProperty("--glass-radius", `${glass.radius}px`);
    root.style.setProperty("--wallpaper-dim", String(wallpaperDim));
  }, [theme, font, glass, wallpaperDim]);

  // Global keyboard shortcuts: [ / ] cycle 6 themes, Alt+1..6 launch shortcuts, Escape closes drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setThemeStudioOpen(false);
        setShortcutsModalOpen(false);
        setEditLayoutMode(false);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const digit = Number(e.key);
        if (digit >= 1 && digit <= 6) {
          const shortcut = shortcuts[digit - 1];
          if (shortcut) {
            e.preventDefault();
            void launchShortcut(shortcut)
              .then((msg) => showToast(msg))
              .catch((err: unknown) =>
                showToast(
                  err instanceof Error
                    ? err.message
                    : "Could not launch shortcut."
                )
              );
          }
        }
        return;
      }

      if (isEditableElement(e.target)) return;

      if (e.key === "[") {
        e.preventDefault();
        cycleTheme(-1);
      } else if (e.key === "]") {
        e.preventDefault();
        cycleTheme(1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cycleTheme,
    shortcuts,
    showToast,
    setThemeStudioOpen,
    setShortcutsModalOpen,
    setEditLayoutMode,
  ]);

  // Silent 30-minute weather refresh (paused when hidden, offline, or Smart Auto-Paused)
  useEffect(() => {
    if (isAutoPaused) return;

    const WEATHER_REFRESH_INTERVAL_MS = 30 * 60 * 1000;

    const runSilentWeatherRefresh = () => {
      if (
        document.hidden ||
        (typeof navigator !== "undefined" && !navigator.onLine) ||
        useRuntimeStore.getState().isAutoPaused
      ) {
        return;
      }
      const location = useThemeStore.getState().weatherLocation;
      void useDashboardDataStore.getState().refreshWeather(location, false);
    };

    const interval = window.setInterval(
      runSilentWeatherRefresh,
      WEATHER_REFRESH_INTERVAL_MS
    );

    return () => window.clearInterval(interval);
  }, [isAutoPaused]);

  // Smart Auto-Sync for connected cloud accounts (startup + every 10 min + online recovery)
  const isAnyCloudConnected =
    cloudStatus.googleConnected || cloudStatus.outlookConnected;

  useEffect(() => {
    if (!isTauriRuntime() || !isAnyCloudConnected || isAutoPaused) {
      return;
    }

    const AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000;
    const MIN_AUTO_SYNC_GAP_MS = 60 * 1000;

    const runSilentSync = () => {
      if (
        document.hidden ||
        (typeof navigator !== "undefined" && !navigator.onLine) ||
        useRuntimeStore.getState().isAutoPaused
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastAutoSyncMsRef.current < MIN_AUTO_SYNC_GAP_MS) {
        return;
      }
      const lastSyncedIso = useDashboardDataStore.getState().cloudStatus.lastSyncedAt;
      if (lastSyncedIso) {
        const lastSyncedMs = Date.parse(lastSyncedIso);
        if (!Number.isNaN(lastSyncedMs) && now - lastSyncedMs < MIN_AUTO_SYNC_GAP_MS) {
          lastAutoSyncMsRef.current = lastSyncedMs;
          return;
        }
      }
      lastAutoSyncMsRef.current = now;
      const { googleClientId: gId, outlookClientId: oId } =
        useThemeStore.getState();
      void syncCloud("all", gId.trim(), oId.trim(), true);
    };

    let startupTimer: number | undefined;
    if (!hasRunStartupCloudSyncRef.current) {
      hasRunStartupCloudSyncRef.current = true;
      startupTimer = window.setTimeout(runSilentSync, 1500);
    }

    const interval = window.setInterval(runSilentSync, AUTO_SYNC_INTERVAL_MS);
    window.addEventListener("online", runSilentSync);

    return () => {
      if (startupTimer !== undefined) {
        window.clearTimeout(startupTimer);
      }
      window.clearInterval(interval);
      window.removeEventListener("online", runSilentSync);
    };
  }, [isAnyCloudConnected, isAutoPaused, syncCloud]);

  // Auto-dismiss transient info toast
  useEffect(() => {
    if (!toastText) return;
    const timer = window.setTimeout(clearToast, 3400);
    return () => window.clearTimeout(timer);
  }, [toastText, clearToast]);

  // Auto-dismiss Undo Todo toast after 6s
  useEffect(() => {
    if (!deletedTodoUndo) return;
    const timer = window.setTimeout(dismissUndoTodo, 6000);
    return () => window.clearTimeout(timer);
  }, [deletedTodoUndo, dismissUndoTodo]);

  return (
    <div className="dashboard-canvas">
      {isSafeWallpaperUrl(wallpaperPreviewUrl) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: toSafeCssBackgroundUrl(wallpaperPreviewUrl) }}
        />
      )}
      <div aria-hidden="true" className="wallpaper-dim-layer" />

      <TopBar />
      <BentoBoard />
      <ThemeStudio />
      <ShortcutsModal />

      {/* Undo Toast for deleted To-Do */}
      {deletedTodoUndo && (
        <div
          role="status"
          aria-live="polite"
          className="glass-surface animate-toast-in fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 px-4 py-2.5 text-xs"
        >
          <span className="text-[var(--ink)]">
            Removed <strong className="font-medium">“{deletedTodoUndo.item.title}”</strong>
          </span>
          <button
            type="button"
            onClick={undoDeleteTodo}
            className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-ink)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={dismissUndoTodo}
            className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Dismiss undo notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* General Toast */}
      {!deletedTodoUndo && toastText && (
        <div
          role="status"
          aria-live="polite"
          className="glass-surface animate-toast-in fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 px-4 py-2 text-xs text-[var(--ink)]"
        >
          <span>{toastText}</span>
          <button
            type="button"
            onClick={clearToast}
            className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
