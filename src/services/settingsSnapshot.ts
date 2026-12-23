import { useLayoutStore } from "../stores/useLayoutStore";
import { useMediaStore } from "../stores/useMediaStore";
import { useThemeStore } from "../stores/useThemeStore";
import type { DashboardSettings } from "../types";

export function buildCurrentSettingsSnapshot(): DashboardSettings {
  const themeState = useThemeStore.getState();
  const layoutState = useLayoutStore.getState();
  const mediaState = useMediaStore.getState();

  return {
    displayName: themeState.displayName,
    weatherLocation: themeState.weatherLocation,
    theme: themeState.theme,
    glass: { ...themeState.glass },
    wallpaper: {
      filename: themeState.wallpaperFilename,
      dim: themeState.wallpaperDim,
    },
    font: themeState.font,
    clockStyle: themeState.clockStyle,
    showSeconds: themeState.showSeconds,
    showLyricsPanel: mediaState.showLyricsPanel,
    hiddenWidgets: [...layoutState.hiddenWidgets],
    hubTabs: [...themeState.hubTabs],
    googleClientId: themeState.googleClientId,
    outlookClientId: themeState.outlookClientId,
    wallpaperHookEnabled: themeState.wallpaperHookEnabled,
    layout: {
      columns: [
        [...layoutState.columns[0]],
        [...layoutState.columns[1]],
        [...layoutState.columns[2]],
        [...layoutState.columns[3]],
      ],
    },
    shortcuts: themeState.shortcuts.map((s) => ({ ...s })),
  };
}
