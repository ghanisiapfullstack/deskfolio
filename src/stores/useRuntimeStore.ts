import { create } from "zustand";
import {
  checkForUpdates,
  getAutoPauseState,
  getWallpaperHookStatus,
  installAvailableUpdate,
  isTauriRuntime,
  setWallpaperHookEnabled,
} from "../services/ipc";
import type {
  AutoPauseState,
  UpdateCheckResult,
  WallpaperHookStatus,
} from "../types";

interface RuntimeStoreState {
  isAutoPaused: boolean;
  autoPauseReason: string | null;
  wallpaperHook: WallpaperHookStatus;
  updateResult: UpdateCheckResult | null;
  isCheckingUpdates: boolean;
  isInstallingUpdate: boolean;

  setAutoPauseState: (state: AutoPauseState) => void;
  setWallpaperHook: (status: WallpaperHookStatus) => void;
  hydrateRuntime: () => Promise<void>;
  toggleWallpaperHook: (enabled: boolean) => Promise<WallpaperHookStatus>;
  checkUpdates: () => Promise<UpdateCheckResult>;
  installUpdate: () => Promise<string>;
}

const DEFAULT_WALLPAPER_HOOK: WallpaperHookStatus = {
  supported: false,
  active: false,
  platform: isTauriRuntime() ? "desktop" : "browser",
  note: isTauriRuntime()
    ? "Checking desktop wallpaper layer availability."
    : "Desktop wallpaper layer runs in the native desktop app.",
};

export const useRuntimeStore = create<RuntimeStoreState>((set) => ({
  isAutoPaused: false,
  autoPauseReason: null,
  wallpaperHook: DEFAULT_WALLPAPER_HOOK,
  updateResult: null,
  isCheckingUpdates: false,
  isInstallingUpdate: false,

  setAutoPauseState: (state) =>
    set({
      isAutoPaused: state.paused,
      autoPauseReason: state.reason ?? null,
    }),

  setWallpaperHook: (status) => set({ wallpaperHook: status }),

  hydrateRuntime: async () => {
    const [hookResult, pauseResult] = await Promise.allSettled([
      getWallpaperHookStatus(),
      getAutoPauseState(),
    ]);

    set((state) => ({
      wallpaperHook:
        hookResult.status === "fulfilled"
          ? hookResult.value
          : state.wallpaperHook,
      isAutoPaused:
        pauseResult.status === "fulfilled"
          ? pauseResult.value.paused
          : state.isAutoPaused,
      autoPauseReason:
        pauseResult.status === "fulfilled"
          ? (pauseResult.value.reason ?? null)
          : state.autoPauseReason,
    }));
  },

  toggleWallpaperHook: async (enabled) => {
    const status = await setWallpaperHookEnabled(enabled);
    set({ wallpaperHook: status });
    return status;
  },

  checkUpdates: async () => {
    set({ isCheckingUpdates: true });
    try {
      const result = await checkForUpdates();
      set({ updateResult: result });
      return result;
    } finally {
      set({ isCheckingUpdates: false });
    }
  },

  installUpdate: async () => {
    set({ isInstallingUpdate: true });
    try {
      return await installAvailableUpdate();
    } finally {
      set({ isInstallingUpdate: false });
    }
  },
}));
