import { create } from "zustand";
import {
  fetchLyricsForTrack,
  getInitialMedia,
  seekMedia,
  sendMediaControl,
  subscribeMediaSession,
} from "../services/ipc";
import type { MediaState, SyncedLyricLine } from "../types";

interface MediaStoreState {
  media: MediaState;
  lyrics: SyncedLyricLine[];
  showLyricsPanel: boolean;
  isLoadingLyrics: boolean;
  lastLyricsTrackKey: string | null;
  isHydrated: boolean;

  hydrateMedia: () => Promise<() => void>;
  toggleLyricsPanel: () => void;
  setShowLyricsPanel: (show: boolean) => void;
  playPause: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (positionSec: number) => Promise<void>;
  toggleIdleDemo: () => Promise<void>;
}

const EMPTY_MEDIA: MediaState = {
  isPlaying: false,
  hasActiveSession: false,
  title: "",
  artist: "",
  sourceApp: "",
  artworkUrl: null,
  positionSec: 0,
  durationSec: 0,
  updatedAtMs: Date.now(),
};

let lyricsRequestId = 0;
let inFlightTrackKey: string | null = null;

function getTrackKey(media: MediaState): string | null {
  if (!media.hasActiveSession) return null;
  const title = media.title.trim().toLowerCase();
  const artist = media.artist.trim().toLowerCase();
  if (!title && !artist) return null;
  return `${title}::${artist}`;
}

export const useMediaStore = create<MediaStoreState>((set, get) => {
  const ensureLyricsLoaded = async (): Promise<void> => {
    const { media, lastLyricsTrackKey } = get();
    if (!media.hasActiveSession) return;

    const trackKey = getTrackKey(media);
    if (!trackKey) {
      set({ lyrics: [], isLoadingLyrics: false, lastLyricsTrackKey: null });
      return;
    }

    if (lastLyricsTrackKey === trackKey || inFlightTrackKey === trackKey) {
      return;
    }

    const requestId = ++lyricsRequestId;
    inFlightTrackKey = trackKey;
    set({ isLoadingLyrics: true });

    try {
      const fetched = await fetchLyricsForTrack(
        media.title,
        media.artist,
        media.durationSec
      );

      if (requestId !== lyricsRequestId) return;
      const latest = get();
      if (
        !latest.media.hasActiveSession ||
        getTrackKey(latest.media) !== trackKey
      ) {
        return;
      }

      inFlightTrackKey = null;
      set({
        lyrics: fetched,
        isLoadingLyrics: false,
        lastLyricsTrackKey: trackKey,
      });
    } catch {
      if (requestId !== lyricsRequestId) return;
      inFlightTrackKey = null;
      set({
        lyrics: [],
        isLoadingLyrics: false,
        lastLyricsTrackKey: trackKey,
      });
    }
  };

  const applyMediaState = (nextMedia: MediaState): void => {
    const prevKey = getTrackKey(get().media);
    const nextKey = getTrackKey(nextMedia);

    if (!nextMedia.hasActiveSession) {
      lyricsRequestId += 1;
      inFlightTrackKey = null;
      set({
        media: nextMedia,
        lyrics: [],
        isLoadingLyrics: false,
        lastLyricsTrackKey: null,
      });
      return;
    }

    if (nextKey !== prevKey) {
      lyricsRequestId += 1;
      inFlightTrackKey = null;
      set({
        media: nextMedia,
        lyrics: [],
        isLoadingLyrics: false,
        lastLyricsTrackKey: null,
      });
      void ensureLyricsLoaded();
      return;
    }

    set({ media: nextMedia });
    void ensureLyricsLoaded();
  };

  return {
    media: EMPTY_MEDIA,
    lyrics: [],
    showLyricsPanel: false,
    isLoadingLyrics: false,
    lastLyricsTrackKey: null,
    isHydrated: false,

    hydrateMedia: async () => {
      const initial = await getInitialMedia();
      lyricsRequestId += 1;
      inFlightTrackKey = null;

      set({
        media: initial.state,
        lyrics: [],
        isLoadingLyrics: false,
        lastLyricsTrackKey: null,
        isHydrated: true,
      });

      if (initial.state.hasActiveSession) {
        void ensureLyricsLoaded();
      }

      return subscribeMediaSession((state) => {
        applyMediaState(state);
      });
    },

    toggleLyricsPanel: () => {
      const nextShow = !get().showLyricsPanel;
      set({ showLyricsPanel: nextShow });
      if (nextShow) {
        void ensureLyricsLoaded();
      }
    },

    setShowLyricsPanel: (show) => {
      set({ showLyricsPanel: show });
      if (show) {
        void ensureLyricsLoaded();
      }
    },

    playPause: async () => {
      await sendMediaControl("play_pause");
    },

    nextTrack: async () => {
      await sendMediaControl("next");
    },

    prevTrack: async () => {
      await sendMediaControl("prev");
    },

    seekTo: async (positionSec) => {
      await seekMedia(positionSec);
    },

    toggleIdleDemo: async () => {
      await sendMediaControl("toggle_idle");
    },
  };
});
