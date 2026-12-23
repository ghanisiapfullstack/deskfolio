# Development Roadmap (Vertical Slices)

## Slice 1 — Scaffold, UI 4-Kolom & Drag-and-Drop Board (Mock Data)
- **Fokus:** Init proyek Tauri v2 (`pnpm create tauri-app`), pasang Tailwind, Zustand, dan `@dnd-kit`. Migrasi layout 4-kolom, 6 tema final, Theme Studio non-blocking, Clock widget, dan UI widget `NowPlaying` (mock).
- **DoD:**
  - `pnpm dev` dan `pnpm tauri dev` jalan tanpa error.
  - Ganti 6 tema via klik dan `[` / `]` mulus.
  - Mode **Edit Layout** memungkinkan *drag-and-drop* widget dalam satu kolom maupun antar-kolom; saat terkunci, teks di Notes/To-Do bisa diseleksi normal.
  - Semua widget tampil menggunakan mock data dari `src/services/ipc.ts`.

## Slice 2 — Local CRUD (SQLite & JSON Store)
- **Fokus:** Implementasi `rusqlite` + migrasi di Rust, `tauri-plugin-store` untuk settings (termasuk susunan `layout.columns`), dan sambungkan semua widget ke Rust via `ipc.ts`.
- **DoD:**
  - Tambah/edit/hapus To-Do (termasuk Undo Toast) persisten setelah app di-restart.
  - Notes auto-save dengan debounce 500–800 ms.
  - Jadwal lokal CRUD jalan.
  - Perubahan tema, slider kaca, dan susunan *drag-and-drop* persisten.
  - Export/Import JSON, Reset Layout, dan Reset Defaults berfungsi.

## Slice 3 — Native Bridge & Media Wallpaper
- **Fokus:** Upload wallpaper lokal (`asset://`), App Shortcuts (`tauri-plugin-opener`), System HUD (`sysinfo`), Pomodoro + ambient sound, dan System Tray.
- **DoD:**
  - Upload gambar menyalin file ke `app_data_dir/wallpapers/` dan tampil tanpa Base64.
  - Klik shortcut / tekan `Alt+1..6` benar-benar membuka aplikasi/folder target.
  - CPU/RAM tampil dan update tiap 2–3 detik.
  - Ikon System Tray muncul dengan menu Theme Studio, Edit Layout, Wallpaper Mode, dan Quit.

## Slice 4 — Live Music / OS Media Session (BARU)
- **Fokus:** Implementasi `src-tauri/src/media/` untuk membaca sesi media aktif secara *event-driven* (Windows SMTC & Linux MPRIS terlebih dahulu, macOS fallback), tombol kontrol, temp artwork cache, dan fetch *synced lyrics* opsional (LRCLIB).
- **DoD:**
  - Putar lagu/video di Apple Music, Spotify, atau YouTube browser → judul, artis, sumber, dan artwork muncul otomatis di widget `NowPlaying`.
  - Tombol Play/Pause, Next, dan Prev mengontrol media asli di OS.
  - *Progress bar* berjalan mulus via interpolasi lokal dan berhenti saat di-pause.
  - Toggle lirik menampilkan lirik jika tersedia, atau *empty state* bersih jika tidak ada.

## Slice 5 — Google Cloud Integration (Read-Only + Cache)
- **Fokus:** OAuth 2.0 + PKCE (local loopback server di Rust), `keyring` (+ encrypted fallback), sinkronisasi **Google Calendar** lebih dulu, lalu **Gmail** (Testing Mode / BYOK).
- **DoD:**
  - User bisa login Google lewat browser dan token tersimpan aman.
  - Event Google Calendar masuk ke *Today's Schedule* dan tetap terbaca saat offline.
  - Gmail tampil di Tabbed Hub (dengan opsi input BYOK Client ID).

## Slice 6 — OS Wallpaper Hook, Auto-Pause & CI/CD
- **Fokus:** Modul `wallpaper/` di belakang feature flag (Windows `WorkerW`, Linux `gtk-layer-shell` / X11, macOS `NSWindow`), Smart Auto-Pause (termasuk menjeda interpolasi progress bar musik), dan `.github/workflows/release.yml`.
- **DoD:**
  - Mode jendela *frameless fullscreen* tetap jadi default aman.
  - Toggle wallpaper hook bisa diuji per OS tanpa merusak input klik/ketik.
  - Animasi & polling `sysinfo` berhenti saat aplikasi fullscreen aktif.
  - `pnpm tauri build` sukses lokal, dan GitHub Actions menghasilkan binary 3 OS.
