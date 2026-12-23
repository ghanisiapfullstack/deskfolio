import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  CloudRain,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { GoogleLogo, OutlookLogo } from "../common/ProviderIcons";
import {
  getLocalDateYmd,
  getTodayPomodoroCount,
  isTauriRuntime,
  launchShortcut,
  logPomodoroSession,
} from "../../services/ipc";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import { useRuntimeStore } from "../../stores/useRuntimeStore";
import { useThemeStore } from "../../stores/useThemeStore";
import type { CloudProvider, HubTabId, MailPreview } from "../../types";

type ProviderFilter = "all" | "google" | "outlook";
type ReadFilter = "all" | "unread";
type PomodoroPreset = "25/5" | "50/10";
type PomodoroPhase = "focus" | "break";
type AmbientKind = "rain" | "brown";

interface AmbientEngine {
  context: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const PRESET_SECONDS: Record<PomodoroPreset, { focus: number; break: number }> =
  {
    "25/5": { focus: 25 * 60, break: 5 * 60 },
    "50/10": { focus: 50 * 60, break: 10 * 60 },
  };

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

function buildNoiseBuffer(
  context: AudioContext,
  kind: AmbientKind
): AudioBuffer {
  const durationSec = 3;
  const length = context.sampleRate * durationSec;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === "rain") {
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.45;
    }
  } else {
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = Math.max(-1, Math.min(1, lastOut * 3.2));
    }
  }

  return buffer;
}

export function HubWidget() {
  const {
    gmail,
    todos,
    cloudStatus,
    isSyncingCloud,
    systemMetrics,
    refreshSystemMetrics,
    refreshPomodoroDatesForMonth,
    addTodo,
    toggleTodo,
    connectCloud,
    syncCloud,
    showToast,
  } = useDashboardDataStore();

  const {
    hubTabs,
    isWallpaperMode,
    googleClientId,
    outlookClientId,
    setGoogleClientId,
    setOutlookClientId,
    openThemeStudioToSection,
  } = useThemeStore();
  const isAutoPaused = useRuntimeStore((s) => s.isAutoPaused);

  const enabledTabs = useMemo<HubTabId[]>(
    () => (hubTabs.length > 0 ? hubTabs : ["inbox"]),
    [hubTabs]
  );

  const [activeTab, setActiveTab] = useState<HubTabId>(enabledTabs[0]);
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>("all");
  const [readFilter, setReadFilter] = useState<ReadFilter>("all");
  const [isManualPrivacyVeil, setIsManualPrivacyVeil] = useState<boolean>(false);
  const [selectedFocusTaskId, setSelectedFocusTaskId] = useState<string>("");
  const [setupProvider, setSetupProvider] = useState<CloudProvider | null>(null);
  const [connectingProvider, setConnectingProvider] =
    useState<CloudProvider | null>(null);
  const [includeMailOnConnect, setIncludeMailOnConnect] = useState<boolean>(true);

  const effectiveTab: HubTabId = enabledTabs.includes(activeTab)
    ? activeTab
    : enabledTabs[0];

  useEffect(() => {
    if (!enabledTabs.includes(activeTab)) {
      setActiveTab(enabledTabs[0]);
    }
  }, [activeTab, enabledTabs]);

  // --- Focus (Pomodoro) state ---
  const [preset, setPreset] = useState<PomodoroPreset>("25/5");
  const [phase, setPhase] = useState<PomodoroPhase>("focus");
  const [remainingSec, setRemainingSec] = useState<number>(
    PRESET_SECONDS["25/5"].focus
  );
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [todaySessions, setTodaySessions] = useState<number>(0);

  // --- Web Audio API ambient state ---
  const [ambientKind, setAmbientKind] = useState<AmbientKind>("rain");
  const [isAmbientPlaying, setIsAmbientPlaying] = useState<boolean>(false);
  const [ambientVolume, setAmbientVolume] = useState<number>(0.35);
  const engineRef = useRef<AmbientEngine | null>(null);

  const stopAmbientEngine = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engineRef.current = null;
    try {
      engine.source.stop();
      engine.source.disconnect();
      engine.gain.disconnect();
    } catch {
      // Node may already be stopped
    }
    void engine.context.close().catch(() => {
      // Ignore close errors on already-closed contexts
    });
  }, []);

  const startAmbientEngine = useCallback(
    (kind: AmbientKind, volume: number): boolean => {
      stopAmbientEngine();
      const context = createAudioContext();
      if (!context) return false;

      const source = context.createBufferSource();
      source.buffer = buildNoiseBuffer(context, kind);
      source.loop = true;

      const gain = context.createGain();
      // Keep ambient comfortable and calm at max slider
      gain.gain.value = volume * 0.35;

      if (kind === "rain") {
        const highpass = context.createBiquadFilter();
        highpass.type = "highpass";
        highpass.frequency.value = 520;

        const lowpass = context.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.value = 2600;

        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(gain);
      } else {
        const lowpass = context.createBiquadFilter();
        lowpass.type = "lowpass";
        lowpass.frequency.value = 360;

        source.connect(lowpass);
        lowpass.connect(gain);
      }

      gain.connect(context.destination);
      source.start();

      engineRef.current = { context, source, gain };
      return true;
    },
    [stopAmbientEngine]
  );

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      stopAmbientEngine();
    };
  }, [stopAmbientEngine]);

  // Smooth live volume updates
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.gain.gain.setTargetAtTime(
      ambientVolume * 0.35,
      engine.context.currentTime,
      0.04
    );
  }, [ambientVolume]);

  // Hydrate today's completed focus sessions on mount
  useEffect(() => {
    let active = true;
    void getTodayPomodoroCount()
      .then((count) => {
        if (active) setTodaySessions(count);
      })
      .catch(() => {
        // Ignore if session count cannot be read
      });
    return () => {
      active = false;
    };
  }, []);

  // Pomodoro tick
  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      setRemainingSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning]);

  // Handle phase completion and persist focus session log
  useEffect(() => {
    if (!isRunning || remainingSec > 0) return;

    if (phase === "focus") {
      const focusMinutes = Math.round(PRESET_SECONDS[preset].focus / 60);
      void logPomodoroSession(focusMinutes)
        .then((count) => {
          setTodaySessions(count);
          void refreshPomodoroDatesForMonth(getLocalDateYmd().slice(0, 7));
        })
        .catch(() => {
          // Ignore persistence failure
        });
    }

    const nextPhase: PomodoroPhase = phase === "focus" ? "break" : "focus";
    setPhase(nextPhase);
    setIsRunning(false);
    setRemainingSec(PRESET_SECONDS[preset][nextPhase]);
  }, [isRunning, remainingSec, phase, preset, refreshPomodoroDatesForMonth]);

  // System HUD polling (ONLY when System tab is active, visible, and not Smart Auto-Paused)
  useEffect(() => {
    if (effectiveTab !== "system" || isAutoPaused) return;

    const pollIfVisible = () => {
      if (!document.hidden && !isAutoPaused) {
        void refreshSystemMetrics();
      }
    };

    pollIfVisible();
    const interval = window.setInterval(pollIfVisible, 2500);
    document.addEventListener("visibilitychange", pollIfVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pollIfVisible);
    };
  }, [effectiveTab, isAutoPaused, refreshSystemMetrics]);

  const handleSelectPreset = (nextPreset: PomodoroPreset) => {
    setPreset(nextPreset);
    setPhase("focus");
    setIsRunning(false);
    setRemainingSec(PRESET_SECONDS[nextPreset].focus);
  };

  const handleSelectPhase = (nextPhase: PomodoroPhase) => {
    setPhase(nextPhase);
    setIsRunning(false);
    setRemainingSec(PRESET_SECONDS[preset][nextPhase]);
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    setRemainingSec(PRESET_SECONDS[preset][phase]);
  };

  const handleToggleAmbient = () => {
    if (isAmbientPlaying) {
      stopAmbientEngine();
      setIsAmbientPlaying(false);
    } else {
      const started = startAmbientEngine(ambientKind, ambientVolume);
      setIsAmbientPlaying(started);
    }
  };

  const handleSelectAmbientKind = (nextKind: AmbientKind) => {
    setAmbientKind(nextKind);
    if (isAmbientPlaying) {
      const started = startAmbientEngine(nextKind, ambientVolume);
      setIsAmbientPlaying(started);
    }
  };

  const totalPhaseSec = PRESET_SECONDS[preset][phase];
  const timerProgress = clampRatio(1 - remainingSec / totalPhaseSec);

  const cpuRatio = clampRatio(systemMetrics.cpuPercent / 100);
  const ramRatio = clampRatio(
    systemMetrics.ramUsedGb / Math.max(0.1, systemMetrics.ramTotalGb)
  );
  const storageRatio = clampRatio(
    systemMetrics.storageUsedGb / Math.max(1, systemMetrics.storageTotalGb)
  );

  const openTodos = useMemo(
    () => todos.filter((item) => !item.isDone),
    [todos]
  );

  const activeFocusTask = useMemo(
    () => openTodos.find((item) => item.id === selectedFocusTaskId) ?? null,
    [openTodos, selectedFocusTaskId]
  );

  const isAnyCloudConnected =
    cloudStatus.googleConnected || cloudStatus.outlookConnected;

  const hasGoogleMail = gmail.some((item) => item.provider === "google");
  const hasOutlookMail = gmail.some((item) => item.provider === "outlook");
  const hasBothProviders = hasGoogleMail && hasOutlookMail;
  const showProviderBadge =
    (cloudStatus.googleConnected && cloudStatus.outlookConnected) ||
    hasBothProviders;

  const effectiveFilter: ProviderFilter = hasBothProviders
    ? providerFilter
    : "all";

  const providerFilteredMail = useMemo(() => {
    if (effectiveFilter === "all") return gmail;
    return gmail.filter((item) => item.provider === effectiveFilter);
  }, [gmail, effectiveFilter]);

  const scopedUnreadCount = useMemo(
    () => providerFilteredMail.filter((item) => item.isUnread).length,
    [providerFilteredMail]
  );

  const filteredMail = useMemo(() => {
    if (readFilter === "unread") {
      return providerFilteredMail.filter((item) => item.isUnread);
    }
    return providerFilteredMail;
  }, [providerFilteredMail, readFilter]);

  const unreadCount = isAnyCloudConnected
    ? gmail.filter((item) => item.isUnread).length
    : 0;
  const isPrivacyVeiled = isWallpaperMode || isManualPrivacyVeil;

  const handleProviderSignInClick = (provider: CloudProvider) => {
    if (isWallpaperMode || isSyncingCloud) return;
    if (!isTauriRuntime()) {
      setConnectingProvider(provider);
      void connectCloud(provider, "", true).finally(() =>
        setConnectingProvider(null)
      );
      return;
    }
    const hasBuiltin =
      provider === "google"
        ? Boolean(cloudStatus.googleBuiltinConfigured)
        : Boolean(cloudStatus.outlookBuiltinConfigured);
    const savedClientId = (
      provider === "google" ? googleClientId : outlookClientId
    ).trim();
    if (savedClientId || hasBuiltin) {
      setConnectingProvider(provider);
      void connectCloud(provider, savedClientId, true).finally(() =>
        setConnectingProvider(null)
      );
      return;
    }
    setIncludeMailOnConnect(true);
    setSetupProvider(provider);
  };

  const handleInlineSetupSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!setupProvider || isSyncingCloud) return;
    const rawId =
      setupProvider === "google" ? googleClientId : outlookClientId;
    const trimmedId = rawId.trim();
    if (!trimmedId) return;

    await connectCloud(setupProvider, trimmedId, includeMailOnConnect);
    const updatedStatus = useDashboardDataStore.getState().cloudStatus;
    const succeeded =
      setupProvider === "google"
        ? updatedStatus.googleConnected
        : updatedStatus.outlookConnected;
    if (succeeded) {
      setSetupProvider(null);
    }
  };

  const handleOpenMail = (mail: MailPreview) => {
    if (!mail.webLink || !mail.webLink.startsWith("https://")) return;
    void launchShortcut({
      id: mail.id,
      label: mail.subject,
      icon: "mail",
      target: mail.webLink,
    })
      .then((msg) => {
        if (!isTauriRuntime()) {
          showToast(msg);
        }
      })
      .catch((err: unknown) => {
        showToast(
          err instanceof Error ? err.message : "Could not open message."
        );
      });
  };

  const handleSaveMailAsTask = (mail: MailPreview) => {
    addTodo(`Reply: ${mail.subject}`, "Work", "Today");
    showToast("Added email to To-Do list.");
  };

  const handleCompleteFocusTask = () => {
    if (!activeFocusTask) return;
    toggleTodo(activeFocusTask.id);
    setSelectedFocusTaskId("");
    showToast(`Completed "${activeFocusTask.title}".`);
  };

  const connectedProvidersLabel = useMemo(() => {
    const names: string[] = [];
    if (cloudStatus.googleConnected) names.push("Google");
    if (cloudStatus.outlookConnected) names.push("Outlook");
    if (names.length === 0) {
      return "Offline preview · Connect accounts in Theme Studio";
    }
    const base = `Connected · ${names.join(" & ")}`;
    if (isSyncingCloud) {
      return `${base} · Syncing...`;
    }
    if (cloudStatus.lastSyncedAt) {
      const parsed = new Date(cloudStatus.lastSyncedAt);
      if (!Number.isNaN(parsed.getTime())) {
        const hhmm = `${String(parsed.getHours()).padStart(2, "0")}:${String(
          parsed.getMinutes()
        ).padStart(2, "0")}`;
        return `${base} · Synced ${hhmm}`;
      }
    }
    return base;
  }, [
    cloudStatus.googleConnected,
    cloudStatus.outlookConnected,
    cloudStatus.lastSyncedAt,
    isSyncingCloud,
  ]);

  const allTabDefinitions = [
    { id: "inbox" as const, label: "Inbox", icon: Mail, badge: unreadCount },
    { id: "focus" as const, label: "Focus", icon: Timer, badge: 0 },
    { id: "system" as const, label: "System", icon: Activity, badge: 0 },
  ];
  const visibleTabs = allTabDefinitions.filter((tab) =>
    enabledTabs.includes(tab.id)
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Modular Editorial Tab Switcher (hidden when only 1 module is active) */}
      {visibleTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Utility Hub"
          className={`grid shrink-0 border-b border-[var(--border)] px-2 pt-2 ${
            visibleTabs.length === 2 ? "grid-cols-2" : "grid-cols-3"
          }`}
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isSelected = effectiveTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 pb-2 pt-1 text-[11px] font-medium tracking-[0.04em] transition-colors cursor-pointer ${
                  isSelected
                    ? "text-[var(--ink)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-secondary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="font-mono-tabular rounded-full bg-[var(--accent-soft)] px-1.5 py-0 text-[9.5px] font-semibold text-[var(--accent)]">
                    {tab.badge}
                  </span>
                )}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Tab Panels */}
      <div className="subtle-scroll min-h-0 flex-1 overflow-y-auto px-3.5 py-3">
        {/* INBOX TAB */}
        {effectiveTab === "inbox" && (
          <div className="flex h-full min-h-0 flex-col justify-between gap-2.5">
            {!isAnyCloudConnected ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-2 py-4">
                {setupProvider ? (
                  <form
                    onSubmit={handleInlineSetupSubmit}
                    className="w-full max-w-[260px] space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/10">
                          {setupProvider === "google" ? (
                            <GoogleLogo className="h-3.5 w-3.5" />
                          ) : (
                            <OutlookLogo className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="text-xs font-semibold text-[var(--ink)]">
                          {setupProvider === "google"
                            ? "Continue with Google"
                            : "Continue with Outlook"}
                        </span>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={
                        setupProvider === "google"
                          ? googleClientId
                          : outlookClientId
                      }
                      onChange={(e) => {
                        if (setupProvider === "google") {
                          setGoogleClientId(e.target.value);
                        } else {
                          setOutlookClientId(e.target.value);
                        }
                      }}
                      placeholder={
                        setupProvider === "google"
                          ? "Google OAuth Client ID"
                          : "Microsoft App Client ID"
                      }
                      aria-label="OAuth Client ID"
                      autoFocus
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />

                    <label className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeMailOnConnect}
                        onChange={(e) =>
                          setIncludeMailOnConnect(e.target.checked)
                        }
                        className="h-3.5 w-3.5 rounded accent-[var(--accent)] cursor-pointer"
                      />
                      <span>Include inbox messages</span>
                    </label>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSetupProvider(null)}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        <span>Back</span>
                      </button>
                      <button
                        type="submit"
                        disabled={
                          isSyncingCloud ||
                          !(setupProvider === "google"
                            ? googleClientId.trim()
                            : outlookClientId.trim())
                        }
                        className="flex-1 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {isSyncingCloud ? "Signing in..." : "Continue to Sign In"}
                      </button>
                    </div>

                    <p className="text-[10px] leading-snug text-[var(--ink-muted)]">
                      Local-only OAuth (your Client ID stays on this PC).
                    </p>
                  </form>
                ) : (
                  <div className="flex w-full max-w-[272px] flex-col items-center text-center">
                    {/* Paired SaaS brand emblem */}
                    <div className="mb-3 inline-flex items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 shadow-xs">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                        <GoogleLogo className="h-3.5 w-3.5" />
                      </span>
                      <span className="h-3 w-px bg-[var(--border-strong)]" />
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                        <OutlookLogo className="h-3.5 w-3.5" />
                      </span>
                    </div>

                    <h3 className="font-display text-[17px] leading-tight text-[var(--ink)]">
                      Connect your inbox
                    </h3>
                    <p className="mt-1 max-w-[230px] text-[11px] leading-relaxed text-[var(--ink-muted)]">
                      Sync unread mail and your 5-week schedule directly on this
                      PC.
                    </p>

                    {!isWallpaperMode ? (
                      <>
                        <div className="mt-4 flex w-full flex-col gap-2">
                          <button
                            type="button"
                            disabled={isSyncingCloud}
                            onClick={() => handleProviderSignInClick("google")}
                            className="group flex w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2.5 text-left shadow-xs transition-transform duration-150 hover:-translate-y-[1px] hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] active:translate-y-0 disabled:translate-y-0 disabled:opacity-55 cursor-pointer"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                                <GoogleLogo className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[12px] font-semibold leading-tight text-[var(--ink)]">
                                  {connectingProvider === "google"
                                    ? "Waiting for Google..."
                                    : "Continue with Google"}
                                </div>
                                <div className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
                                  Gmail · Google Calendar
                                </div>
                              </div>
                            </div>
                            {connectingProvider === "google" ? (
                              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent)]" />
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isSyncingCloud}
                            onClick={() => handleProviderSignInClick("outlook")}
                            className="group flex w-full items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/80 px-3 py-2 text-left transition-transform duration-150 hover:-translate-y-[1px] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] active:translate-y-0 disabled:translate-y-0 disabled:opacity-55 cursor-pointer"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs ring-1 ring-black/8">
                                <OutlookLogo className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <div className="truncate text-[12px] font-medium leading-tight text-[var(--ink)]">
                                  {connectingProvider === "outlook"
                                    ? "Waiting for Outlook..."
                                    : "Continue with Outlook"}
                                </div>
                                <div className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
                                  Mail · Outlook Calendar
                                </div>
                              </div>
                            </div>
                            {connectingProvider === "outlook" ? (
                              <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                            )}
                          </button>
                        </div>

                        <div className="mt-3.5 flex flex-col items-center gap-1">
                          <span className="inline-flex items-center gap-1 text-[10px] text-[var(--ink-muted)]">
                            <Lock className="h-2.5 w-2.5 shrink-0" />
                            <span>Read-only · Tokens encrypted locally</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => openThemeStudioToSection("accounts")}
                            className="text-[10.5px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent)] cursor-pointer"
                          >
                            Account settings
                          </button>
                        </div>
                      </>
                    ) : (
                      <p className="mt-3 text-[10.5px] text-[var(--ink-muted)]">
                        Exit Wallpaper Mode to sign in.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="flex min-h-0 flex-1 flex-col gap-2.5">
                  {/* Compact Inbox Utility Strip */}
                  <div className="flex shrink-0 items-center justify-between gap-2">
                    {hasBothProviders ? (
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <div
                          role="group"
                          aria-label="Filter inbox by provider"
                          className="flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
                        >
                          {(
                            [
                              { id: "all", label: "All" },
                              { id: "google", label: "Gmail" },
                              { id: "outlook", label: "Outlook" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={effectiveFilter === opt.id}
                              onClick={() => setProviderFilter(opt.id)}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                                effectiveFilter === opt.id
                                  ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          aria-pressed={readFilter === "unread"}
                          onClick={() =>
                            setReadFilter((prev) =>
                              prev === "unread" ? "all" : "unread"
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                            readFilter === "unread"
                              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          <span>Unread</span>
                          {scopedUnreadCount > 0 && (
                            <span className="font-mono-tabular">
                              {scopedUnreadCount}
                            </span>
                          )}
                        </button>
                      </div>
                    ) : (
                      <div
                        role="group"
                        aria-label="Filter inbox messages"
                        className="flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={readFilter === "all"}
                          onClick={() => setReadFilter("all")}
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                            readFilter === "all"
                              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          All
                        </button>
                        <button
                          type="button"
                          aria-pressed={readFilter === "unread"}
                          onClick={() => setReadFilter("unread")}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                            readFilter === "unread"
                              ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                          }`}
                        >
                          <span>Unread</span>
                          {scopedUnreadCount > 0 && (
                            <span className="font-mono-tabular opacity-90">
                              · {scopedUnreadCount}
                            </span>
                          )}
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isWallpaperMode}
                        onClick={() => setIsManualPrivacyVeil((v) => !v)}
                        aria-pressed={isPrivacyVeiled}
                        aria-label={
                          isPrivacyVeiled
                            ? "Disable inbox privacy veil"
                            : "Enable inbox privacy veil"
                        }
                        title={
                          isWallpaperMode
                            ? "Hidden automatically in Wallpaper Mode"
                            : isManualPrivacyVeil
                              ? "Reveal inbox"
                              : "Hide inbox contents"
                        }
                        className={`flex h-6 w-6 items-center justify-center rounded-lg border transition-colors ${
                          isPrivacyVeiled
                            ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                        } ${isWallpaperMode ? "cursor-default opacity-75" : "cursor-pointer"}`}
                      >
                        {isPrivacyVeiled ? (
                          <EyeOff className="h-3 w-3" />
                        ) : (
                          <Eye className="h-3 w-3" />
                        )}
                      </button>

                      {!isWallpaperMode && (
                        <button
                          type="button"
                          disabled={isSyncingCloud}
                          onClick={() =>
                            void syncCloud(
                              "all",
                              googleClientId,
                              outlookClientId
                            )
                          }
                          aria-label="Sync cloud inbox and schedule"
                          title="Sync now"
                          className="flex h-6 w-6 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${isSyncingCloud ? "animate-spin" : ""}`}
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Privacy Veil or Email List */}
                  {isPrivacyVeiled ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/70 px-4 py-6 text-center">
                      <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)]">
                        <EyeOff className="h-3.5 w-3.5" />
                      </div>
                      <p className="text-xs font-medium text-[var(--ink)]">
                        {unreadCount} unread{" "}
                        {unreadCount === 1 ? "message" : "messages"} · Hidden in
                        privacy mode
                      </p>
                      {isWallpaperMode ? (
                        <p className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                          Automatic in Wallpaper Mode
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsManualPrivacyVeil(false)}
                          className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          <span>Reveal</span>
                        </button>
                      )}
                    </div>
                  ) : filteredMail.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center">
                      {readFilter === "unread" ? (
                        <>
                          <p className="text-xs font-medium text-[var(--ink-secondary)]">
                            All caught up · No unread messages
                          </p>
                          <button
                            type="button"
                            onClick={() => setReadFilter("all")}
                            className="mt-2 text-[11px] font-medium text-[var(--accent)] transition-opacity hover:opacity-80 cursor-pointer"
                          >
                            Show all
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-[var(--ink-secondary)]">
                            Inbox is clear
                          </p>
                          {!isWallpaperMode && (
                            <button
                              type="button"
                              disabled={isSyncingCloud}
                              onClick={() =>
                                void syncCloud(
                                  "all",
                                  googleClientId,
                                  outlookClientId
                                )
                              }
                              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${isSyncingCloud ? "animate-spin" : ""}`}
                              />
                              <span>Sync now</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <ul className="divide-y divide-[var(--rule-line)]">
                      {filteredMail.map((mail) => {
                        const hasSafeLink = Boolean(
                          mail.webLink && mail.webLink.startsWith("https://")
                        );
                        const isGoogle = mail.provider === "google";

                        return (
                          <li
                            key={mail.id}
                            className={`group relative py-2.5 first:pt-0.5 last:pb-0.5 ${
                              mail.isUnread
                                ? ""
                                : "opacity-75 transition-opacity duration-150 hover:opacity-100 focus-within:opacity-100"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                {showProviderBadge && (
                                  <span
                                    title={isGoogle ? "Gmail" : "Outlook"}
                                    aria-label={isGoogle ? "Gmail" : "Outlook"}
                                    className={`font-mono-tabular inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] font-semibold leading-none ${
                                      isGoogle
                                        ? "border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]"
                                        : "border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
                                    }`}
                                  >
                                    {isGoogle ? "G" : "O"}
                                  </span>
                                )}
                                {mail.isUnread && (
                                  <span
                                    aria-label="Unread"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"
                                  />
                                )}
                                <span
                                  className={`truncate text-[11.5px] ${
                                    mail.isUnread
                                      ? "font-semibold text-[var(--ink)]"
                                      : "font-medium text-[var(--ink-secondary)]"
                                  }`}
                                >
                                  {mail.sender}
                                </span>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                <span className="font-mono-tabular text-[10.5px] text-[var(--ink-muted)]">
                                  {mail.receivedAt}
                                </span>
                                {!isWallpaperMode && (
                                  <button
                                    type="button"
                                    onClick={() => handleSaveMailAsTask(mail)}
                                    aria-label={`Save "${mail.subject}" as task`}
                                    title="Save as task"
                                    className="flex h-5 w-5 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)] opacity-0 transition-opacity hover:border-[var(--accent)] hover:text-[var(--accent)] focus:opacity-100 group-hover:opacity-100 cursor-pointer"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {hasSafeLink ? (
                              <button
                                type="button"
                                onClick={() => handleOpenMail(mail)}
                                className="group/link mt-0.5 block w-full text-left cursor-pointer"
                              >
                                <p
                                  className={`truncate text-[12.5px] leading-snug transition-colors group-hover/link:text-[var(--accent)] ${
                                    mail.isUnread
                                      ? "font-semibold text-[var(--ink)]"
                                      : "font-normal text-[var(--ink-secondary)]"
                                  }`}
                                >
                                  {mail.subject}
                                </p>
                                <p className="mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)]">
                                  {mail.snippet}
                                </p>
                              </button>
                            ) : (
                              <div className="mt-0.5">
                                <p
                                  className={`truncate text-[12.5px] leading-snug select-text ${
                                    mail.isUnread
                                      ? "font-semibold text-[var(--ink)]"
                                      : "font-normal text-[var(--ink-secondary)]"
                                  }`}
                                >
                                  {mail.subject}
                                </p>
                                <p className="mt-0.5 truncate text-[11.5px] text-[var(--ink-muted)] select-text">
                                  {mail.snippet}
                                </p>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <p className="shrink-0 truncate border-t border-[var(--border)] pt-2 text-[10.5px] text-[var(--ink-muted)]">
                  {connectedProvidersLabel}
                </p>
              </>
            )}
          </div>
        )}

        {/* FOCUS TAB */}
        {effectiveTab === "focus" && (
          <div className="flex flex-col gap-3">
            {/* Focusing On Task Picker */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2">
              <label
                htmlFor="focus-active-task"
                className="mb-1 block text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--ink-muted)]"
              >
                Focusing on
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  id="focus-active-task"
                  value={activeFocusTask ? activeFocusTask.id : ""}
                  onChange={(e) => setSelectedFocusTaskId(e.target.value)}
                  className="min-w-0 flex-1 truncate rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11.5px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none cursor-pointer"
                >
                  <option value="">
                    {openTodos.length > 0
                      ? "Pick an open task..."
                      : "All tasks completed"}
                  </option>
                  {openTodos.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
                </select>
                {activeFocusTask && (
                  <button
                    type="button"
                    onClick={handleCompleteFocusTask}
                    aria-label={`Mark "${activeFocusTask.title}" done`}
                    title="Mark task done"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] transition-opacity hover:opacity-85 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Presets + Phase */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
                {(["25/5", "50/10"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className={`font-mono-tabular rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                      preset === p
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-[10.5px]">
                {(["focus", "break"] as const).map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => handleSelectPhase(ph)}
                    className={`rounded-full px-2 py-0.5 capitalize transition-colors cursor-pointer ${
                      phase === ph
                        ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {ph}
                  </button>
                ))}
              </div>
            </div>

            {/* Timer Readout & Controls */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-3 text-center">
              <div className="font-mono-tabular text-[34px] font-medium leading-none tracking-tight text-[var(--ink)]">
                {formatClock(remainingSec)}
              </div>

              {/* GPU scaleX progress bar */}
              <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--border)]">
                <div
                  className="h-full w-full origin-left bg-[var(--accent)] transition-transform duration-300"
                  style={{ transform: `scaleX(${timerProgress})` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsRunning((r) => !r)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1 text-[11.5px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 cursor-pointer"
                >
                  {isRunning ? (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      <span>Start</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleResetTimer}
                  aria-label="Reset Pomodoro timer"
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11.5px] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="mt-2.5 flex justify-center">
                <span className="font-mono-tabular rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10.5px] text-[var(--ink-muted)]">
                  Today: {todaySessions} focus{" "}
                  {todaySessions === 1 ? "session" : "sessions"}
                </span>
              </div>
            </div>

            {/* Ambient Sound Generator */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                  Ambient Sound
                </span>
                <button
                  type="button"
                  onClick={handleToggleAmbient}
                  aria-pressed={isAmbientPlaying}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                    isAmbientPlaying
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                  }`}
                >
                  {isAmbientPlaying ? (
                    <>
                      <Volume2 className="h-3 w-3" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3 w-3" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectAmbientKind("rain")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    ambientKind === "rain"
                      ? "border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <CloudRain className="h-3 w-3" />
                  <span>Rain</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectAmbientKind("brown")}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    ambientKind === "brown"
                      ? "border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Waves className="h-3 w-3" />
                  <span>Brown Noise</span>
                </button>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span className="text-[10.5px] text-[var(--ink-muted)]">
                  Vol
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={ambientVolume}
                  onChange={(e) => setAmbientVolume(Number(e.target.value))}
                  aria-label="Ambient sound volume"
                  className="h-1 flex-1 accent-[var(--accent)] cursor-pointer"
                />
                <span className="font-mono-tabular w-7 text-right text-[10.5px] text-[var(--ink-muted)]">
                  {Math.round(ambientVolume * 100)}%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* SYSTEM TAB */}
        {effectiveTab === "system" && (
          <div className="flex flex-col gap-3">
            {/* CPU */}
            <div>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  CPU
                </span>
                <span className="font-mono-tabular text-xs font-medium text-[var(--ink)]">
                  {systemMetrics.cpuPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300"
                  style={{ transform: `scaleX(${cpuRatio})` }}
                />
              </div>
            </div>

            {/* RAM */}
            <div>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Memory
                </span>
                <span className="font-mono-tabular text-xs font-medium text-[var(--ink)]">
                  {systemMetrics.ramUsedGb.toFixed(1)} /{" "}
                  {systemMetrics.ramTotalGb} GB
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full w-full origin-left rounded-full bg-[var(--dot-task)] transition-transform duration-300"
                  style={{ transform: `scaleX(${ramRatio})` }}
                />
              </div>
            </div>

            {/* Storage */}
            <div>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  Storage
                </span>
                <span className="font-mono-tabular text-xs font-medium text-[var(--ink)]">
                  {systemMetrics.storageUsedGb} / {systemMetrics.storageTotalGb}{" "}
                  GB
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full w-full origin-left rounded-full bg-[var(--dot-focus)] transition-transform duration-300"
                  style={{ transform: `scaleX(${storageRatio})` }}
                />
              </div>
            </div>

            {/* Network Up / Down */}
            <div className="mt-0.5 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2.5">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
                  <span>Down</span>
                </div>
                <div className="font-mono-tabular mt-0.5 text-xs font-medium text-[var(--ink)]">
                  {systemMetrics.netDownMbps.toFixed(1)} Mbps
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[10px] uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                  <ArrowUp className="h-3 w-3 text-[var(--ink-secondary)]" />
                  <span>Up</span>
                </div>
                <div className="font-mono-tabular mt-0.5 text-xs font-medium text-[var(--ink)]">
                  {systemMetrics.netUpMbps.toFixed(1)} Mbps
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
