# PRD — Desktop Wallpaper Dashboard

## 1. Tujuan Produk
Membangun dasbor produktivitas harian yang berfungsi sebagai wallpaper desktop interaktif. Aplikasi harus terasa seperti *home base* yang tenang, cepat dibuka, bisa dikustomisasi susunannya (*drag-and-drop*), bekerja 100% offline untuk data pribadi, dan hemat daya saat berjalan terus-menerus di latar belakang.

## 2. Target Platform
- **Windows:** `.exe` (NSIS) / `.msi`
- **Linux:** `.AppImage`, `.deb`, `.rpm` (Wayland & X11)
- **macOS:** `.dmg` (Apple Silicon & Intel)

## 3. Prinsip Desain & Visual
- **Gaya:** Editorial glassmorphism, minim distraksi, tipografi kuat, *whitespace* lega.
- **Layout:** Layar penuh (`100vw x 100vh`) dengan grid **4-kolom Bento** (`minmax(230px, 0.95fr)` hingga `minmax(300px, 1.1fr)`).
- **Theme Studio:** Panel pengaturan di sisi kanan yang **non-blocking** (tidak menggelapkan latar belakang) agar user bisa melihat perubahan secara *real-time*. Mendukung navigasi keyboard `[` dan `]`.

## 4. Daftar 6 Tema Final
1. **Soft Daylight** — Terang hangat (basis default).
2. **Charcoal** — Gelap netral.
3. **Floating Glass** — Kanvas transparan polos sehingga kartu kaca melayang langsung di atas wallpaper desktop OS.
4. **Nordic Mist** — Terang sejuk bernuansa biru keabuan pucat & *steel blue*.
5. **Swiss E-Ink** — Monokrom editorial hitam-putih-abu dengan satu aksen tunggal untuk penanda aktif.
6. **Matcha Paper** — Hijau sage pucat organik yang terang dan rileks.

## 5. Spesifikasi Fitur & Widget

### A. Top Bar
- **Kiri:** Sapaan, tanggal, dan info ringkas cuaca/AQI (tanpa jam kecil agar tidak dobel dengan widget Clock).
- **Tengah-Kiri:** Pil jadwal terdekat (`Next: [Event] · [Time]`).
- **Sebelah Pil:** **Customizable App Shortcuts Dock** (maks. 6 ikon, tooltip + hotkey `Alt+1`–`Alt+6`, tombol `+` untuk modal edit/tambah/hapus/urutkan ikon).
- **Kanan:** Counter progres To-Do hari ini, tombol **Edit Layout** (toggle *drag-and-drop*), quick toggle tema, tombol **Wallpaper Mode** (menyembunyikan kontrol input), dan ikon roda gigi (**Theme Studio**).

### B. Customizable Drag-and-Drop Board
- **Default Locked:** Dalam mode normal, widget tidak bisa digeser agar seleksi teks dan klik di dalam widget aman.
- **Edit Layout Mode:** Saat diaktifkan, setiap widget menampilkan *drag handle* (`⋮⋮`) di header, border putus-putus tipis, dan tombol sembunyikan (mata).
- **Interaksi:** User bisa mengubah urutan widget di dalam satu kolom maupun memindahkan widget antar-kolom (4 kolom).
- **Persistensi:** Susunan kolom & urutan widget tersimpan otomatis di `settings.json` dan ikut terekspor/terimpor saat *backup* JSON. Tersedia tombol **Reset Layout**.

### C. Daftar Widget (Default 4-Kolom)
1. **Clock Widget** (pengganti Quotes): Jam utama besar dengan pilihan animasi ringan (*Vertical Slot Roll* atau *Breathing Colon + Day Progress Bar*; update per menit).
2. **Summary & Notes:** Catatan bergaris ala buku catatan, auto-save (debounce 500–800 ms), dukungan Markdown dasar.
3. **Today's Schedule:** Daftar agenda harian 2-baris (rentang waktu di atas, judul lengkap di bawah, badge *Up next*), plus input cepat jadwal lokal di bawah.
4. **To-Do List:** CRUD penuh, filter 1-baris (*All*, *Due soon*, *Work*, *Personal*), checkbox, dan notifikasi **Undo Toast** saat menghapus tugas.
5. **Live Music / Now Playing Widget (BARU):**
   - Membaca media aktif dari sistem OS (Apple Music, Spotify, YouTube di browser, dll.).
   - **Tampilan Compact (1 kolom):** Album artwork, judul, artis/channel, lencana sumber (mis. `YouTube`, `Apple Music`), *progress bar* dengan waktu berjalan & sisa waktu (`1:24:48` / `-26:35`), serta tombol kontrol (*Previous*, *Play/Pause*, *Next*).
   - **Synced Lyrics (Opsional / Toggle):** Jika user membuka mode expanded/lyrics, tampilkan panel lirik tersinkronisasi (via API publik LRCLIB tanpa API key). Jika media tidak memiliki lirik (mis. video YouTube/podcast), tampilkan *empty state* bersih (*"No synced lyrics for this song"*) atau sembunyikan otomatis.
   - **Idle State:** Jika tidak ada media yang diputar, tampilkan state minimalis yang tenang (atau opsi sembunyikan otomatis).
6. **Mini Monthly Calendar:** Navigasi bulan, penanda titik untuk hari yang memiliki *Plan*, *Task*, atau *Focus*.
7. **Tabbed Hub:**
   - *Calendar / Gmail:* Read-only sync dari Google API + local cache.
   - *Focus (Pomodoro):* Timer 25/5 atau 50/10 + ambient sound generator (Rain & Brown Noise via Web Audio API) dengan slider volume.
   - *System HUD:* Monitor CPU, RAM, storage, dan network (polling tiap 2–3 detik).

### D. Theme Studio & Kustomisasi
- Grid 2-kolom untuk 6 preset tema.
- Upload gambar wallpaper lokal + slider *Wallpaper Dim*.
- Slider efek kaca: *Blur*, *Opacity*, *Border Radius*.
- Pilihan pasangan font (*Editorial Serif*, *Clean Sans*, *Monospace*).
- Toggle visibilitas per widget + tombol masuk **Edit Layout** & **Reset Layout**.
- **Export / Import JSON** untuk backup & pindah konfigurasi antar-OS.
- Tombol **Reset Defaults**.

### E. UX Desktop & Performa
- **System Tray:** Akses cepat ke Theme Studio, Edit Layout, toggle Wallpaper Mode, dan Quit.
- **Smart Auto-Pause:** Menjeda animasi, interpolasi *progress bar* musik, dan polling `sysinfo` saat ada aplikasi fullscreen aktif atau laptop dalam mode baterai rendah.
