# Project Context: Desktop Wallpaper Dashboard

Aplikasi desktop utility lintas OS (Windows, Linux, macOS) bergaya **editorial glassmorphism** dengan layout **4-kolom Bento** yang bisa dikustomisasi (*drag-and-drop*). Konsep utama: **local-first**, ringan untuk berjalan 24/7, dan tanpa backend server perantara.

## Tech Stack (Locked)
- **Framework:** Tauri v2 (Rust backend + OS WebView)
- **Frontend:** Vite + React + TypeScript + Tailwind CSS
- **State Management:** Zustand
- **Drag & Drop:** `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`
- **Local Storage:**
  - `rusqlite` (Rust) untuk data CRUD & cache (To-Do, Notes, Schedule, Calendar/Gmail cache, Pomodoro logs)
  - `tauri-plugin-store` (JSON) untuk konfigurasi ringan (tema aktif, slider kaca, layout board, visibilitas widget, App Shortcuts)
- **Media & Wallpaper:** File gambar fisik di `app_data_dir/wallpapers/`, dimuat via `convertFileSrc()` (`asset://`)
- **OS Utilities:** `tauri-plugin-opener`, `sysinfo`, `keyring` (+ encrypted file fallback), OS Media Session (Windows SMTC, Linux MPRIS, macOS MediaRemote/AppleScript fallback)
- **CI/CD:** GitHub Actions (`tauri-apps/tauri-action`)

## Reference Docs & Assets
Selalu baca dokumen terkait sebelum menulis kode untuk fitur baru:
- `DESIGN.md` — Token visual, 6 palet tema editorial, tipografi, glassmorphism, & aturan motion
- `docs/PRD.md` — Spesifikasi UI, 6 tema final, widget, & interaksi
- `docs/ARCHITECTURE.md` — Struktur folder, skema DB, JSON, & kontrak IPC
- `docs/ROADMAP.md` — Fase development (kerjakan satu slice per sesi)
- `docs/references/` — File HTML prototipe & screenshot referensi visual (jika ada)

## Hard Rules for AI Agent

### 1. Security & Permissions
- **DILARANG** membuat Tauri command yang mengeksekusi raw shell string (`cmd /c`, `sh -c`, `bash -c`).
- Gunakan `tauri-plugin-opener` dengan validasi path/URL ketat untuk App Shortcuts.
- Daftarkan semua izin secara minimal di `src-tauri/capabilities/default.json` (ACL principle).
- **DILARANG** menyimpan OAuth token dalam bentuk plaintext di JSON/SQLite. Gunakan `keyring` (dengan fallback terenkripsi jika Secret Service daemon tidak aktif di Linux).

### 2. Data & Storage
- **DILARANG** menyimpan gambar wallpaper atau album artwork sebagai string Base64 permanen di JSON atau SQLite.
- **DILARANG** menaruh query SQL langsung di frontend React. Semua akses SQLite wajib melalui Tauri command di Rust (`src-tauri/src/db/`).
- **DILARANG** menggunakan `localStorage` untuk data utama (To-Do, Notes, Theme, Layout).
- Semua auto-save teks (terutama Notes) wajib memakai **debounce 500–800 ms** sebelum memanggil `invoke()`.

### 3. Frontend & Performance (24/7 Wallpaper)
- Semua pemanggilan `invoke()` dan `listen()` wajib dibungkus di dalam `src/services/ipc.ts` (IPC Adapter). Komponen UI tidak boleh memanggil `@tauri-apps/api/core` secara langsung.
- Sediakan mock fallback ringan di `src/services/ipc.ts` jika berjalan di browser biasa (`!window.__TAURI_INTERNALS__`) agar UI bisa diuji cepat lewat `pnpm dev`.
- Animasi jam, *drag-and-drop*, dan transisi UI **hanya boleh** menganimasikan `transform` dan `opacity` (GPU-composited). Hindari animasi `filter: blur()` atau `box-shadow` setiap detik.
- Default pembaruan jam adalah **per menit** (detik opsional).
- **Live Music:** Gunakan Tauri Events (event-driven dari Rust) saat lagu/status berubah. Interpolasi *progress bar* dilakukan lokal di frontend hanya saat `status === 'playing'`, dan berhenti saat *Smart Auto-Pause* aktif.
- **Drag-and-Drop:** Grid wajib **locked by default**. Hanya boleh di-drag saat `isEditLayoutMode === true` agar tidak mengganggu seleksi teks.

### 4. Scope & Scope Creep Guard
- Tema final hanya **6**: `soft-daylight`, `charcoal`, `floating-glass`, `nordic-mist`, `swiss-eink`, `matcha-paper`. Jangan tambahkan tema di luar 6 daftar tersebut tanpa izin user.
- Kartu **Quotes** sudah diganti menjadi **Clock** utama. Hapus jam kecil di pojok kiri atas (ganti dengan info ringkas tanggal/cuaca/AQI) agar tidak ada dua jam.
- Untuk MVP, jendela berjalan sebagai **frameless fullscreen window**. Modul `wallpaper/` (OS hook belakang ikon) adalah **feature-flagged** dan dikerjakan di fase akhir.
- Untuk Google API: prioritaskan **Google Calendar** (Read-Only). **Gmail API** wajib memakai Testing Mode / opsi BYOK (`Client ID` milik user).

### 5. Workflow & Coding Style
- Kerjakan **satu Vertical Slice** sesuai `docs/ROADMAP.md`. Jangan ubah file di luar cakupan slice tanpa izin.
- Pisahkan perubahan besar antara frontend (`src/`) dan backend (`src-tauri/`) jika mulai muncul error kompilasi.
- Setelah selesai mengedit, sebutkan file apa saja yang diubah dan cara memverifikasinya.
- Jalankan `cargo check` setiap kali mengubah file Rust di `src-tauri/`.
