import { useState } from "react";
import {
  Calendar,
  Cpu,
  Disc3,
  Gamepad2,
  Lock,
  Monitor,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface LyricPreviewLine {
  id: string;
  time: string;
  text: string;
}

interface DayPreview {
  day: number;
  weekday: string;
  events: Array<{ time: string; title: string; detail: string }>;
}

const ATELIER_LYRICS: LyricPreviewLine[] = [
  { id: "l1", time: "00:42", text: "Soft light gathers on the wooden floor" },
  { id: "l2", time: "01:08", text: "Kettle breathing steam against the glass" },
  { id: "l3", time: "01:34", text: "Pages open to an unmarked morning" },
];

const LOCAL_SPECS = [
  { label: "SQLite WAL (Local Disk)", tag: "Offline" },
  { label: "OS Keyring (AES-256-GCM fallback)", tag: "Encrypted" },
  { label: "Open-Meteo Weather (Zero API Key)", tag: "No Tracker" },
  { label: "100% 'self' WebView CSP", tag: "Hardened" },
];

const LINKED_DAYS: DayPreview[] = [
  {
    day: 22,
    weekday: "Tue",
    events: [
      {
        time: "10:00 - 11:00",
        title: "Design Token Audit",
        detail: "Matcha Paper & Nordic Mist",
      },
    ],
  },
  {
    day: 23,
    weekday: "Wed",
    events: [],
  },
  {
    day: 24,
    weekday: "Thu",
    events: [
      {
        time: "09:30 - 11:00",
        title: "Code Reengineering",
        detail: "Google Calendar · Studio B",
      },
      {
        time: "13:30 - 15:00",
        title: "Cloud Infrastructure",
        detail: "Google Calendar · Lab 402",
      },
    ],
  },
  {
    day: 25,
    weekday: "Fri",
    events: [
      {
        time: "14:00 - 15:30",
        title: "Release Packaging Check",
        detail: "NSIS + AppImage builds",
      },
    ],
  },
  {
    day: 26,
    weekday: "Sat",
    events: [],
  },
];

export function FeatureAtelier() {
  const [isFullscreenGame, setIsFullscreenGame] = useState(false);
  const [activeLyricId, setActiveLyricId] = useState<string>("l2");
  const [selectedDate, setSelectedDate] = useState<number>(24);

  const activeLyric =
    ATELIER_LYRICS.find((line) => line.id === activeLyricId) ??
    ATELIER_LYRICS[0];
  const activeDayPreview =
    LINKED_DAYS.find((entry) => entry.day === selectedDate) ?? LINKED_DAYS[2];

  return (
    <section id="features" className="py-12 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl sm:text-4xl md:text-[44px] leading-[1.08] tracking-[-0.02em] text-[var(--ink)]">
            Crafted to stay out of your way.
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[var(--ink-secondary)]">
            Every surface is built for 24/7 desktop residence: native window
            layering, local-first storage, and zero background noise when you
            need full GPU power.
          </p>
        </div>

        {/* Asymmetric 12-Column Atelier Craft Bento */}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-12">
          {/* Card A (md:col-span-7): Wide Interactive Spotlight - Smart Auto-Pause & WorkerW Layer */}
          <article className="paper-card rounded-[24px] p-5 sm:p-6 md:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                  <Cpu className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>WorkerW Layer · Smart Auto-Pause</span>
                </span>

                <span
                  className={`font-mono-tabular inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-200 ${
                    isFullscreenGame
                      ? "border-[var(--butter-border)] bg-[var(--butter)] text-[var(--ink)]"
                      : "border-[var(--sage)]/25 bg-[var(--sage-soft)] text-[var(--sage)]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isFullscreenGame ? "bg-[#b47e1a]" : "bg-[var(--sage)]"
                    }`}
                    aria-hidden="true"
                  />
                  {isFullscreenGame ? "Auto-Paused" : "Desktop Active"}
                </span>
              </div>

              <h3 className="font-display mt-3 text-2xl sm:text-[30px] leading-[1.12] tracking-[-0.015em] text-[var(--ink)]">
                Sits behind your icons. Sleeps when you play.
              </h3>

              <p className="mt-2.5 max-w-lg text-sm leading-relaxed text-[var(--ink-secondary)]">
                Deskfolio attaches natively behind your desktop icons and watches
                foreground fullscreen state. Launch a game or render job and the
                canvas freezes cleanly until you return.
              </p>
            </div>

            {/* Interactive Toggle & Live Resource Readout */}
            <div className="mt-6 rounded-[18px] border border-[var(--border)] bg-[var(--paper-subtle)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex rounded-full border border-[var(--border)] bg-[var(--paper-surface)] p-1"
                  role="group"
                  aria-label="Simulate desktop power state"
                >
                  <button
                    type="button"
                    onClick={() => setIsFullscreenGame(false)}
                    className={`tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold cursor-pointer ${
                      !isFullscreenGame
                        ? "bg-[var(--ink)] text-[var(--paper-surface)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Desktop Active</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreenGame(true)}
                    className={`tactile-btn inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold cursor-pointer ${
                      isFullscreenGame
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "text-[var(--ink-secondary)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Simulate Fullscreen Game</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--paper-surface)] px-3.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono-tabular text-xs sm:text-[13px] font-semibold text-[var(--ink)]">
                    {isFullscreenGame
                      ? "Auto-Paused · 0.0% CPU · Animations Halted"
                      : "45 MB RAM · 0.3% CPU"}
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                    {isFullscreenGame ? "0 fps idle" : "1 min clock tick"}
                  </span>
                </div>

                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--paper-subtle)]">
                  <div
                    className="h-full w-full origin-left rounded-full transition-transform duration-300"
                    style={{
                      backgroundColor: isFullscreenGame
                        ? "#c58a22"
                        : "var(--sage)",
                      transform: isFullscreenGame
                        ? "scaleX(0.03)"
                        : "scaleX(0.28)",
                    }}
                  />
                </div>
              </div>
            </div>
          </article>

          {/* Card B (md:col-span-5): Tall Tactile Card - Hybrid Music Lyrics */}
          <article className="paper-card rounded-[24px] p-5 sm:p-6 md:col-span-5 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                    <Disc3 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>OS Media Session · SMTC / MPRIS</span>
                  </span>
                  <h3 className="font-display mt-3 text-2xl sm:text-[30px] leading-[1.12] tracking-[-0.015em] text-[var(--ink)]">
                    Live lyrics without opening Spotify.
                  </h3>
                </div>

                {/* Playful Vinyl/Album Sleeve Sticker */}
                <div
                  className="sticker-tilt-right shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] p-1.5"
                  aria-hidden="true"
                >
                  <div className="relative flex h-12 w-12 items-center justify-center rounded-xl bg-[#22201d] text-[#f6f2e9]">
                    <div className="h-8 w-8 rounded-full border border-white/15 flex items-center justify-center">
                      <div className="h-3.5 w-3.5 rounded-full bg-[var(--accent)] flex items-center justify-center">
                        <div className="h-1 w-1 rounded-full bg-[#fffdf9]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Reads playback natively from Windows SMTC or Linux MPRIS and
                syncs lyric lines locally. Tap any line below to preview seek.
              </p>
            </div>

            <div className="mt-5 rounded-[18px] border border-[var(--border)] bg-[var(--paper-subtle)] p-3">
              <div className="flex items-center justify-between px-2 pb-2 text-[11px] font-mono-tabular text-[var(--ink-muted)]">
                <span>Tap a lyric line</span>
                <span>{activeLyric.time} / 03:18</span>
              </div>

              <div className="space-y-1.5" role="radiogroup" aria-label="Interactive lyric lines">
                {ATELIER_LYRICS.map((line) => {
                  const isActive = line.id === activeLyricId;
                  return (
                    <button
                      key={line.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setActiveLyricId(line.id)}
                      className={`tactile-btn flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs leading-snug cursor-pointer ${
                        isActive
                          ? "border-[var(--border-strong)] bg-[var(--paper-surface)] font-semibold text-[var(--ink)] shadow-xs"
                          : "border-transparent bg-transparent text-[var(--ink-muted)] hover:bg-[var(--paper-hover)] hover:text-[var(--ink-secondary)]"
                      }`}
                    >
                      <span>{line.text}</span>
                      <span className="font-mono-tabular shrink-0 text-[10px] opacity-75">
                        {line.time}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </article>

          {/* Card C (md:col-span-5): Square Trust Card - Local-First & Private */}
          <article className="paper-card rounded-[24px] p-5 sm:p-6 md:col-span-5 flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--sage)]" aria-hidden="true" />
                <span>Local-First Architecture</span>
              </span>

              <h3 className="font-display mt-3 text-2xl sm:text-[30px] leading-[1.12] tracking-[-0.015em] text-[var(--ink)]">
                Your data stays on your desk.
              </h3>

              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                No middleman backend, no telemetry beacons, and zero plaintext
                tokens on disk.
              </p>
            </div>

            <ul className="mt-5 space-y-2" aria-label="Local-first security specifications">
              {LOCAL_SPECS.map((spec) => (
                <li
                  key={spec.label}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--paper-subtle)] px-3.5 py-2.5"
                >
                  <span className="flex items-center gap-2 text-xs font-medium text-[var(--ink)]">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
                    <span>{spec.label}</span>
                  </span>
                  <span className="font-mono-tabular shrink-0 rounded-full border border-[var(--border)] bg-[var(--paper-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                    {spec.tag}
                  </span>
                </li>
              ))}
            </ul>
          </article>

          {/* Card D (md:col-span-7): Wide Playful Card - Linked Calendar & Companion Portal */}
          <article className="paper-card rounded-[24px] p-5 sm:p-6 md:col-span-7 flex flex-col justify-between">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-md">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>Linked Calendar & Companion Portal</span>
                </span>

                <h3 className="font-display mt-3 text-2xl sm:text-[30px] leading-[1.12] tracking-[-0.015em] text-[var(--ink)]">
                  Click any date. See <span className="tabular-nums">45</span>{" "}
                  days ahead.
                </h3>

                <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  Selecting a day on the calendar instantly filters your
                  schedule column with cached Google Calendar events and local
                  blocks.
                </p>
              </div>

              <div className="sticker-tilt-right inline-flex items-center gap-1.5 rounded-xl border border-[var(--sage)]/30 bg-[var(--sage-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--sage)] select-none">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Works with Google Calendar &amp; Gmail</span>
              </div>
            </div>

            {/* Interactive Mini Date Strip & Event Reveal */}
            <div className="mt-6 rounded-[18px] border border-[var(--border)] bg-[var(--paper-subtle)] p-4">
              <div
                className="flex flex-wrap items-center gap-2"
                role="tablist"
                aria-label="Preview calendar dates"
              >
                {LINKED_DAYS.map((entry) => {
                  const active = entry.day === selectedDate;
                  const hasItems = entry.events.length > 0;
                  return (
                    <button
                      key={entry.day}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedDate(entry.day)}
                      className={`tactile-btn flex h-12 min-w-[54px] flex-col items-center justify-center rounded-xl border px-3 cursor-pointer ${
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                          : "border-[var(--border)] bg-[var(--paper-surface)] text-[var(--ink)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <span className="text-[10px] opacity-80">
                        {entry.weekday}
                      </span>
                      <span className="font-mono-tabular flex items-center gap-1 text-xs font-bold">
                        {entry.day}
                        {hasItems && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              active ? "bg-white" : "bg-[var(--accent)]"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activeDayPreview.events.length > 0 ? (
                  activeDayPreview.events.map((ev) => (
                    <div
                      key={ev.title}
                      className="animate-pop-in rounded-xl border border-[var(--border)] bg-[var(--paper-surface)] px-3.5 py-2.5"
                    >
                      <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                        Dec {activeDayPreview.day} · {ev.time}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-[var(--ink)]">
                        {ev.title}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {ev.detail}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="sm:col-span-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--paper-surface)]/70 px-3.5 py-3 text-xs text-[var(--ink-secondary)]">
                    Dec <span className="font-mono-tabular">{activeDayPreview.day}</span>{" "}
                    is clear · Click date{" "}
                    <button
                      type="button"
                      onClick={() => setSelectedDate(24)}
                      className="font-mono-tabular font-semibold text-[var(--accent)] underline underline-offset-2 cursor-pointer"
                    >
                      24
                    </button>{" "}
                    to inspect Code Reengineering &amp; Cloud Infrastructure.
                  </div>
                )}
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

export default FeatureAtelier;
