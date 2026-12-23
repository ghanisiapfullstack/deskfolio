# DESIGN.md — Editorial Glassmorphism System

Aesthetic direction: **calm editorial print meets architectural frosted glass**. High typographic hierarchy, generous whitespace, hairline borders (`1px`), restrained single-accent palettes, and zero neon/glow/SaaS clutter.

---

## 1. The 6 Final Theme Palettes

All themes expose identical CSS custom properties via `[data-theme="<id>"]` on `:root`.

| Theme ID | Mood | Canvas Gradient | Surface RGB (Glass) | Ink Primary | Ink Muted | Accent | Border |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `soft-daylight` | Warm sunlit linen (default) | `#EFECE6` → `#E3DCD0` | `255, 253, 249` | `#1E1D1A` | `#6D6860` | `#B45E38` (terracotta) | `rgba(30,29,26,0.10)` |
| `charcoal` | Neutral architectural dark | `#111316` → `#191C22` | `26, 29, 35` | `#F1F0EC` | `#8F95A0` | `#8CA7C9` (mist steel) | `rgba(255,255,255,0.10)` |
| `floating-glass` | Apple Clear Glass (achromatic) | `transparent` (Tauri OS desktop) / neutral architectural stone (browser) | `255, 255, 255` | `#141416` | `#545458` | `#1D1D1F` (obsidian neutral) | `rgba(255,255,255,0.56)` |
| `nordic-mist` | Cool Scandinavian slate | `#DDE6EE` → `#CBD8E4` | `247, 251, 254` | `#182734` | `#586E82` | `#356A8E` (fjord steel) | `rgba(24,39,52,0.11)` |
| `swiss-eink` | Stark monochrome editorial | `#F5F5F2` → `#EDEDEA` | `253, 253, 251` | `#111111` | `#5A5A5A` | `#C93A2B` (vermilion) | `rgba(17,17,17,0.18)` |
| `matcha-paper` | Calm organic sage washi | `#E2E9DC` → `#D2DEC8` | `247, 251, 244` | `#1D2B21` | `#5B6D5F` | `#4A7850` (matcha) | `rgba(29,43,33,0.12)` |

### Atmospheric Depth
- Each theme includes subtle, low-contrast radial paper/light washes (no vivid purple/rainbow gradients) plus a subtle wallpaper dim overlay controlled by `--wallpaper-dim`.
- Glass panels use `background-color: rgba(var(--surface-rgb), var(--glass-opacity))` paired with `backdrop-filter: blur(var(--glass-blur))` and `border-radius: var(--glass-radius)`.

---

## 2. Typography Pairings (`[data-font="<id>"]`)

Offline-first font stacks with crisp editorial web-font enhancements when available, graceful local fallback always:

| Font ID | Display / Clock / Headings | Body UI | Mono / Tabular Data |
| :--- | :--- | :--- | :--- |
| `editorial-serif` | `'Instrument Serif', 'Iowan Old Style', Georgia, serif` | `'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif` | `'JetBrains Mono', ui-monospace, monospace` |
| `clean-sans` | `'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif` | `'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif` | `'JetBrains Mono', ui-monospace, monospace` |
| `monospace` | `'JetBrains Mono', ui-monospace, monospace` | `'JetBrains Mono', ui-monospace, monospace` | `'JetBrains Mono', ui-monospace, monospace` |

### Type Scale & Rhythm
- **Clock Display:** `clamp(3.25rem, 4.4vw, 4.75rem)`, `font-variant-numeric: tabular-nums`, tight tracking (`-0.03em`).
- **Widget Label (Eyebrow):** `11px`, uppercase, `0.12em` letter-spacing, muted ink.
- **Card Heading / Event Title:** `14px–15px`, weight `500–600`, tight leading (`1.3`).
- **Body / Notes:** `13.5px`, leading `1.7` (aligns cleanly with ruled notebook lines at `24px` vertical pitch).
- **Micro Metadata / Timestamps:** `11.5px`, `tabular-nums`, muted ink.

---

## 3. Spatial Grid & Layout Grammar

- **Viewport:** `100vw x 100vh`, `overflow: hidden` on desktop; `16px` outer padding (`12px` gap between columns and stacked widgets).
- **TopBar:** Compact `44px` height, single horizontal row with greeting/date/weather (no duplicate clock), Next Event pill, App Shortcuts dock (max 6 + `+` trigger), To-Do counter, Edit Layout button, quick theme cycle, Wallpaper Mode eye toggle, and Theme Studio gear button.
- **4-Column Bento Board:**
  `grid-template-columns: minmax(230px, 0.95fr) minmax(260px, 1.05fr) minmax(260px, 1.05fr) minmax(280px, 1.1fr)`
  Responsive fallback below `1180px` (`2 columns`) and `700px` (`1 column`).
- **Theme Studio:** Non-blocking right slide-over (`340px` width), no backdrop dimming so live edits remain fully legible.

---

## 4. Interaction & GPU Motion Rules

- **Compositor-only animations:** Animate only `transform` and `opacity`. Never animate `filter: blur()`, `box-shadow`, `width`, or `height` on recurring ticks.
- **Clock:**
  - `slot-roll`: Vertical digit roll via `transform: translateY(...)` + `opacity` (240ms cubic-bezier) on minute (or optional second) change.
  - `breathing-colon`: Gentle opacity pulse on `:` (`2.6s ease-in-out`) paired with a thin day-progress bar using `transform: scaleX(...)`.
- **Drag-and-Drop (Edit Layout Mode):**
  - Locked by default (`user-select: text` fully functional inside Notes, To-Do, Schedule, Lyrics).
  - Edit mode reveals hairline dashed card frame, `⋮⋮` drag handle, eye visibility button, and dashed dropzone targets for empty columns.
- **Reduced Motion:** Honor `@media (prefers-reduced-motion: reduce)` by disabling keyframe pulses and transitions.
