import {
  AppWindow,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  Globe,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  isTauriRuntime,
  pickShortcutTarget,
  type PickedShortcutTarget,
} from "../../services/ipc";
import { useThemeStore } from "../../stores/useThemeStore";
import type { ShortcutIconId } from "../../types";
import { APP_SHORTCUT_PRESETS, AppShortcutIcon } from "./AppShortcutIcon";

type AddMode = "presets" | "app-folder" | "website";

interface QuickPresetItem {
  label: string;
  target: string;
  icon: ShortcutIconId;
}

const POPULAR_PRESETS: QuickPresetItem[] = [
  { label: "File Explorer", target: "home", icon: "explorer" },
  { label: "Downloads", target: "downloads", icon: "explorer" },
  { label: "Documents", target: "documents", icon: "explorer" },
  { label: "Desktop", target: "desktop", icon: "explorer" },
  { label: "Terminal", target: "terminal", icon: "terminal" },
  { label: "VS Code", target: "code", icon: "vscode" },
  { label: "Gmail", target: "https://mail.google.com", icon: "mail" },
  {
    label: "Outlook",
    target: "https://outlook.office.com/mail",
    icon: "mail",
  },
  {
    label: "Calendar",
    target: "https://calendar.google.com",
    icon: "calendar",
  },
  { label: "Spotify", target: "https://open.spotify.com", icon: "spotify" },
  { label: "Notion", target: "https://www.notion.so", icon: "notion" },
  { label: "YouTube", target: "https://www.youtube.com", icon: "browser" },
];

const APP_EXTENSIONS = new Set([
  "exe",
  "app",
  "lnk",
  "desktop",
  "appimage",
]);

function formatFriendlyTarget(rawTarget: string): string {
  const trimmed = rawTarget.trim();
  const lower = trimmed.toLowerCase();

  if (lower === "home") return "Folder · Home";
  if (lower === "downloads") return "Folder · Downloads";
  if (lower === "documents") return "Folder · Documents";
  if (lower === "desktop") return "Folder · Desktop";
  if (lower === "terminal") return "App · Terminal";
  if (lower === "code") return "App · VS Code";

  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const url = new URL(trimmed);
      const host = url.hostname.replace(/^www\./i, "");
      return host ? `Website · ${host}` : `Website · ${trimmed}`;
    } catch {
      return `Website · ${trimmed}`;
    }
  }

  if (trimmed.includes("\\") || trimmed.includes("/")) {
    const cleaned = trimmed.replace(/[\\/]+$/, "");
    const parts = cleaned.split(/[\\/]/).filter(Boolean);
    const base = parts[parts.length - 1] ?? trimmed;
    const dotIdx = base.lastIndexOf(".");
    const ext = dotIdx >= 0 ? base.slice(dotIdx + 1).toLowerCase() : "";
    if (ext && APP_EXTENSIONS.has(ext)) {
      return `App · ${base}`;
    }
    return `Folder · ${base}`;
  }

  return trimmed;
}

function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function ShortcutsModal() {
  const {
    isShortcutsModalOpen,
    setShortcutsModalOpen,
    shortcuts,
    addShortcut,
    updateShortcut,
    removeShortcut,
    moveShortcut,
  } = useThemeStore();

  const [addMode, setAddMode] = useState<AddMode>("presets");

  // App / Folder picker state
  const [pickedItem, setPickedItem] = useState<PickedShortcutTarget | null>(
    null
  );
  const [pickedLabel, setPickedLabel] = useState("");
  const [pickedIcon, setPickedIcon] = useState<ShortcutIconId>("explorer");
  const [isPicking, setIsPicking] = useState(false);
  const [pickerHint, setPickerHint] = useState<string | null>(null);

  // Collapsible manual path fallback
  const [showManualPath, setShowManualPath] = useState(false);
  const [manualLabel, setManualLabel] = useState("");
  const [manualPath, setManualPath] = useState("");
  const [manualIcon, setManualIcon] = useState<ShortcutIconId>("explorer");

  // Website tab state
  const [siteName, setSiteName] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [siteIcon, setSiteIcon] = useState<ShortcutIconId>("browser");

  useEffect(() => {
    if (!isShortcutsModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setShortcutsModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isShortcutsModalOpen, setShortcutsModalOpen]);

  if (!isShortcutsModalOpen || typeof document === "undefined") {
    return null;
  }

  const isDockFull = shortcuts.length >= 6;

  const isTargetAlreadyAdded = (target: string) => {
    const normalized = target.trim().toLowerCase();
    return shortcuts.some((s) => s.target.trim().toLowerCase() === normalized);
  };

  const handleAddPreset = (preset: QuickPresetItem) => {
    if (isDockFull || isTargetAlreadyAdded(preset.target)) return;
    addShortcut({
      label: preset.label,
      target: preset.target,
      icon: preset.icon,
    });
  };

  const handlePickNative = async (kind: "app" | "folder") => {
    if (isDockFull || isPicking) return;
    setPickerHint(null);

    if (!isTauriRuntime()) {
      setPickerHint("Native file picker works in the installed desktop app.");
      return;
    }

    setIsPicking(true);
    try {
      const picked = await pickShortcutTarget(kind);
      if (picked) {
        setPickedItem(picked);
        setPickedLabel(picked.label);
        setPickedIcon(picked.icon);
        setShowManualPath(false);
      }
    } catch (err: unknown) {
      setPickerHint(
        err instanceof Error ? err.message : "Could not open file picker."
      );
    } finally {
      setIsPicking(false);
    }
  };

  const handleCommitPicked = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!pickedItem || isDockFull || !pickedLabel.trim()) return;
    addShortcut({
      label: pickedLabel.trim(),
      target: pickedItem.target,
      icon: pickedIcon,
    });
    setPickedItem(null);
    setPickedLabel("");
    setPickerHint(null);
  };

  const handleAddManualPath = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isDockFull || !manualLabel.trim() || !manualPath.trim()) return;
    addShortcut({
      label: manualLabel.trim(),
      target: manualPath.trim(),
      icon: manualIcon,
    });
    setManualLabel("");
    setManualPath("");
    setShowManualPath(false);
  };

  const handleAddWebsite = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = siteName.trim();
    const normalizedUrl = normalizeWebsiteUrl(siteUrl);
    if (isDockFull || !trimmedName || !normalizedUrl) return;
    addShortcut({
      label: trimmedName,
      target: normalizedUrl,
      icon: siteIcon,
    });
    setSiteName("");
    setSiteUrl("");
  };

  const renderIconPicker = (
    selected: ShortcutIconId,
    onSelect: (icon: ShortcutIconId) => void
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {APP_SHORTCUT_PRESETS.map((preset) => {
        const active = selected === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset.id)}
            aria-pressed={active}
            aria-label={preset.label}
            title={preset.label}
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              active
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)]"
            }`}
          >
            <AppShortcutIcon icon={preset.id} className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Manage App Shortcuts"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          setShortcutsModalOpen(false);
        }
      }}
    >
      <div className="glass-surface flex max-h-[88vh] w-full max-w-[460px] flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl leading-none text-[var(--ink)]">
              App Shortcuts Dock
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              Pin up to 6 quick launchers (Alt+1 to Alt+6).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="Close shortcuts dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="subtle-scroll min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Top Section: Active Dock */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Active Dock ({shortcuts.length}/6)
              </h3>
            </div>

            {shortcuts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/60 px-3.5 py-4 text-center text-xs text-[var(--ink-muted)]">
                No shortcuts pinned yet. Add one from below.
              </div>
            ) : (
              <div className="space-y-1.5">
                {shortcuts.map((sc, idx) => (
                  <div
                    key={sc.id}
                    className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-2"
                  >
                    <span className="font-mono-tabular shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface-hover)]/60 px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                      Alt+{idx + 1}
                    </span>

                    <AppShortcutIcon
                      icon={sc.icon}
                      className="h-4 w-4 shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={sc.label}
                        onChange={(e) =>
                          updateShortcut(sc.id, { label: e.target.value })
                        }
                        aria-label={`Label for shortcut ${idx + 1}`}
                        className="w-full rounded bg-transparent px-1 py-0.5 text-xs font-medium text-[var(--ink)] transition-colors focus:bg-[var(--surface-hover)]/60 focus:outline-none"
                      />
                      <p
                        className="truncate px-1 text-[10.5px] text-[var(--ink-muted)]"
                        title={sc.target}
                      >
                        {formatFriendlyTarget(sc.target)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveShortcut(sc.id, -1)}
                        className="rounded p-1 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                        aria-label="Move shortcut up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === shortcuts.length - 1}
                        onClick={() => moveShortcut(sc.id, 1)}
                        className="rounded p-1 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
                        aria-label="Move shortcut down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeShortcut(sc.id)}
                        className="rounded p-1 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] cursor-pointer"
                        aria-label={`Remove ${sc.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bottom Section: Add to Dock */}
          <section className="space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Add to Dock
              </h3>
            </div>

            {isDockFull && (
              <p className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[11.5px] text-[var(--ink-muted)]">
                Dock full (6/6). Remove one above to add another.
              </p>
            )}

            {/* Mode Pills */}
            <div
              role="tablist"
              aria-label="Shortcut source"
              className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1"
            >
              {(
                [
                  { id: "presets", label: "Presets" },
                  { id: "app-folder", label: "App / Folder" },
                  { id: "website", label: "Website" },
                ] as const
              ).map((tab) => {
                const active = addMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setAddMode(tab.id)}
                    className={`rounded-lg py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Mode 1: Presets */}
            {addMode === "presets" && (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {POPULAR_PRESETS.map((preset) => {
                  const alreadyAdded = isTargetAlreadyAdded(preset.target);
                  const disabled = alreadyAdded || isDockFull;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleAddPreset(preset)}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                        alreadyAdded
                          ? "border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 text-[var(--ink-secondary)] cursor-default"
                          : isDockFull
                            ? "border-[var(--border)] bg-[var(--surface-subtle)] opacity-45 cursor-not-allowed"
                            : "border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] cursor-pointer"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <AppShortcutIcon
                          icon={preset.icon}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span className="truncate text-[11.5px] font-medium text-[var(--ink)]">
                          {preset.label}
                        </span>
                      </div>
                      {alreadyAdded ? (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          aria-label="Added"
                        />
                      ) : (
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Mode 2: App / Folder */}
            {addMode === "app-folder" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isDockFull || isPicking}
                    onClick={() => void handlePickNative("app")}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-3 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <AppWindow className="h-4 w-4 text-[var(--accent)]" />
                    <span className="text-xs font-medium text-[var(--ink)]">
                      Choose App (.exe)
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isDockFull || isPicking}
                    onClick={() => void handlePickNative("folder")}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-3 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--surface-hover)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <FolderOpen className="h-4 w-4 text-[var(--accent)]" />
                    <span className="text-xs font-medium text-[var(--ink)]">
                      Choose Folder
                    </span>
                  </button>
                </div>

                {pickerHint && (
                  <p className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--ink-secondary)]">
                    {pickerHint}
                  </p>
                )}

                {pickedItem && (
                  <form
                    onSubmit={handleCommitPicked}
                    className="space-y-2.5 rounded-xl border border-[var(--accent)]/35 bg-[var(--surface-subtle)] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                          Selected target
                        </p>
                        <p
                          className="font-mono-tabular mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]"
                          title={pickedItem.target}
                        >
                          {pickedItem.target}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPickedItem(null)}
                        aria-label="Clear selected target"
                        className="rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={pickedLabel}
                      onChange={(e) => setPickedLabel(e.target.value)}
                      placeholder="Shortcut name"
                      aria-label="Shortcut name"
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />

                    {renderIconPicker(pickedIcon, setPickedIcon)}

                    <button
                      type="submit"
                      disabled={isDockFull || !pickedLabel.trim()}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add to Dock</span>
                    </button>
                  </form>
                )}

                {/* Collapsible manual path fallback */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowManualPath((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] cursor-pointer"
                  >
                    <span>Or enter path manually</span>
                    {showManualPath ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>

                  {showManualPath && (
                    <form
                      onSubmit={handleAddManualPath}
                      className="mt-2 space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
                    >
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Name (e.g. Projects)"
                          value={manualLabel}
                          onChange={(e) => setManualLabel(e.target.value)}
                          disabled={isDockFull}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Absolute path"
                          value={manualPath}
                          onChange={(e) => setManualPath(e.target.value)}
                          disabled={isDockFull}
                          className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      </div>

                      {renderIconPicker(manualIcon, setManualIcon)}

                      <button
                        type="submit"
                        disabled={
                          isDockFull ||
                          !manualLabel.trim() ||
                          !manualPath.trim()
                        }
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add to Dock</span>
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* Mode 3: Website */}
            {addMode === "website" && (
              <form
                onSubmit={handleAddWebsite}
                className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Site name (e.g. GitHub)"
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    disabled={isDockFull}
                    aria-label="Site name"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Website URL (e.g. github.com)"
                    value={siteUrl}
                    onChange={(e) => setSiteUrl(e.target.value)}
                    disabled={isDockFull}
                    aria-label="Website URL"
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                {renderIconPicker(siteIcon, setSiteIcon)}

                <button
                  type="submit"
                  disabled={isDockFull || !siteName.trim() || !siteUrl.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Add Website</span>
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}
