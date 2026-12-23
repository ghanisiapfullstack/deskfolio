# System Architecture (V2.1 — Live Music & DnD)

## 1. Alur Data Utama
- **Frontend (WebView):** React + TS + Tailwind + Zustand + `@dnd-kit`. Semua komunikasi ke Rust melewati `src/services/ipc.ts`.
- **IPC Layer:** Tauri IPC (`invoke` untuk request/response, `listen` untuk stream event seperti perubahan lagu) dibatasi oleh ACL Capabilities (`src-tauri/capabilities/default.json`).
- **Rust Backend (Tauri v2):** Local-first core engine. Menangani database, OAuth 2.0 + PKCE, OS Native Bridge, Media Listener, dan Wallpaper Module.
- **External APIs:**
  - **Google Cloud APIs:** Direct HTTPS tanpa middle server (**Read-Only + Local Cache**).
  - **LRCLIB API (Opsional):** Fetch lirik tersinkronisasi (`.lrc`) secara langsung dari frontend/Rust saat lagu berubah (tidak perlu API key).

## 2. Struktur Folder
```text
wallpaper-dashboard/
├── GEMINI.md
├── DESIGN.md
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── ROADMAP.md
│   ├── schema.sql           # Skema SQLite (Slice 2)
│   ├── default-settings.json
│   └── references/          # HTML prototipe & screenshot referensi
├── src/
│   ├── components/
│   │   ├── layout/          # TopBar, BentoBoard (DnD), SortableWidget, ThemeStudio, ShortcutsModal
│   │   └── widgets/         # Clock, Notes, Schedule, Todo, NowPlaying, Calendar, Hub (Gmail/Focus/System)
│   ├── stores/              # Zustand stores (useThemeStore, useLayoutStore, useTodoStore, useMediaStore)
│   ├── services/
│   │   └── ipc.ts           # Single adapter untuk invoke() & listen() + mock fallback
│   ├── styles/              # themes.css (CSS variables 6 tema), globals.css
│   ├── types/               # Shared TypeScript interfaces
│   └── main.tsx
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json      # transparent: true, decorations: false, assetProtocol
│   ├── capabilities/
│   │   └── default.json     # ACL minimal permissions
│   └── src/
│       ├── lib.rs           # Registrasi plugin, state, tray, commands, media listener
│       ├── db/
│       │   ├── mod.rs       # Init connection & schema migrations
│       │   └── queries.rs   # CRUD functions (rusqlite)
│       ├── commands/        # todo.rs, notes.rs, schedule.rs, system.rs, shortcuts.rs, media.rs
│       ├── media/           # OS Media Session (event-driven listener)
│       │   ├── mod.rs       # MediaState struct & emitter ke frontend
│       │   ├── windows.rs   # WinRT SMTC (GlobalSystemMediaTransportControlsSessionManager)
│       │   ├── linux.rs     # MPRIS D-Bus (mpris / zbus crate)
│       │   └── macos.rs     # MediaRemote / AppleScript fallback (graceful degradation)
│       ├── auth/            # oauth.rs (PKCE loopback), keyring.rs (+ fallback)
│       └── wallpaper/       # Feature-flagged OS hooks
│           ├── mod.rs
│           ├── windows.rs   # Win32 WorkerW
│           ├── linux.rs     # gtk-layer-shell (KeyboardMode::OnDemand) / X11
│           └── macos.rs     # NSWindow (kCGDesktopWindowLevel + canBecomeKey)
└── .github/workflows/
    └── release.yml          # Multi-OS build matrix + cargo/pnpm audit
```
