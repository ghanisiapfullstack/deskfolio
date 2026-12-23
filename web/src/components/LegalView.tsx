import { ArrowLeft, ExternalLink, ShieldCheck } from "lucide-react";
import { REPO_URL } from "../data/themes";
import type { AppRoute } from "./Navbar";

export interface LegalViewProps {
  mode: "privacy" | "terms";
  onNavigate: (route: AppRoute) => void;
}

export function LegalView({ mode, onNavigate }: LegalViewProps) {
  const isPrivacy = mode === "privacy";

  return (
    <section className="px-4 sm:px-6 pt-8 pb-16 sm:pt-12 sm:pb-20">
      <article className="max-w-2xl mx-auto paper-card rounded-3xl p-6 sm:p-8 animate-pop-in">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[var(--rule)]">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="tactile-btn inline-flex items-center gap-2 min-h-[38px] px-3 rounded-full border border-[var(--border)] bg-[var(--paper-surface)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--paper-subtle)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Overview</span>
          </button>

          <div
            role="tablist"
            aria-label="Legal documents"
            className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--paper-canvas)]/70 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isPrivacy}
              onClick={() => onNavigate("/privacy")}
              className={`tactile-btn min-h-[32px] px-3 rounded-full text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                isPrivacy
                  ? "bg-[var(--paper-surface)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(30,29,26,0.08)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink)] font-medium"
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isPrivacy}
              onClick={() => onNavigate("/terms")}
              className={`tactile-btn min-h-[32px] px-3 rounded-full text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                !isPrivacy
                  ? "bg-[var(--paper-surface)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(30,29,26,0.08)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink)] font-medium"
              }`}
            >
              Terms of Service
            </button>
          </div>
        </div>

        {/* Title block */}
        <header className="mt-6">
          <h1 className="font-display text-3xl sm:text-[40px] leading-[1.08] tracking-tight text-[var(--ink)]">
            {isPrivacy ? "Privacy Policy" : "Terms of Service"}
          </h1>
          <p className="mt-2 font-mono-tabular text-xs text-[var(--ink-muted)]">
            Effective Date: December 23, 2026 · Deskfolio Desktop Utility
          </p>
        </header>

        {isPrivacy ? (
          <div className="mt-6 space-y-6 text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
            <div className="rounded-2xl border border-[var(--butter-border)] bg-[var(--butter)]/55 p-4 flex items-start gap-3">
              <ShieldCheck
                className="w-4.5 h-4.5 mt-0.5 shrink-0 text-[var(--sage)]"
                aria-hidden="true"
              />
              <p className="text-[13.5px] leading-relaxed text-[var(--ink)]">
                Deskfolio runs locally on your computer. We do not operate a
                cloud database, collect usage analytics, sell personal data, or
                transmit your notes, tasks, or Google data to any third-party
                server.
              </p>
            </div>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                1. Local-First Architecture
              </h2>
              <p>
                All personal workspace data (including To-Do lists, Markdown
                notes, daily schedules, Pomodoro session logs, layout settings,
                and custom wallpapers) is stored exclusively on your device
                inside a local SQLite database (WAL mode) and local JSON
                preferences within your operating system&apos;s application data
                folder.
              </p>
              <p>
                Deskfolio includes zero telemetry SDKs, zero advertising
                trackers, and zero background cloud synchronization servers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                2. Google API Services User Data Policy
              </h2>
              <p>
                Connecting your Google account in Deskfolio is completely
                optional. When you choose to connect, Deskfolio requests strictly
                read-only permissions:
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-[14px]">
                <li>
                  <code className="font-mono-tabular text-xs px-1.5 py-0.5 rounded bg-[var(--paper-subtle)] text-[var(--ink)]">
                    https://www.googleapis.com/auth/calendar.readonly
                  </code>{" "}
                  to display upcoming event titles, times, and locations for
                  today and the next 45 days.
                </li>
                <li>
                  <code className="font-mono-tabular text-xs px-1.5 py-0.5 rounded bg-[var(--paper-subtle)] text-[var(--ink)]">
                    https://www.googleapis.com/auth/gmail.readonly
                  </code>{" "}
                  to display unread message sender names, subjects, timestamps,
                  and short preview snippets.
                </li>
              </ul>
              <p>
                Sign-in uses OAuth 2.0 with PKCE over a local loopback redirect
                (<code className="font-mono-tabular text-xs">127.0.0.1</code>)
                directly between your desktop and Google. Deskfolio never sees
                your Google password and never modifies, sends, or deletes your
                emails or calendar events.
              </p>
              <p>
                OAuth access and refresh tokens are stored strictly in your
                operating system&apos;s native credential manager (Windows
                Credential Manager, macOS Keychain, or Linux Secret Service),
                with an AES-256-GCM encrypted local vault fallback if a Linux
                Secret Service daemon is unavailable. Tokens are never saved as
                plaintext in JSON or SQLite.
              </p>
              <p>
                Deskfolio&apos;s use and transfer to any other app of
                information received from Google APIs strictly adheres to the{" "}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[var(--ink)] underline underline-offset-3 decoration-[var(--border-strong)] hover:text-[var(--accent)] transition-colors duration-150"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements. Google user data is
                used solely to render widgets on your local desktop, is never
                shared with or sold to third parties, is never used for
                advertising, and is never used to train generalized AI or
                machine learning models.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                3. Weather & Synced Lyrics
              </h2>
              <p>
                Optional weather and Air Quality Index (AQI) readouts are
                fetched directly from Open-Meteo, and optional synced song
                lyrics are fetched directly from LRCLIB through the local Rust
                backend. Only the city/coordinates you select or the active
                track&apos;s title and artist are included in those requests; no
                personal account identifiers or device fingerprints are sent.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                4. Data Deletion & Revocation
              </h2>
              <p>
                Clicking <strong>Disconnect</strong> inside Deskfolio
                immediately removes stored OAuth tokens from your OS keyring and
                wipes all locally cached Google Calendar events and Gmail
                headers from SQLite. You may also revoke Deskfolio&apos;s access
                at any time from your{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[var(--ink)] underline underline-offset-3 decoration-[var(--border-strong)] hover:text-[var(--accent)] transition-colors duration-150"
                >
                  Google Account permissions
                </a>{" "}
                page, or delete all local workspace data by removing the
                Deskfolio application data directory.
              </p>
              <p>
                Questions or privacy reports can be submitted via the public{" "}
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--ink)] underline underline-offset-3 decoration-[var(--border-strong)] hover:text-[var(--accent)] transition-colors duration-150"
                >
                  <span>Deskfolio GitHub repository</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                .
              </p>
            </section>
          </div>
        ) : (
          <div className="mt-6 space-y-6 text-[14.5px] leading-relaxed text-[var(--ink-secondary)]">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                1. Local Desktop Software License
              </h2>
              <p>
                Deskfolio is an open-source, local-first desktop utility
                distributed under the license specified in its official GitHub
                repository. You may download, install, and use Deskfolio on your
                personal or work computers in accordance with that license. You
                retain complete ownership of all notes, tasks, schedules,
                wallpapers, and settings stored on your device.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                2. Optional Third-Party Services
              </h2>
              <p>
                Deskfolio offers optional local integrations with third-party
                services including Google Calendar, Gmail, Open-Meteo, and
                LRCLIB. Your use of those services remains governed by their
                respective terms of service and privacy policies. Deskfolio is
                an independent project and is not affiliated with, endorsed by,
                or sponsored by Google LLC, Open-Meteo, or LRCLIB.
              </p>
              <p>
                Because Deskfolio stores credentials and caches locally on your
                device, you are responsible for keeping your operating system
                account and device secure.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                3. Open-Source Warranty Disclaimer
              </h2>
              <p>
                Deskfolio is provided &ldquo;as is&rdquo; and &ldquo;as
                available&rdquo;, without warranty of any kind, express or
                implied, including but not limited to implied warranties of
                merchantability, fitness for a particular purpose, or
                non-infringement. To the fullest extent permitted by applicable
                law, the authors and contributors are not liable for any direct,
                indirect, incidental, or consequential damages arising from your
                use of the software or interruption of third-party APIs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[var(--ink)]">
                4. Updates & Contact
              </h2>
              <p>
                We may update these Terms of Service as Deskfolio evolves. Any
                revisions will be reflected by updating the Effective Date at
                the top of this page. For source code, release notes, or support
                inquiries, visit the{" "}
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--ink)] underline underline-offset-3 decoration-[var(--border-strong)] hover:text-[var(--accent)] transition-colors duration-150"
                >
                  <span>Deskfolio GitHub repository</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
                .
              </p>
            </section>
          </div>
        )}
      </article>
    </section>
  );
}
