import {
  Disc3,
  MessageSquareQuote,
  Music2,
  Pause,
  Play,
  Power,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { isTauriRuntime } from "../../services/ipc";
import { useMediaStore } from "../../stores/useMediaStore";
import { useRuntimeStore } from "../../stores/useRuntimeStore";
import { useThemeStore } from "../../stores/useThemeStore";
import type { MediaState } from "../../types";

function computeLivePosition(media: MediaState): number {
  if (!media.hasActiveSession) return 0;
  if (!media.isPlaying) return Math.max(0, media.positionSec);
  const elapsed = (Date.now() - media.updatedAtMs) / 1000;
  const raw = Math.max(0, media.positionSec + elapsed);
  return media.durationSec > 0 ? Math.min(media.durationSec, raw) : raw;
}

function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function NowPlayingWidget() {
  const media = useMediaStore((s) => s.media);
  const lyrics = useMediaStore((s) => s.lyrics);
  const showLyricsPanel = useMediaStore((s) => s.showLyricsPanel);
  const isLoadingLyrics = useMediaStore((s) => s.isLoadingLyrics);
  const toggleLyricsPanel = useMediaStore((s) => s.toggleLyricsPanel);
  const playPause = useMediaStore((s) => s.playPause);
  const nextTrack = useMediaStore((s) => s.nextTrack);
  const prevTrack = useMediaStore((s) => s.prevTrack);
  const seekTo = useMediaStore((s) => s.seekTo);
  const toggleIdleDemo = useMediaStore((s) => s.toggleIdleDemo);

  const isWallpaperMode = useThemeStore((s) => s.isWallpaperMode);
  const isAutoPaused = useRuntimeStore((s) => s.isAutoPaused);
  const isNativeRuntime = isTauriRuntime();

  const [livePositionSec, setLivePositionSec] = useState<number>(() =>
    computeLivePosition(media)
  );

  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  // Local 500ms progress interpolation ONLY while playing, visible, and not Smart Auto-Paused
  useEffect(() => {
    setLivePositionSec(computeLivePosition(media));

    if (!media.hasActiveSession || !media.isPlaying || isAutoPaused) {
      return;
    }

    let intervalId: number | null = null;

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const startPolling = () => {
      stopPolling();
      if (document.hidden || isAutoPaused) return;
      intervalId = window.setInterval(() => {
        if (document.hidden || isAutoPaused) {
          stopPolling();
          return;
        }
        setLivePositionSec(computeLivePosition(media));
      }, 500);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || isAutoPaused) {
        stopPolling();
      } else {
        setLivePositionSec(computeLivePosition(media));
        startPolling();
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    media.hasActiveSession,
    media.isPlaying,
    media.positionSec,
    media.durationSec,
    media.updatedAtMs,
    isAutoPaused,
  ]);

  const activeLyricIndex = useMemo(() => {
    if (lyrics.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.length; i += 1) {
      if (lyrics[i].timeSec <= livePositionSec) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, livePositionSec]);

  // Keep active lyric centered inside the in-place lyrics stage without scrolling the viewport
  useEffect(() => {
    if (!showLyricsPanel || activeLyricIndex < 0) return;
    const container = lyricsScrollRef.current;
    const activeEl = activeLyricRef.current;
    if (!container || !activeEl) return;

    const targetTop =
      activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });
  }, [activeLyricIndex, showLyricsPanel]);

  const progressRatio =
    media.durationSec > 0
      ? Math.max(0, Math.min(1, livePositionSec / media.durationSec))
      : 0;

  const remainingSec = Math.max(0, media.durationSec - livePositionSec);

  const inlineLyricText = useMemo(() => {
    if (lyrics.length === 0) return null;
    if (activeLyricIndex >= 0) return lyrics[activeLyricIndex].text;
    return lyrics[0]?.text ?? null;
  }, [lyrics, activeLyricIndex]);

  const handleProgressClick = (event: MouseEvent<HTMLDivElement>) => {
    if (media.durationSec <= 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const fraction = Math.max(
      0,
      Math.min(1, (event.clientX - rect.left) / rect.width)
    );
    const nextSec = fraction * media.durationSec;
    setLivePositionSec(nextSec);
    void seekTo(nextSec);
  };

  const handleProgressKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (media.durationSec <= 0) return;
    const step = event.shiftKey ? 30 : 10;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextSec = Math.min(media.durationSec, livePositionSec + step);
      setLivePositionSec(nextSec);
      void seekTo(nextSec);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const nextSec = Math.max(0, livePositionSec - step);
      setLivePositionSec(nextSec);
      void seekTo(nextSec);
    }
  };

  const handleLyricJump = (timeSec: number) => {
    setLivePositionSec(timeSec);
    void seekTo(timeSec);
  };

  const renderScrubber = () => (
    <div className="flex flex-col gap-1">
      <div
        role="slider"
        tabIndex={0}
        aria-label="Track progress"
        aria-valuemin={0}
        aria-valuemax={Math.floor(media.durationSec)}
        aria-valuenow={Math.floor(livePositionSec)}
        onClick={handleProgressClick}
        onKeyDown={handleProgressKeyDown}
        className="group relative flex h-3 w-full cursor-pointer items-center focus:outline-none"
      >
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
            style={{
              transform: `scaleX(${progressRatio})`,
              transition: media.isPlaying
                ? "transform 480ms linear"
                : "transform 160ms ease-out",
            }}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex w-full items-center"
          style={{
            transform: `translateX(${progressRatio * 100}%)`,
            transition: media.isPlaying
              ? "transform 480ms linear"
              : "transform 160ms ease-out",
          }}
        >
          <span className="h-[9px] w-[9px] -translate-x-1/2 rounded-full border-[1.5px] border-[var(--accent-ink)] bg-[var(--accent)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
        </div>
      </div>

      <div className="font-mono-tabular flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
        <span>{formatTime(livePositionSec)}</span>
        <span>-{formatTime(remainingSec)}</span>
      </div>
    </div>
  );

  // Minimalist Idle State
  if (!media.hasActiveSession) {
    return (
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-muted)]">
            <Disc3 className="h-5 w-5 opacity-70" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13.5px] font-medium leading-snug text-[var(--ink-secondary)]">
                Nothing playing
              </p>
              <span className="text-[10px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
                Idle
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
              Waiting for an active media session
            </p>
          </div>
        </div>

        {!isWallpaperMode && !isNativeRuntime && (
          <div className="flex justify-end border-t border-[var(--rule-line)] pt-2">
            <button
              type="button"
              onClick={() => void toggleIdleDemo()}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              Resume preview session
            </button>
          </div>
        )}
      </div>
    );
  }

  // In-Place Morph: Apple Music Synced Lyrics Stage (keeps card height compact)
  if (showLyricsPanel) {
    return (
      <div className="flex flex-col gap-2.5 p-4">
        {/* Slim mini header */}
        <div className="flex items-center gap-2.5">
          <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]">
            {media.artworkUrl ? (
              <img
                src={media.artworkUrl}
                alt={`${media.title} cover art`}
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
                <Music2 className="h-3.5 w-3.5" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 select-text">
            <h3
              className="truncate text-[12.5px] font-semibold leading-tight text-[var(--ink)]"
              title={media.title}
            >
              {media.title}
            </h3>
            <p className="truncate text-[11px] text-[var(--ink-muted)]">
              {media.artist}
              {media.sourceApp ? ` · ${media.sourceApp}` : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void playPause()}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--accent-ink)] transition-transform hover:scale-[1.04] active:scale-[0.97] cursor-pointer"
            title={media.isPlaying ? "Pause" : "Play"}
            aria-label={media.isPlaying ? "Pause" : "Play"}
          >
            {media.isPlaying ? (
              <Pause className="h-3 w-3 fill-current" />
            ) : (
              <Play className="h-3 w-3 translate-x-[0.5px] fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleLyricsPanel}
            aria-expanded={true}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] transition-transform hover:scale-[1.04] active:scale-[0.97] cursor-pointer"
            title="Back to player"
            aria-label="Close synced lyrics stage"
          >
            <MessageSquareQuote className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Borderless Apple Music gradient-masked stage */}
        {isLoadingLyrics ? (
          <div className="flex h-[106px] items-center justify-center text-center">
            <p className="text-[12px] text-[var(--ink-muted)]">
              Looking up synced lyrics...
            </p>
          </div>
        ) : lyrics.length > 0 ? (
          <div
            ref={lyricsScrollRef}
            className="lyric-stage-mask subtle-scroll relative flex h-[106px] flex-col gap-1.5 overflow-y-auto px-0.5 py-6 select-text"
            aria-label="Synced lyrics"
          >
            {lyrics.map((line, index) => {
              const isActive = index === activeLyricIndex;
              const isPast = activeLyricIndex >= 0 && index < activeLyricIndex;
              return (
                <button
                  key={`${line.timeSec}-${index}`}
                  type="button"
                  ref={isActive ? activeLyricRef : null}
                  onClick={() => handleLyricJump(line.timeSec)}
                  className={`w-full text-left leading-[1.35] transition-opacity duration-200 cursor-pointer ${
                    isActive
                      ? "text-[13.5px] font-semibold tracking-[-0.01em] text-[var(--ink)] opacity-100"
                      : isPast
                        ? "text-[12px] text-[var(--ink-muted)] opacity-35 hover:opacity-75"
                        : "text-[12px] text-[var(--ink-secondary)] opacity-55 hover:opacity-90"
                  }`}
                  title={`Jump to ${formatTime(line.timeSec)}`}
                >
                  {line.text}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex h-[106px] items-center justify-center text-center">
            <p className="text-[12px] text-[var(--ink-muted)]">
              No synced lyrics for this song
            </p>
          </div>
        )}

        {/* Slim scrubber footer */}
        {renderScrubber()}
      </div>
    );
  }

  // Compact Hybrid Player: Sleek Header + Live Inline Lyric beside Next + Apple Quote-Bubble Toggle
  return (
    <div className="flex flex-col gap-3 p-4">
      {/* Sleek Artwork + Track Metadata + Inline Source Pill */}
      <div className="flex items-center gap-3">
        <div className="relative h-[50px] w-[50px] shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
          {media.artworkUrl ? (
            <img
              src={media.artworkUrl}
              alt={`${media.title} cover art`}
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
              <Music2 className="h-5 w-5" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 select-text">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="truncate text-[14px] font-semibold leading-[1.25] text-[var(--ink)]"
              title={media.title}
            >
              {media.title}
            </h3>

            <div className="flex shrink-0 items-center gap-1">
              {media.sourceApp && (
                <span className="max-w-[84px] truncate rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                  {media.sourceApp}
                </span>
              )}
              {!isWallpaperMode && !isNativeRuntime && (
                <button
                  type="button"
                  onClick={() => void toggleIdleDemo()}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                  title="Test Idle State"
                  aria-label="Toggle idle media state"
                >
                  <Power className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <p
            className="mt-0.5 truncate text-[12px] text-[var(--ink-muted)]"
            title={media.artist}
          >
            {media.artist}
          </p>
        </div>
      </div>

      {/* Interactive Progress Bar + Elapsed / Remaining */}
      {renderScrubber()}

      {/* Transport Controls + Live Inline Lyric Strip beside Next + Apple Quote-Bubble Icon */}
      <div className="flex items-center gap-1.5">
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => void prevTrack()}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            title="Previous track"
            aria-label="Previous track"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void playPause()}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--ink)] text-[var(--accent-ink)] transition-transform hover:scale-[1.04] active:scale-[0.97] cursor-pointer"
            title={media.isPlaying ? "Pause" : "Play"}
            aria-label={media.isPlaying ? "Pause" : "Play"}
          >
            {media.isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void nextTrack()}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
            title="Next track"
            aria-label="Next track"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Live 1-line lyric strip right beside Next */}
        <div className="min-w-0 flex-1">
          {inlineLyricText ? (
            <button
              type="button"
              onClick={toggleLyricsPanel}
              className="lyric-inline-fade block w-full rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
              title="Open synced lyrics stage"
            >
              <span
                key={`${activeLyricIndex}-${inlineLyricText}`}
                className="animate-slot-roll block truncate text-[11.5px] font-medium text-[var(--ink-secondary)]"
              >
                {inlineLyricText}
              </span>
            </button>
          ) : isLoadingLyrics ? (
            <span className="block px-1.5 text-[11px] text-[var(--ink-muted)] opacity-70">
              Lyrics...
            </span>
          ) : null}
        </div>

        {/* Apple Music Quote-Bubble Lyrics Toggle */}
        <button
          type="button"
          onClick={toggleLyricsPanel}
          aria-expanded={false}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink)] cursor-pointer"
          title="Open synced lyrics"
          aria-label="Open synced lyrics"
        >
          <MessageSquareQuote className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
