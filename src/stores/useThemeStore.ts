import { create } from "zustand";
import { DEFAULT_DASHBOARD_SETTINGS } from "../services/ipc";
import { useLayoutStore } from "./useLayoutStore";
import type {
  AppShortcut,
  ClockStyle,
  DashboardSettings,
  FontPairingId,
  GlassSettings,
  HubTabId,
  ThemeId,
} from "../types";

export const ALL_HUB_TABS: HubTabId[] = ["inbox", "focus", "system"];

function normalizeHubTabs(
  tabs: HubTabId[] | undefined,
  fallback: HubTabId[]
): HubTabId[] {
  if (!Array.isArray(tabs)) {
    return fallback.length > 0 ? [...fallback] : ["inbox"];
  }
  const allowed = new Set<HubTabId>(tabs.filter((tab) => ALL_HUB_TABS.includes(tab)));
  const ordered = ALL_HUB_TABS.filter((tab) => allowed.has(tab));
  if (ordered.length > 0) {
    return ordered;
  }
  return fallback.length > 0 ? [...fallback] : ["inbox"];
}

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatchBg: string;
  swatchSurface: string;
  swatchAccent: string;
  isDark: boolean;
  defaultGlass: GlassSettings;
  defaultWallpaperDim: number;
  defaultFont: FontPairingId;
}

export const THEME_LIST: ThemeMeta[] = [
  {
    id: "soft-daylight",
    name: "Soft Daylight",
    subtitle: "Warm linen daylight",
    swatchBg: "#EAE4DA",
    swatchSurface: "#FFFDF9",
    swatchAccent: "#B45E38",
    isDark: false,
    defaultGlass: { blur: 16, opacity: 0.72, radius: 20 },
    defaultWallpaperDim: 0.12,
    defaultFont: "editorial-serif",
  },
  {
    id: "charcoal",
    name: "Charcoal",
    subtitle: "Neutral architectural dark",
    swatchBg: "#14161A",
    swatchSurface: "#22262E",
    swatchAccent: "#8CA7C9",
    isDark: true,
    defaultGlass: { blur: 18, opacity: 0.78, radius: 18 },
    defaultWallpaperDim: 0.25,
    defaultFont: "clean-sans",
  },
  {
    id: "floating-glass",
    name: "Floating Glass",
    subtitle: "Apple clear crystal glass",
    swatchBg: "#DFDDD7",
    swatchSurface: "#FFFFFF",
    swatchAccent: "#1D1D1F",
    isDark: false,
    defaultGlass: { blur: 26, opacity: 0.48, radius: 22 },
    defaultWallpaperDim: 0.06,
    defaultFont: "clean-sans",
  },
  {
    id: "nordic-mist",
    name: "Nordic Mist",
    subtitle: "Cool slate & steel",
    swatchBg: "#DCE6EE",
    swatchSurface: "#F7FBFE",
    swatchAccent: "#356A8E",
    isDark: false,
    defaultGlass: { blur: 18, opacity: 0.68, radius: 20 },
    defaultWallpaperDim: 0.14,
    defaultFont: "clean-sans",
  },
  {
    id: "swiss-eink",
    name: "Swiss E-Ink",
    subtitle: "Monochrome editorial",
    swatchBg: "#F2F2EF",
    swatchSurface: "#FFFFFF",
    swatchAccent: "#C93A2B",
    isDark: false,
    defaultGlass: { blur: 0, opacity: 0.96, radius: 6 },
    defaultWallpaperDim: 0.0,
    defaultFont: "editorial-serif",
  },
  {
    id: "matcha-paper",
    name: "Matcha Paper",
    subtitle: "Organic sage washi",
    swatchBg: "#E1E9DA",
    swatchSurface: "#F7FBF4",
    swatchAccent: "#4A7850",
    isDark: false,
    defaultGlass: { blur: 14, opacity: 0.76, radius: 18 },
    defaultWallpaperDim: 0.1,
    defaultFont: "editorial-serif",
  },
];

function getThemePreset(themeId: ThemeId): ThemeMeta {
  return THEME_LIST.find((item) => item.id === themeId) ?? THEME_LIST[0];
}

interface ThemeStoreState {
  displayName: string;
  weatherLocation: string;
  theme: ThemeId;
  glass: GlassSettings;
  wallpaperFilename: string | null;
  wallpaperDim: number;
  wallpaperPreviewUrl: string | null;
  font: FontPairingId;
  clockStyle: ClockStyle;
  showSeconds: boolean;
  hubTabs: HubTabId[];
  googleClientId: string;
  outlookClientId: string;
  wallpaperHookEnabled: boolean;
  isThemeStudioOpen: boolean;
  themeStudioFocusSection: "accounts" | null;
  isWallpaperMode: boolean;
  isShortcutsModalOpen: boolean;
  shortcuts: AppShortcut[];

  setDisplayName: (name: string) => void;
  setWeatherLocation: (location: string) => void;
  setTheme: (theme: ThemeId) => void;
  cycleTheme: (direction: 1 | -1) => void;
  setGlass: (partial: Partial<GlassSettings>) => void;
  setWallpaperFilename: (filename: string | null) => void;
  setWallpaperDim: (dim: number) => void;
  setWallpaperPreviewUrl: (url: string | null) => void;
  setFont: (font: FontPairingId) => void;
  setClockStyle: (style: ClockStyle) => void;
  setShowSeconds: (show: boolean) => void;
  toggleHubTab: (tab: HubTabId) => void;
  setGoogleClientId: (id: string) => void;
  setOutlookClientId: (id: string) => void;
  setWallpaperHookEnabled: (enabled: boolean) => void;
  setThemeStudioOpen: (open: boolean) => void;
  openThemeStudioToSection: (section: "accounts") => void;
  clearThemeStudioFocusSection: () => void;
  toggleThemeStudio: () => void;
  setWallpaperMode: (enabled: boolean) => void;
  toggleWallpaperMode: () => void;
  setShortcutsModalOpen: (open: boolean) => void;
  addShortcut: (shortcut: Omit<AppShortcut, "id">) => void;
  updateShortcut: (id: string, patch: Partial<Omit<AppShortcut, "id">>) => void;
  removeShortcut: (id: string) => void;
  moveShortcut: (id: string, direction: -1 | 1) => void;
  applySettings: (settings: Partial<DashboardSettings>) => void;
}

export const useThemeStore = create<ThemeStoreState>((set) => ({
  displayName: DEFAULT_DASHBOARD_SETTINGS.displayName,
  weatherLocation: DEFAULT_DASHBOARD_SETTINGS.weatherLocation,
  theme: DEFAULT_DASHBOARD_SETTINGS.theme,
  glass: { ...DEFAULT_DASHBOARD_SETTINGS.glass },
  wallpaperFilename: DEFAULT_DASHBOARD_SETTINGS.wallpaper.filename,
  wallpaperDim: DEFAULT_DASHBOARD_SETTINGS.wallpaper.dim,
  wallpaperPreviewUrl: null,
  font: DEFAULT_DASHBOARD_SETTINGS.font,
  clockStyle: DEFAULT_DASHBOARD_SETTINGS.clockStyle,
  showSeconds: DEFAULT_DASHBOARD_SETTINGS.showSeconds,
  hubTabs: [...DEFAULT_DASHBOARD_SETTINGS.hubTabs],
  googleClientId: DEFAULT_DASHBOARD_SETTINGS.googleClientId,
  outlookClientId: DEFAULT_DASHBOARD_SETTINGS.outlookClientId,
  wallpaperHookEnabled: DEFAULT_DASHBOARD_SETTINGS.wallpaperHookEnabled,
  isThemeStudioOpen: false,
  themeStudioFocusSection: null,
  isWallpaperMode: false,
  isShortcutsModalOpen: false,
  shortcuts: structuredClone(DEFAULT_DASHBOARD_SETTINGS.shortcuts),

  setDisplayName: (displayName) => set({ displayName }),

  setWeatherLocation: (weatherLocation) => set({ weatherLocation }),

  setTheme: (theme) => {
    const preset = getThemePreset(theme);
    set({
      theme,
      glass: { ...preset.defaultGlass },
      wallpaperDim: preset.defaultWallpaperDim,
      font: preset.defaultFont,
    });
  },

  cycleTheme: (direction) =>
    set((state) => {
      const idx = THEME_LIST.findIndex((t) => t.id === state.theme);
      const nextIdx = (idx + direction + THEME_LIST.length) % THEME_LIST.length;
      const preset = THEME_LIST[nextIdx];
      return {
        theme: preset.id,
        glass: { ...preset.defaultGlass },
        wallpaperDim: preset.defaultWallpaperDim,
        font: preset.defaultFont,
      };
    }),

  setGlass: (partial) =>
    set((state) => ({ glass: { ...state.glass, ...partial } })),

  setWallpaperFilename: (wallpaperFilename) => set({ wallpaperFilename }),

  setWallpaperDim: (dim) =>
    set({ wallpaperDim: Math.max(0, Math.min(0.65, dim)) }),

  setWallpaperPreviewUrl: (url) => set({ wallpaperPreviewUrl: url }),

  setFont: (font) => set({ font }),

  setClockStyle: (clockStyle) => set({ clockStyle }),

  setShowSeconds: (showSeconds) => set({ showSeconds }),

  toggleHubTab: (tab) =>
    set((state) => {
      const isEnabled = state.hubTabs.includes(tab);
      if (isEnabled) {
        if (state.hubTabs.length <= 1) {
          return state;
        }
        return {
          hubTabs: state.hubTabs.filter((item) => item !== tab),
        };
      }
      const nextSet = new Set<HubTabId>([...state.hubTabs, tab]);
      return {
        hubTabs: ALL_HUB_TABS.filter((item) => nextSet.has(item)),
      };
    }),

  setGoogleClientId: (googleClientId) => set({ googleClientId }),

  setOutlookClientId: (outlookClientId) => set({ outlookClientId }),

  setWallpaperHookEnabled: (wallpaperHookEnabled) =>
    set({ wallpaperHookEnabled }),

  setThemeStudioOpen: (open) =>
    set((state) => ({
      isThemeStudioOpen: open,
      themeStudioFocusSection: open ? state.themeStudioFocusSection : null,
    })),

  openThemeStudioToSection: (section) =>
    set({
      isThemeStudioOpen: true,
      themeStudioFocusSection: section,
    }),

  clearThemeStudioFocusSection: () => set({ themeStudioFocusSection: null }),

  toggleThemeStudio: () =>
    set((state) => {
      const nextOpen = !state.isThemeStudioOpen;
      return {
        isThemeStudioOpen: nextOpen,
        themeStudioFocusSection: nextOpen
          ? state.themeStudioFocusSection
          : null,
      };
    }),

  setWallpaperMode: (enabled) =>
    set((state) => {
      if (enabled) {
        useLayoutStore.getState().setEditLayoutMode(false);
      }
      return {
        isWallpaperMode: enabled,
        isThemeStudioOpen: enabled ? false : state.isThemeStudioOpen,
      };
    }),

  toggleWallpaperMode: () =>
    set((state) => {
      const enteringWallpaperMode = !state.isWallpaperMode;
      if (enteringWallpaperMode) {
        useLayoutStore.getState().setEditLayoutMode(false);
      }
      return {
        isWallpaperMode: enteringWallpaperMode,
        isThemeStudioOpen: enteringWallpaperMode ? false : state.isThemeStudioOpen,
      };
    }),

  setShortcutsModalOpen: (open) => set({ isShortcutsModalOpen: open }),

  addShortcut: (shortcut) =>
    set((state) => {
      if (state.shortcuts.length >= 6) return state;
      return {
        shortcuts: [
          ...state.shortcuts,
          { ...shortcut, id: `sc-${Date.now()}` },
        ],
      };
    }),

  updateShortcut: (id, patch) =>
    set((state) => ({
      shortcuts: state.shortcuts.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    })),

  removeShortcut: (id) =>
    set((state) => ({
      shortcuts: state.shortcuts.filter((s) => s.id !== id),
    })),

  moveShortcut: (id, direction) =>
    set((state) => {
      const idx = state.shortcuts.findIndex((s) => s.id === id);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= state.shortcuts.length) {
        return state;
      }
      const next = [...state.shortcuts];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { shortcuts: next };
    }),

  applySettings: (settings) =>
    set((state) => ({
      displayName:
        typeof settings.displayName === "string"
          ? settings.displayName
          : state.displayName,
      weatherLocation:
        typeof settings.weatherLocation === "string"
          ? settings.weatherLocation
          : state.weatherLocation,
      theme: settings.theme ?? state.theme,
      glass: settings.glass ? { ...state.glass, ...settings.glass } : state.glass,
      wallpaperFilename: settings.wallpaper
        ? (settings.wallpaper.filename ?? null)
        : state.wallpaperFilename,
      wallpaperDim: settings.wallpaper?.dim ?? state.wallpaperDim,
      font: settings.font ?? state.font,
      clockStyle: settings.clockStyle ?? state.clockStyle,
      showSeconds: settings.showSeconds ?? state.showSeconds,
      hubTabs: settings.hubTabs
        ? normalizeHubTabs(settings.hubTabs, state.hubTabs)
        : state.hubTabs,
      googleClientId:
        typeof settings.googleClientId === "string"
          ? settings.googleClientId
          : state.googleClientId,
      outlookClientId:
        typeof settings.outlookClientId === "string"
          ? settings.outlookClientId
          : state.outlookClientId,
      wallpaperHookEnabled:
        typeof settings.wallpaperHookEnabled === "boolean"
          ? settings.wallpaperHookEnabled
          : state.wallpaperHookEnabled,
      shortcuts: settings.shortcuts
        ? structuredClone(settings.shortcuts).slice(0, 6)
        : state.shortcuts,
    })),
}));
