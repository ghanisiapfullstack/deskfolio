# PLAN.md - Desktop Wallpaper Dashboard (Orchestrator Relay)

**Active Phase:** COMPLETE - Track A (Desktop App v0.1.0) & Track B (Playful Editorial Atelier Website Live on Vercel)
**Scope Guard:** Desktop app packaged (`.exe` + `.msi`) and companion website + OAuth portal + legal pages deployed live to production.

## Phase 0 — Environment & Docs Hygiene
- [x] Organize docs into `GEMINI.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/schema.sql`, `docs/default-settings.json`
- [x] Remove migrated `gemini-code-*` & root `development_roadmap.md` files
- [x] Create `DESIGN.md` with 6 final editorial glassmorphism palettes & GPU motion rules
- [x] Verify Windows toolchain (`pnpm 12.30.1`, Node LTS `v26.15.1`, Rust `1.100.1`) & run `pnpm install`

## Phase 1 — Tauri v2 & Frontend Core Foundation
- [x] Scaffold `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`
- [x] Scaffold `src-tauri/` (`Cargo.toml`, `build.rs`, `tauri.conf.json`, minimal ACL `capabilities/default.json`, `src/main.rs`, `src/lib.rs`, icons)
- [x] Define shared TypeScript contracts (`src/types/index.ts`)
- [x] Implement 6 final themes & 3 font pairings (`src/styles/themes.css`, `src/styles/globals.css`)
- [x] Build single IPC adapter with rich mock fallback (`src/services/ipc.ts`)
- [x] Build Zustand stores (`useThemeStore`, `useLayoutStore`, `useMediaStore`, `useDashboardDataStore`) — zero `localStorage`

## Phase 2 — Layout Shell, Theme Studio & DnD Board
- [x] Build `TopBar.tsx` (greeting/date/weather without duplicate clock, Next Event pill, App Shortcuts dock, Todo progress, Edit Layout, quick theme, Wallpaper Mode, Theme Studio trigger)
- [x] Build `ShortcutsModal.tsx` (CRUD + reorder max 6 shortcuts)
- [x] Build non-blocking `ThemeStudio.tsx` (6 themes grid, wallpaper preview/dim, glass blur/opacity/radius, font pairings, clock motion, widget visibility, export/import JSON, reset defaults)
- [x] Build `SortableWidget.tsx` & `BentoBoard.tsx` (`@dnd-kit` locked by default, Edit Layout drag handles, cross-column + empty-column dropzones)

## Phase 3 — 7 Widgets (Parallel Subagent Build) & App Wiring
- [x] Subagent A (`Clock & Media UI Specialist`): `ClockWidget.tsx` (Slot Roll + Breathing Colon/Day Progress + optional seconds) & `NowPlayingWidget.tsx` (compact card, local progress interpolation, Prev/Play-Pause/Next, expandable Synced Lyrics + empty/idle states)
- [x] Subagent B (`Productivity Widgets Specialist`): `NotesWidget.tsx` (ruled notebook + 600ms debounced mock save + markdown preview toggle), `ScheduleWidget.tsx` (2-line items + Up Next badge + quick local add), `TodoWidget.tsx` (CRUD + 1-line filters + Undo Toast), `CalendarWidget.tsx` (month nav + Plan/Task/Focus dots), `HubWidget.tsx` (Calendar/Gmail + Focus Pomodoro + Web Audio ambient Rain/Brown Noise + System HUD)
- [x] Wire `src/App.tsx` & `src/main.tsx` (global `[` / `]` theme hotkeys, `Alt+1..6` shortcuts, CSS variable sync, Undo Toast & info toast)

## Phase 4 — Verification Gate (Slice 1 DoD)
- [x] `pnpm typecheck` passes with 0 TypeScript errors
- [x] `pnpm build` succeeds cleanly (`vite build` 2.03s, 0 errors)
- [x] `pnpm dev` verified live by user on `http://localhost:1420/`
- [x] **Slice 1.5 UI/UX Polish Pass (P0 + P1 + P2):**
  - [x] Customizable greeting name (`Good evening, Ghani`) via inline TopBar edit & Theme Studio (`displayName` in `DashboardSettings` & Export/Import JSON)
  - [x] Recognizable real-app colored SVG icons in Shortcuts Dock (`AppShortcutIcon.tsx`: File Explorer, Terminal, VS Code, Browser, Spotify, Notion, Mail, Calendar)
  - [x] Zero em dashes (`\u2014`) & zero internal roadmap jargon across visible UI copy
  - [x] Ruled notebook alignment & bottom breathing room in `NotesWidget`
  - [x] Editorial Free Window summary & wider time input in `ScheduleWidget`
  - [x] Collapsible `Completed (N)` section & filter count in `TodoWidget`
  - [x] Hover/focus GPU seek thumb in `NowPlayingWidget` & active theme accent dot in `TopBar`
- [x] `cargo check` & `cargo test` in `src-tauri/` — Visual Studio 2022 C++ Build Tools installed; 0 warnings, 6/6 unit tests passing

## Slice 2 — Local CRUD (`rusqlite` + `tauri-plugin-store`)
- [x] Subagent Rust (`Rust Backend Engineer`, `src-tauri/`):
  - [x] Add `rusqlite` (`bundled`), `tauri-plugin-store = "2"`, `chrono`, `uuid` to `src-tauri/Cargo.toml`
  - [x] Build `src-tauri/src/db/mod.rs` (WAL mode, `busy_timeout`, `PRAGMA user_version` one-time migration + first-boot seed from `docs/schema.sql`) & `queries.rs` (parameterized CRUD + 4 in-memory SQLite tests)
  - [x] Build `src-tauri/src/commands/` (`todo.rs`, `notes.rs`, `schedule.rs`, `settings.rs` via `tauri-plugin-store` `settings.json` + 2 sanitize tests) and register in `lib.rs`
  - [x] Keep minimal ACL in `src-tauri/capabilities/default.json`
- [x] Subagent Frontend (`Frontend IPC & Persistence Engineer`, `src/`):
  - [x] Connect `src/services/ipc.ts` to all Slice 2 Rust commands with stateful browser mock fallback
  - [x] Wire `useDashboardDataStore.ts` optimistic CRUD + rollback + Undo Toast SQLite restore (`restore_todo`) + `temp-` ID race guard
  - [x] Wire `App.tsx` hydration from `loadSettings()` + debounced 350ms `saveSettings()` auto-persistence (theme, displayName, glass, font, clock, layout columns, hiddenWidgets, shortcuts)
  - [x] Persist Import JSON, Reset Layout, and Reset Defaults cleanly in `ThemeStudio.tsx`
- [x] Verification Gate: `pnpm typecheck` (0 errors), `pnpm build` (0 errors), `rustfmt --check` (0 diffs), `cargo clippy --all-targets -- -D warnings` (0 warnings), `cargo test` (9/9 passed)

## Slice 2.5 — Code Review Hardening & `floating-glass` Theme
- [x] Replace `warm-espresso` with `floating-glass` across docs (`GEMINI.md`, `docs/PRD.md`, `DESIGN.md`), CSS (`themes.css`, `globals.css`), frontend stores/ThemeStudio, and Rust `settings.rs` (with legacy migration)
- [x] Fix all 5 critical Spec Review bugs: Notes unmount debounce flush + error reset, Undo Toast SQLite delete-before-restore sequencing, `BentoBoard` `onDragCancel` rollback, Wallpaper Mode disabling `isEditLayoutMode`, and Import/Export JSON wallpaper race via shared `buildCurrentSettingsSnapshot()`
- [x] Fix Standards hard violation (`600ms` settings debounce in `App.tsx`) & refactor `DbState::lock()` + `seek` media action + remove unused `resetThemeDefaults`
- [x] Complete missing CRUD: `update_schedule` (+ `endTime` & inline edit in `ScheduleWidget`), `update_todo` (+ `dueDate`/`category` in `TodoWidget`), and `**bold**`/`*italic*` Markdown preview in `NotesWidget`

## Slice 3 — Native Bridge, Media Wallpaper & Per-Theme Defaults
- [x] Upgrade `floating-glass` CSS optics (`saturate(165%)`, glass sheen gradient, specular rim, lifted shadow)
- [x] Subagent Rust (`Rust Native Bridge Engineer`, `src-tauri/`):
  - [x] Add `tauri-plugin-opener`, `tauri-plugin-dialog`, `tauri-plugin-autostart`, `sysinfo`, `tray-icon`, and Windows `winreg`
  - [x] Build `commands/wallpaper.rs` (`pick_and_save_wallpaper`, `sync_os_wallpaper` incl. `TranscodedWallpaper` header detection, `resolve_wallpaper_path` traversal guard, `clear_wallpaper_files` -> `app_data_dir/wallpapers/`, zero Base64)
  - [x] Build `commands/shortcuts.rs` (`launch_shortcut` via `tauri-plugin-opener`, strict validation, zero raw shell)
  - [x] Build `commands/system.rs` (persistent `sysinfo` CPU/RAM/Disk/Net monitor)
  - [x] Build `commands/autostart.rs` (`get_autostart_enabled`, `set_autostart_enabled`) & `commands/pomodoro.rs` (`log_pomodoro_session`, `get_today_pomodoro_count`)
  - [x] Build native System Tray in `lib.rs` emitting `"tray:action"` (`theme-studio`, `edit-layout`, `wallpaper-mode`, `show`, `quit`)
  - [x] Lower `settings.rs` opacity clamp to `0.10..=0.98` for crystal `floating-glass` (`0.22`)
- [x] Subagent Frontend (`Frontend Native Bridge & Presets Engineer`, `src/`):
  - [x] Add curated per-theme default presets (`glass`, `wallpaperDim`, `font`) in `useThemeStore.ts` applied automatically on theme switch
  - [x] Wire `src/services/ipc.ts` to all Slice 3 commands + `convertFileSrc` (`asset://`) + `subscribeTrayActions` (`@tauri-apps/api/event`) with browser mock fallbacks
  - [x] Wire `ThemeStudio.tsx` (`Upload Wallpaper`, `Sync OS Wallpaper`, `Opacity 10-98%`, `Launch at Login` toggle)
  - [x] Wire `App.tsx` (persisted wallpaper `asset://` hydration on boot + Tray event handlers)
  - [x] Wire `HubWidget.tsx` Pomodoro completion logging & today session counter
- [x] Verification Gate: `pnpm typecheck` (0 errors), `pnpm build` (0 errors), `cargo fmt -- --check` (0 diffs), `cargo clippy --all-targets -- -D warnings` (0 warnings), `cargo test` (15/15 passed), static hard-rules audit (0 violations)
- [x] **Security Threat Model & Hardening Pass (STRIDE + OWASP Desktop Top 10 + Tauri v2):**
  - [x] Strict Content Security Policy (CSP) enabled in `src-tauri/tauri.conf.json` (replacing `csp: null`)
  - [x] Tightened ACL in `src-tauri/capabilities/default.json` (removed unused `dialog:allow-open`)
  - [x] Hardened `commands/shortcuts.rs`: blocks UNC/network paths (Net-NTLMv2 leak), relative paths, and 20 dangerous script/installer extensions (`.bat`, `.ps1`, `.hta`, `.vbs`, `.msi`, `.sh`, etc.)
  - [x] Hardened `commands/wallpaper.rs`: 25 MB size cap, magic-byte image header verification on upload & OS sync, symlink rejection, and canonical directory confinement
  - [x] Hardened `commands/settings.rs` & `db/queries.rs`: strips traversal `wallpaper.filename` and unsafe shortcuts on save/import; caps title/note length; caps frontend JSON import at 256 KB
  - [x] Hardened `App.tsx`: protocol allowlist + CSS `url(...)` escaping on `wallpaperPreviewUrl`
  - [x] Bundled local `.woff2` fonts (`Instrument Serif`, `Plus Jakarta Sans`, `JetBrains Mono`) in `src/assets/fonts/` (~102 KB total) and locked CSP in `tauri.conf.json` to 100% `'self'` (zero external CDN calls)

## Slice 4 — Live Music / OS Media Session & Apple Clear Glass
- [x] Redesign `floating-glass` to achromatic Apple Clear Glass (zero cobalt blue AI slop; `blur 24px`, `opacity 20%`, `saturate(180%) brightness(1.04)`, obsidian `#1D1D1F` accent)
- [x] Subagent Rust (`Rust Media Session Engineer`, `src-tauri/`):
  - [x] `src-tauri/src/media/mod.rs`: `MediaStateDto`, `MediaStateStore`, `normalize_source_app`, drift-gated `"media:state"` emitter, `save_temp_artwork` (<= 5 MB, magic-byte validation, FNV-1a deduplication in `cache/artwork/`)
  - [x] `src-tauri/src/media/windows.rs`: Dedicated MTA COM WinRT SMTC event listener (`GlobalSystemMediaTransportControlsSessionManager`) + Play/Pause/Next/Prev/Seek controls
  - [x] `src-tauri/src/media/linux.rs` & `macos.rs`: Cross-OS compile-safe graceful fallback adapters
  - [x] `src-tauri/src/media/lyrics.rs`: Rust `reqwest` LRCLIB client (5s timeout, 256 KB streamed cap, `.lrc` parser + unit tests; WebView CSP remains 100% locked!)
  - [x] `src-tauri/src/commands/media.rs` (`get_media_state`, `media_control`, `fetch_synced_lyrics`) & `lib.rs` wiring (`slice: 4`)
- [x] Subagent Frontend (`Frontend Media Bridge Engineer`, `src/`):
  - [x] `src/services/ipc.ts`, `src/stores/useMediaStore.ts`, `src/components/widgets/NowPlayingWidget.tsx` wired to native SMTC events, `asset://` artwork, 32-entry LRU lyrics cache, loading state, and browser mock preservation
- [x] Verification Gate: `pnpm typecheck` (0 errors), `pnpm build` (0 errors), `cargo fmt -- --check` (0 diffs), `cargo clippy --all-targets -- -D warnings` (0 warnings), `cargo test` (23/23 passed)

## Slice 5 — Google & Microsoft Outlook Integration + Modular Focus & Hub UX
- [x] Extend shared contracts (`HubTabId`, `CloudProvider`, `MailPreview`, `CloudConnectionStatus`, `DashboardSettings.hubTabs/googleClientId/outlookClientId`)
- [x] Subagent Rust (`Rust Cloud Auth & Sync Engineer`, `src-tauri/`):
  - [x] Add `keyring` (native OS credential store), `aes-gcm` (encrypted fallback), `sha2`, `base64`, `rand`, `url`
  - [x] Build `src-tauri/src/auth/keyring.rs` (OS Keyring primary + AES-256-GCM authenticated encrypted fallback; 0 plaintext tokens)
  - [x] Build `src-tauri/src/auth/oauth.rs` (OAuth 2.0 + PKCE `S256`, `127.0.0.1` loopback ephemeral port, CSRF `state`, 180s timeout, browser launch via `tauri-plugin-opener`)
  - [x] Build `src-tauri/src/auth/providers.rs` (Google Calendar/Gmail Read-Only + Microsoft Graph Outlook Calendar/Mail Read-Only, plain-text only, 15s timeout + 1 MB cap)
  - [x] Extend SQLite schema (`PRAGMA user_version = 2`: `provider` + `web_link` on `gmail_cache`, `replace_external_schedules`, `replace_mail_cache`, `list_mail_cache`, `clear_provider_cache` + unit tests)
  - [x] Add `commands/cloud.rs`, extend `commands/settings.rs` (`hubTabs`, `googleClientId`, `outlookClientId`), wire in `lib.rs` (`slice: 5`)
- [x] Subagent Frontend (`Frontend Cloud & Hub UX Engineer`, `src/`):
  - [x] Wire `src/services/ipc.ts`, `settingsSnapshot.ts`, `useThemeStore.ts`, `useDashboardDataStore.ts`, `App.tsx` to all 5 Slice 5 commands + rich browser preview mocks
  - [x] Upgrade `HubWidget.tsx` (Modular tabs auto-hiding bar on 1 tab, Unified Gmail/Outlook Inbox with filter pills, 1-click Save as Task, 1-click open webmail, automatic Wallpaper Mode Privacy Veil + manual toggle, Focus active-task assignment dropdown)
  - [x] Update `ScheduleWidget.tsx` (`Outlook` badge) & `ThemeStudio.tsx` (`Hub Modules` toggles + `Connected Accounts` Google & Outlook sign-in/sync/disconnect)
- [x] Verification Gate: `pnpm typecheck` (0 errors), `pnpm build` (0 errors), `cargo fmt -- --check` (0 diffs), `cargo clippy --all-targets -- -D warnings` (0 warnings), `cargo test` (34/34 passed), static security audit (0 violations)

## Slice 6 — OS Wallpaper Hook, Smart Auto-Pause, Auto-Updater & Release `.exe`
- [x] Extend shared types (`WallpaperHookStatus`, `AutoPauseState`, `UpdateCheckResult`, `wallpaperHookEnabled`) & create `.github/workflows/release.yml` (3-OS build + `pnpm audit` + `cargo audit` on `src-tauri/Cargo.lock`)
- [x] Subagent Rust (`Rust Slice 6 Release Engineer`, `src-tauri/`):
  - [x] Build feature-flagged `src-tauri/src/wallpaper/{mod,windows,linux,macos}.rs` (reversible Windows `WorkerW` attach/detach + Windows 11 24H2 `HWND_BOTTOM` fallback + safe cross-OS adapters; default OFF = frameless fullscreen)
  - [x] Build `src-tauri/src/runtime_guard.rs` (3s Smart Auto-Pause watcher: Windows fullscreen detection + battery saver/low battery, event-driven `"runtime:auto-pause"`)
  - [x] Integrate `tauri-plugin-updater` + `tauri-plugin-process` & `commands/runtime.rs` (`get_wallpaper_hook_status`, `set_wallpaper_hook_enabled`, `get_auto_pause_state`, `check_for_updates`, `install_available_update`)
  - [x] Add `wallpaper_hook_enabled` to `commands/settings.rs` & wire all Slice 6 commands + `"Toggle Desktop Layer"` Tray item in `lib.rs` (`slice: 6`)
- [x] Subagent Frontend (`Frontend Slice 6 Runtime Engineer`, `src/`):
  - [x] Build `useRuntimeStore.ts`, wire `ipc.ts` + `subscribeAutoPause`, pause `ClockWidget` / `NowPlayingWidget` / `HubWidget` / CSS animations when `isAutoPaused`
  - [x] Wire `ThemeStudio.tsx` (`Desktop Wallpaper Layer` toggle, `Smart Auto-Pause` live status, `Check for Updates` button) + `App.tsx` hydration & persistence
- [x] Final Pre-Release Security & Bug Re-Audit Fixes:
  - [x] Fixed `shortcuts.rs` & `settings.rs` URL parsing via `url::Url::parse` so Outlook `webLink` URLs containing `&` open cleanly while blocking shell metacharacters on local paths
  - [x] Fixed `auth/oauth.rs` loopback listener ignoring empty speculative Chromium TCP preconnects
  - [x] Fixed `auth/keyring.rs` clearing stale OS keyring entry before encrypted `.vault` fallback
  - [x] Fixed `.github/workflows/release.yml` (`cargo-lock: src-tauri/Cargo.lock`, `pnpm` 12) & `ipc.ts` fallback `slice: 6`
- [x] Local Production Packaging: `pnpm tauri build` generated verified Windows NSIS `.exe` (~4.59 MiB) & `.msi` (~6.52 MiB) installers
- [x] Final Verification Gate: static audit (0 violations), `pnpm audit` (0 vulns), `pnpm typecheck` (0 errors), `pnpm build` (0 errors), `cargo fmt` (0 diffs), `cargo clippy -D warnings` (0 warnings), `cargo test` (38/38 passed)

## Slice 6.5 - UX Polish Pass (Schedule Modal, Clean Inbox Onboarding, Friendly Shortcuts)
- [x] **Apple-Calendar-Style Schedule Pop-Up Modal (`ScheduleModal.tsx` + `ScheduleWidget.tsx`):** Removed cramped bottom form and inline edit rows; added header `+` button and portaled centered modal (Cancel / New Event / Add, Title, All-day toggle, Starts/Ends with Today pill & 30m/1h/2h/No end quick chips, Edit & Delete support).
- [x] **Clean Inbox Sign-In Onboarding (`HubWidget.tsx`, `ipc.ts`, `db/mod.rs`):** Removed pre-seeded fake emails and mock Google schedules on fresh installs, added safe SQLite `v2 -> v3` cleanup migration preserving real local/synced rows, and added direct **Sign in with Google / Microsoft Outlook** onboarding inside Inbox when disconnected.
- [x] **User-Friendly App Shortcuts (`ShortcutsModal.tsx` + `commands/shortcuts.rs`):** Added native Rust `pick_shortcut_target` (App `.exe` / Folder picker with security validation + auto label/icon inference) and redesigned modal with 3 effortless modes (`Presets` 1-click grid, `App / Folder` native picker, `Website` with auto `https://`).

## Slice 6.6 - Linked Calendar <-> Schedule (Option A) & Auto-Scroll Connected Accounts
- [x] **SQLite v4 Multi-Date Schedules (`db/mod.rs`, `db/queries.rs`, `commands/pomodoro.rs`):** Added `event_date` (`YYYY-MM-DD`) column with automatic v3 -> v4 backfill migration, date+time sorting, and `get_pomodoro_dates_in_month` command for live Focus dots.
- [x] **45-Day Cloud Calendar Sync (`auth/providers.rs`):** Expanded Google Calendar & Microsoft Outlook sync window from 1 day to 45 days (`-7d..+38d`, up to 100 events) with timezone-safe `event_date` and `"All day"` handling.
- [x] **Linked Master-Detail Calendar <-> Schedule (`CalendarWidget.tsx`, `ScheduleWidget.tsx`, `ScheduleModal.tsx`, `TopBar.tsx`):** Clickable Calendar dates with real Plan/Task/Focus dots synced to ScheduleWidget (`selectedDate`, prev/next day arrows, `Today` jump), interactive Date row (`Today`/`Tomorrow` + date picker) in ScheduleModal, and today-scoped `Next` pill in TopBar.
- [x] **Theme Studio Auto-Scroll (`HubWidget.tsx`, `ThemeStudio.tsx`, `useThemeStore.ts`):** Clicking `"Manage account settings in Theme Studio"` opens Theme Studio and smoothly scrolls + highlights the `Connected Accounts` section.
- [x] **1-Click Built-In Google OAuth & SaaS Sign-In UI (`oauth.rs`, `cloud.rs`, `build.rs`, `ProviderIcons.tsx`, `HubWidget.tsx`, `ThemeStudio.tsx`):** Added `googleBuiltinConfigured` / `outlookBuiltinConfigured` detection, hid raw Client ID inputs when built-in credentials are embedded from gitignored `.env.local`, and redesigned Hub/Theme Studio sign-in cards with official Google/Outlook SVGs, hover lift, live spinner states, and local-privacy trust badges.
- [x] **Smart Auto-Sync (`App.tsx`, `useDashboardDataStore.ts`, `HubWidget.tsx`):** Added silent cloud sync on startup (+1.5s), every 10 minutes in background, and on Wi-Fi/online recovery (auto-paused during fullscreen/battery saver, deduplicated within 60s, live `Synced HH:MM` footer timestamp).

## Slice 6.7 - Full UI/UX Craft Redesign (P0-P3) & Desktop Layer Auto-Maximize Fix
- [x] **P0 Notch-Safe TopBar & Compact Chrome (`TopBar.tsx`):** Moved App Shortcuts Dock to the left zone and Next Event pill to the right zone leaving top-center 100% clear for OS notch / Dynamic Island; compacted Edit Layout into a crisp icon toggle.
- [x] **P0 Floating Glass WCAG AA+ Optics (`useThemeStore.ts`, `themes.css`, `globals.css`):** Upgraded default glass preset (`blur 26px`, `opacity 48%`), obsidian ink (`#0f0f12`), luminous borders, and Emil `--ease-out-quart` motion tokens.
- [x] **P1 Editorial Clock & Useful Empty Schedule (`ClockWidget.tsx`, `ScheduleWidget.tsx`):** Removed redundant `LOCAL TIME` + `Slot Roll` card-face chrome, enlarged clock typography + whisper-thin day progress hairline; replaced hollow empty schedule box with compact `Clear day` card (`+ New Event` & 1-click `+ Deep Work 1h`) + clickable `UPCOMING` preview.
- [x] **P1/P2 Inbox & To-Do Distill (`HubWidget.tsx`, `TodoWidget.tsx`):** Removed duplicate `INBOX` label and single-provider `[G]` spam, added `All / Unread` filter and clearer unread hierarchy; collapsed To-Do quick-add into a sleek 1-row idle composer with focus progressive disclosure.
- [x] **Windows Desktop Layer Detach Fix (`wallpaper/windows.rs`, `lib.rs`):** Added `SWP_FRAMECHANGED` + `unmaximize`/`maximize` on `detach_from_workerw` and tray restore so unchecking Desktop Wallpaper Layer automatically restores full-screen maximized bounds.

## Slice 6.8 - Track A Final Polish (Live Open-Meteo Weather & AQI) & Track B Landing Page Concepts
- [x] **Live Weather & AQI (`commands/weather.rs`, `settings.rs`, `ipc.ts`, `ThemeStudio.tsx`, `TopBar.tsx`, `App.tsx`):** Replaced last remaining mock data with real Rust-side Open-Meteo Geocoding + Forecast + US AQI client (6s timeout, 64 KB cap, 30-min cache, configurable `Weather City` in Theme Studio, 30-min silent refresh respecting Smart Auto-Pause).
- [x] **Backlog:** Microsoft Outlook OAuth Client ID deferred to backlog (code 100% ready whenever Azure directory is added).
- [x] **Track B Research & 3 Visual Landing Page Concepts:** Distilled Behance / Dribbble / 21st.dev references (*Craft*, *Things 3*, *Oyenza*, *macOS Clear Glass*, *Linear*) under `frontend-ui` Hallmark/Emil/Impeccable rules into interactive 3-option HTML showcase (`landing_page_concepts.html`).

## Slice 6.9 - Playful Editorial Atelier Website & Live Vercel Production Deployment
- [x] **Standalone Web App (`web/`):** Built Vite + React 19 + TypeScript + Tailwind v4 companion website following `frontend-ui` (Hallmark Floor + Emil Kowalski motion + Impeccable distill):
  - [x] `/` Home: Playful Editorial Atelier hero (hand-drawn underline, sticky note, live `[` `]` keycaps) + interactive 6-theme 4-column desktop playground (live To-Do checkboxes, `+ Deep Work 1h`, playable synced lyrics, Unread/All Inbox) + asymmetric 12-col Feature Atelier (Smart Auto-Pause simulator, tap-to-seek lyrics, local security specs, linked calendar dates) + 3-OS Download Hub
  - [x] `/portal`: Oyenza-inspired Connected Apps & Desktop Pairing portal (`DESKTOP-907C5NQ`, Google Calendar & Gmail read-only scope toggles, local keyring security summary)
  - [x] `/privacy` & `/terms`: Google OAuth Limited Use compliant Privacy Policy & Terms of Service
- [x] **Verification & Audit (`web/`):** `pnpm typecheck` (0 errors), `pnpm build` (0 errors), static craft audit (0 em dashes, 0 `transition-all`, 0 purple AI gradients), 0 secrets in Git
- [x] **Live Production Deployment (Vercel):** Deployed to `https://deskfolio-hazel.vercel.app` (`prj_JbJoKCwMeE6tY8MvqfSdeUh2oLUS`, `dpl_DbvdgHhhqaiGiXS993bhFtbeQDhC`, public access enabled, all 4 SPA routes verified HTTP 200)
- [x] **GitHub Repository Published:** Pushed full codebase (desktop app + `web/` portal, 0 secrets) to `https://github.com/ghanisiapfullstack/deskfolio` on branch `main`; Vercel project `deskfolio` configured with `rootDirectory: "web"` for Git auto-deploy.
- [x] **Release `v0.1.0` Direct Download & Tablet PWA (`/app`):** Published Windows installers (`Deskfolio-0.1.0-x64-setup.exe` & `.msi`) on GitHub Releases with 1-click direct download + Beta First-Run Guide, and built full installable Android Tablet / iPad PWA at `/app` (IndexedDB persistence, Open-Meteo live weather, 6 themes, linked Calendar-Schedule, To-Do with Undo Toast, Markdown Notes, Focus Pomodoro + Web Audio Rain/Brown Noise, Screen Wake Lock, `manifest.webmanifest`, `sw.js`, PNG icons).
