import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Github,
  Laptop,
  Monitor,
  ShieldCheck,
  Tablet,
  Terminal,
  X,
} from "lucide-react";
import {
  RELEASES_URL,
  REPO_URL,
  WIN_EXE_DOWNLOAD_URL,
  WIN_MSI_DOWNLOAD_URL,
} from "../data/themes";
import type { AppRoute } from "./Navbar";

export interface DownloadSectionProps {
  onNavigate?: (route: AppRoute) => void;
}

const BUILD_SPECS = [
  { label: "Release", value: "v0.1.0" },
  { label: "Installer", value: "4.64 MB" },
  { label: "Core", value: "Rust + Tauri v2" },
  { label: "Runtime", value: "Zero Electron bloat" },
];

export function DownloadSection({ onNavigate }: DownloadSectionProps) {
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);

  useEffect(() => {
    const handleExternalDownload = (event: Event) => {
      const custom = event as CustomEvent<{ file?: string }>;
      setDownloadedFile(custom.detail?.file ?? "Deskfolio-0.1.0-x64-setup.exe");
    };
    window.addEventListener(
      "deskfolio:download-started",
      handleExternalDownload
    );
    return () => {
      window.removeEventListener(
        "deskfolio:download-started",
        handleExternalDownload
      );
    };
  }, []);

  return (
    <section id="download" className="py-12 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="paper-card rounded-[28px] p-6 sm:p-8 md:p-10">
          {/* Header + Honest Build Specs */}
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl sm:text-4xl md:text-[44px] leading-[1.08] tracking-[-0.02em] text-[var(--ink)]">
                Bring calm to your screen.
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
                Install Deskfolio in seconds. Local SQLite database, native OS
                WebView, and zero accounts required unless you opt into Google
                sync.
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {BUILD_SPECS.map((spec) => (
                <div
                  key={spec.label}
                  className="rounded-xl border border-[var(--border)] bg-[var(--paper-subtle)] px-3 py-2"
                >
                  <dt className="text-[10px] font-medium text-[var(--ink-muted)]">
                    {spec.label}
                  </dt>
                  <dd className="font-mono-tabular mt-0.5 text-xs font-semibold text-[var(--ink)]">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Primary Windows Card */}
          <div className="mt-7 rounded-[20px] border border-[var(--border-strong)] bg-[var(--paper-subtle)] p-5 sm:p-6">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] text-[var(--accent)]">
                  <Monitor className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-semibold tracking-tight text-[var(--ink)]">
                      Windows 10 / 11 (x64)
                    </h3>
                    <span className="font-mono-tabular rounded-full border border-[var(--sage)]/30 bg-[var(--sage-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sage)]">
                      Recommended
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
                    Direct setup installer with built-in WebView2, WorkerW
                    desktop layering, and Smart Auto-Pause enabled by default.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={WIN_EXE_DOWNLOAD_URL}
                  download="Deskfolio-0.1.0-x64-setup.exe"
                  onClick={() =>
                    setDownloadedFile("Deskfolio-0.1.0-x64-setup.exe")
                  }
                  className="tactile-btn inline-flex h-11 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] shadow-xs hover:opacity-95"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Download Installer (.exe) ·{" "}
                    <span className="font-mono-tabular">4.64 MB</span>
                  </span>
                </a>

                <a
                  href={WIN_MSI_DOWNLOAD_URL}
                  download="Deskfolio-0.1.0-x64.msi"
                  onClick={() => setDownloadedFile("Deskfolio-0.1.0-x64.msi")}
                  className="tactile-btn inline-flex h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--paper-surface)] px-4 text-xs sm:text-sm font-semibold text-[var(--ink)] hover:bg-[var(--paper-hover)]"
                >
                  <span>
                    MSI Installer ·{" "}
                    <span className="font-mono-tabular">6.59 MB</span>
                  </span>
                </a>
              </div>
            </div>

            {/* Downloading Confirmation Banner + First-Run Guide */}
            {downloadedFile && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 rounded-2xl border border-[var(--sage)]/35 bg-[var(--paper-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sage)]"
                      aria-hidden="true"
                    />
                    <div className="text-xs sm:text-sm text-[var(--ink)]">
                      <p className="m-0 font-semibold">
                        Downloading{" "}
                        <span className="font-mono-tabular text-[var(--accent)]">
                          {downloadedFile}
                        </span>
                      </p>
                      <p className="mt-1 mb-0 text-xs text-[var(--ink-secondary)]">
                        Download did not start?{" "}
                        <a
                          href={RELEASES_URL}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-[var(--ink)] underline underline-offset-2 hover:text-[var(--accent)]"
                        >
                          Open GitHub Releases
                        </a>
                        .
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDownloadedFile(null)}
                    aria-label="Dismiss download notice"
                    className="tactile-btn inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Always-Visible Beta First-Run Quick Guide */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-[var(--rule)] pt-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl bg-[var(--paper-surface)]/80 px-3.5 py-2.5 border border-[var(--border)]">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <p className="m-0 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  <strong className="font-semibold text-[var(--ink)]">
                    Windows SmartScreen (Beta):
                  </strong>{" "}
                  Because v0.1.0 is an unsigned indie build, click{" "}
                  <span className="font-medium text-[var(--ink)]">
                    More info
                  </span>{" "}
                  then{" "}
                  <span className="font-medium text-[var(--ink)]">
                    Run anyway
                  </span>{" "}
                  to install.
                </p>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-[var(--paper-surface)]/80 px-3.5 py-2.5 border border-[var(--border)]">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sage)]"
                  aria-hidden="true"
                />
                <p className="m-0 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  <strong className="font-semibold text-[var(--ink)]">
                    Google Sign-In (Early Access):
                  </strong>{" "}
                  On the Google prompt, choose{" "}
                  <span className="font-medium text-[var(--ink)]">
                    Advanced
                  </span>{" "}
                  -&gt;{" "}
                  <span className="font-medium text-[var(--ink)]">
                    Go to Deskfolio
                  </span>{" "}
                  -&gt;{" "}
                  <span className="font-medium text-[var(--ink)]">
                    Continue
                  </span>
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Android Tablet / iPad Installable Web App Card */}
          <div className="mt-4 rounded-[20px] border border-[var(--border)] bg-[var(--paper-surface)] p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--paper-subtle)] text-[var(--sage)]">
                  <Tablet className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold tracking-tight text-[var(--ink)]">
                      Android Tablet &amp; iPad
                    </h3>
                    <span className="font-mono-tabular rounded-full border border-[var(--border-strong)] bg-[var(--paper-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                      Installable Web App (PWA)
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--ink-secondary)]">
                    No APK or Play Protect warnings. Open in Chrome or Safari,
                    tap Add to Home Screen for fullscreen mode, and turn on Keep
                    Awake for desk stands.
                  </p>
                </div>
              </div>

              <a
                href="/app"
                onClick={(e) => {
                  if (
                    onNavigate &&
                    !e.metaKey &&
                    !e.ctrlKey &&
                    !e.shiftKey &&
                    !e.altKey
                  ) {
                    e.preventDefault();
                    onNavigate("/app");
                  }
                }}
                className="tactile-btn inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--ink)] px-5 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent)]"
              >
                <span>Launch Tablet App</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Secondary Compact Row: Linux, macOS, Source */}
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="tactile-btn flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] px-4 py-3.5 hover:border-[var(--border-strong)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-subtle)] text-[var(--ink)]">
                  <Terminal className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Linux
                  </div>
                  <div className="font-mono-tabular truncate text-xs text-[var(--ink-muted)]">
                    .AppImage / .deb
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
            </a>

            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="tactile-btn flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] px-4 py-3.5 hover:border-[var(--border-strong)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-subtle)] text-[var(--ink)]">
                  <Laptop className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    macOS
                  </div>
                  <div className="font-mono-tabular truncate text-xs text-[var(--ink-muted)]">
                    .dmg (Apple Silicon / Intel)
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
            </a>

            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="tactile-btn flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] px-4 py-3.5 hover:border-[var(--border-strong)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--paper-subtle)] text-[var(--ink)]">
                  <Github className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Source Code
                  </div>
                  <div className="truncate text-xs text-[var(--ink-muted)]">
                    GitHub Repository
                  </div>
                </div>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
            </a>
          </div>

          {/* Playful Hand-Crafted Footer Note */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--rule)] pt-5 text-xs text-[var(--ink-muted)]">
            <p className="m-0">
              Built with Rust, Tauri v2, React, and zero subscriptions.
            </p>
            <span className="sticker-tilt-left inline-flex items-center rounded-lg border border-[var(--butter-border)] bg-[var(--butter)] px-2.5 py-1 font-mono-tabular text-[11px] font-medium text-[var(--ink)] select-none">
              MIT · Open Source
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default DownloadSection;
