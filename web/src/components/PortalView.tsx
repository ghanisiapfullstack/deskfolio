import { useState } from "react";
import { ArrowLeft, Check, Lock, Monitor, ShieldCheck } from "lucide-react";
import type { AppRoute } from "./Navbar";

export interface PortalViewProps {
  onNavigate: (route: AppRoute) => void;
}

function GoogleGIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GoogleCalendarIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="4" fill="#FFFFFF" stroke="#E0DCD2" strokeWidth="1" />
      <path d="M7 3h10a4 4 0 0 1 4 4v2H3V7a4 4 0 0 1 4-4z" fill="#4285F4" />
      <path d="M21 9v8a4 4 0 0 1-4 4h-2v-6h6z" fill="#FBBC04" />
      <path d="M15 21H7a4 4 0 0 1-4-4v-2h12v6z" fill="#34A853" />
      <path d="M15 15h6v2a4 4 0 0 1-4 4h-2v-6z" fill="#EA4335" />
      <rect x="6.5" y="9" width="11" height="9" rx="1.5" fill="#FFFFFF" />
      <text
        x="12"
        y="16"
        textAnchor="middle"
        fontSize="7.2"
        fontWeight="700"
        fill="#1E1D1A"
        fontFamily="JetBrains Mono, ui-monospace, monospace"
      >
        23
      </text>
    </svg>
  );
}

function GmailIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M3.5 19.5h3.25v-7.9L2 8.05V18a1.5 1.5 0 0 0 1.5 1.5z"
      />
      <path
        fill="#34A853"
        d="M17.25 19.5h3.25A1.5 1.5 0 0 0 22 18V8.05l-4.75 3.55v7.9z"
      />
      <path
        fill="#FBBC04"
        d="M17.25 6.75v4.85L22 8.05V6.2c0-1.48-1.69-2.33-2.88-1.44l-1.87 1.99z"
      />
      <path
        fill="#EA4335"
        d="M6.75 11.6V6.75L12 10.68l5.25-3.93v4.85L12 15.53 6.75 11.6z"
      />
      <path
        fill="#C5221F"
        d="M2 6.2v1.85l4.75 3.55V6.75L4.88 4.76C3.69 3.87 2 4.72 2 6.2z"
      />
    </svg>
  );
}

function OutlookIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect x="8.5" y="4" width="13" height="16" rx="2.5" fill="#185ABD" />
      <path
        d="M8.5 8.5l6.5 4.2 6.5-4.2"
        stroke="#72B6FF"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="2.5" y="6.5" width="11" height="11" rx="2.2" fill="#0F6CBD" />
      <circle
        cx="8"
        cy="12"
        r="2.9"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        fill="none"
      />
    </svg>
  );
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onToggle,
}: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={`block text-[13.5px] font-medium leading-snug ${
            disabled ? "text-[var(--ink-muted)]" : "text-[var(--ink)] cursor-pointer"
          }`}
        >
          {label}
        </label>
        <p className="text-xs text-[var(--ink-muted)] font-mono-tabular mt-0.5 truncate">
          {description}
        </p>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border border-transparent transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
          disabled
            ? "bg-[var(--border)] opacity-50 cursor-not-allowed"
            : checked
              ? "bg-[var(--sage)] cursor-pointer"
              : "bg-[var(--border-strong)] cursor-pointer"
        }`}
      >
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-[var(--paper-surface)] shadow-[0_1px_2px_rgba(30,29,26,0.22)] transition-transform duration-150 ease-[var(--ease-out-quart)] ${
            checked ? "translate-x-[19px]" : "translate-x-[2px]"
          }`}
        />
      </button>
    </div>
  );
}

export function PortalView({ onNavigate }: PortalViewProps) {
  const [isDesktopPaired, setIsDesktopPaired] = useState(true);
  const [lastSyncedLabel, setLastSyncedLabel] = useState("2 min ago");

  const [showCalendar, setShowCalendar] = useState(true);
  const [showGmail, setShowGmail] = useState(true);
  const [showWeather, setShowWeather] = useState(true);

  const [calendarConnected, setCalendarConnected] = useState(true);
  const [gmailConnected, setGmailConnected] = useState(true);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleToggleDesktopPairing = () => {
    setIsDesktopPaired((prev) => {
      const next = !prev;
      if (next) {
        setLastSyncedLabel("just now");
        setStatusNote(
          "Reconnected DESKTOP-907C5NQ via local loopback (127.0.0.1).",
        );
      } else {
        setStatusNote(
          "Desktop pairing disconnected. Local sync paused until reconnected.",
        );
      }
      return next;
    });
  };

  const handleToggleCalendar = () => {
    setCalendarConnected((prev) => {
      const next = !prev;
      if (!next) {
        setShowCalendar(false);
        setStatusNote(
          "Google Calendar disconnected. Local event cache cleared immediately.",
        );
      } else {
        setShowCalendar(true);
        setLastSyncedLabel("just now");
        setStatusNote("Google Calendar connected (calendar.readonly).");
      }
      return next;
    });
  };

  const handleToggleGmail = () => {
    setGmailConnected((prev) => {
      const next = !prev;
      if (!next) {
        setShowGmail(false);
        setStatusNote(
          "Gmail disconnected. Cached unread headers cleared immediately.",
        );
      } else {
        setShowGmail(true);
        setLastSyncedLabel("just now");
        setStatusNote("Gmail connected (gmail.readonly).");
      }
      return next;
    });
  };

  return (
    <section className="px-4 sm:px-6 pt-8 pb-16 sm:pt-12 sm:pb-20">
      <div className="max-w-lg mx-auto paper-card rounded-3xl p-5 sm:p-6 animate-pop-in">
        {/* Header */}
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            aria-label="Back to Overview"
            className="tactile-btn mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--paper-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--paper-subtle)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-[30px] sm:text-[34px] leading-[1.08] tracking-tight text-[var(--ink)]">
              Connected apps
            </h1>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
              Connect the services you use daily. Deskfolio reads only metadata
              locally on your desktop.
            </p>
          </div>
        </div>

        {/* Deskfolio Desktop Pairing Card */}
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--paper-canvas)]/60 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--paper-surface)] text-[var(--ink)]">
                <Monitor className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tabular text-[13px] font-semibold text-[var(--ink)]">
                    DESKTOP-907C5NQ
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      isDesktopPaired
                        ? "bg-[var(--sage-soft)] text-[var(--sage)]"
                        : "bg-[var(--paper-subtle)] text-[var(--ink-muted)]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isDesktopPaired
                          ? "bg-[var(--sage)]"
                          : "bg-[var(--ink-muted)]"
                      }`}
                    />
                    {isDesktopPaired ? "Connected" : "Disconnected"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--ink-muted)] font-mono-tabular">
                  {isDesktopPaired
                    ? `Connected Dec 23, 2026 · Last synced ${lastSyncedLabel}`
                    : "Disconnected · Local sync paused"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleDesktopPairing}
              className={`tactile-btn inline-flex items-center justify-center min-h-[34px] px-3 rounded-full text-xs font-medium border cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                isDesktopPaired
                  ? "border-[var(--border-strong)] bg-[var(--paper-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--paper-subtle)]"
                  : "border-transparent bg-[var(--ink)] text-[var(--accent-ink)] hover:bg-[var(--accent)]"
              }`}
            >
              {isDesktopPaired ? "Disconnect" : "Reconnect"}
            </button>
          </div>

          {/* Sub-section: Show your day on Desktop */}
          <div className="mt-4 pt-3.5 border-t border-[var(--rule)]">
            <h2 className="text-[13px] font-semibold text-[var(--ink)]">
              Show your day on Desktop
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Desktop displays what you switch on here for today and the next 45
              days: titles, times, and unread headers. Full email bodies and
              guest lists never leave Google.
            </p>

            <div className="mt-2.5 divide-y divide-[var(--rule)]">
              <SwitchRow
                id="switch-calendar"
                label="Google Calendar"
                description="Today + next 45 days · Read-only"
                checked={showCalendar && calendarConnected && isDesktopPaired}
                disabled={!isDesktopPaired || !calendarConnected}
                onToggle={() => setShowCalendar((prev) => !prev)}
              />
              <SwitchRow
                id="switch-gmail"
                label="Gmail Unread"
                description="Sender, subject & snippet · Read-only"
                checked={showGmail && gmailConnected && isDesktopPaired}
                disabled={!isDesktopPaired || !gmailConnected}
                onToggle={() => setShowGmail((prev) => !prev)}
              />
              <SwitchRow
                id="switch-weather"
                label="Open-Meteo Weather & AQI"
                description="City forecast · Zero API key"
                checked={showWeather && isDesktopPaired}
                disabled={!isDesktopPaired}
                onToggle={() => setShowWeather((prev) => !prev)}
              />
            </div>
          </div>
        </div>

        {/* Integration Rows */}
        <div className="mt-5">
          <div className="flex items-center justify-between gap-2 px-1 mb-2">
            <h2 className="text-xs font-semibold text-[var(--ink-muted)]">
              Available services
            </h2>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[var(--ink-muted)]">
              <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
              <span>OAuth 2.0 PKCE · 127.0.0.1</span>
            </span>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--paper-surface)] divide-y divide-[var(--rule)] overflow-hidden">
            {/* Google Calendar Row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--paper-canvas)]/50">
                  <GoogleCalendarIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    Google Calendar
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    Daily agenda · calendar.readonly
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleCalendar}
                className={`tactile-btn inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-medium shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  calendarConnected
                    ? "bg-[var(--sage-soft)] text-[var(--sage)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink)]"
                    : "border border-[var(--border-strong)] bg-[var(--paper-surface)] text-[var(--ink)] hover:bg-[var(--paper-subtle)]"
                }`}
              >
                {calendarConnected && (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{calendarConnected ? "Connected" : "Connect"}</span>
              </button>
            </div>

            {/* Gmail Row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--paper-canvas)]/50">
                  <GmailIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    Gmail
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    Unread headers · gmail.readonly
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleToggleGmail}
                className={`tactile-btn inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-full text-xs font-medium shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                  gmailConnected
                    ? "bg-[var(--sage-soft)] text-[var(--sage)] hover:bg-[var(--paper-subtle)] hover:text-[var(--ink)]"
                    : "border border-[var(--border-strong)] bg-[var(--paper-surface)] text-[var(--ink)] hover:bg-[var(--paper-subtle)]"
                }`}
              >
                {gmailConnected && (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{gmailConnected ? "Connected" : "Connect"}</span>
              </button>
            </div>

            {/* Microsoft Outlook Row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--paper-canvas)]/50">
                  <OutlookIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    Microsoft Outlook
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    Work calendar & inbox
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center rounded-full bg-[var(--paper-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] shrink-0">
                Backlog · Coming soon
              </span>
            </div>

            {/* Local SQLite Vault Row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--sage-soft)] text-[var(--sage)]">
                  <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    Local SQLite Vault
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] truncate">
                    Notes, tasks & keyring tokens
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center rounded-full bg-[var(--sage-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--sage)] shrink-0">
                Always On · Encrypted Keyring
              </span>
            </div>
          </div>
        </div>

        {/* Live status feedback */}
        {statusNote && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-xl border border-[var(--butter-border)] bg-[var(--butter)]/70 px-3.5 py-2.5 text-xs text-[var(--ink)] animate-pop-in"
          >
            {statusNote}
          </div>
        )}

        {/* Calm Oyenza-style bottom privacy reassurance */}
        <div className="mt-5 pt-4 border-t border-[var(--rule)] flex items-start gap-2.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          <Lock
            className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--sage)]"
            aria-hidden="true"
          />
          <p>
            Deskfolio never sees your Google password. Disconnecting an app
            removes access and clears its local cache immediately.{" "}
            <a
              href="/privacy"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onNavigate("/privacy");
              }}
              className="font-medium text-[var(--ink)] underline underline-offset-3 decoration-[var(--border-strong)] hover:text-[var(--accent)] hover:decoration-[var(--accent)] transition-colors duration-150"
            >
              Privacy Policy
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
