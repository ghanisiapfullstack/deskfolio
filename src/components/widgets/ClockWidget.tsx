import { useEffect, useState } from "react";
import { useRuntimeStore } from "../../stores/useRuntimeStore";
import { useThemeStore } from "../../stores/useThemeStore";

function getDayOfYear(date: Date): { day: number; total: number } {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff =
    date.getTime() -
    start.getTime() +
    (start.getTimezoneOffset() - date.getTimezoneOffset()) * 60_000;
  const day = Math.floor(diff / 86_400_000);
  const year = date.getFullYear();
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return { day, total: isLeap ? 366 : 365 };
}

function getDayProgress(date: Date, includeSeconds: boolean): number {
  const elapsedSeconds =
    date.getHours() * 3600 +
    date.getMinutes() * 60 +
    (includeSeconds ? date.getSeconds() : 0);
  return Math.max(0, Math.min(1, elapsedSeconds / 86_400));
}

interface DigitSlotProps {
  value: string;
  animate: boolean;
}

function DigitSlot({ value, animate }: DigitSlotProps) {
  return (
    <span className="inline-flex overflow-hidden align-baseline">
      <span
        key={animate ? value : "static"}
        className={`inline-block ${animate ? "animate-slot-roll" : ""}`}
      >
        {value}
      </span>
    </span>
  );
}

export function ClockWidget() {
  const clockStyle = useThemeStore((s) => s.clockStyle);
  const showSeconds = useThemeStore((s) => s.showSeconds);
  const isAutoPaused = useRuntimeStore((s) => s.isAutoPaused);

  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    if (isAutoPaused) return;

    let timerId: number | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const scheduleNextTick = () => {
      clearTimer();
      if (document.hidden || isAutoPaused) return;

      const currentMs = Date.now();
      const stepMs = showSeconds ? 1000 : 60_000;
      const delayMs = stepMs - (currentMs % stepMs) + 15;

      timerId = window.setTimeout(() => {
        setNow(new Date());
        scheduleNextTick();
      }, delayMs);
    };

    const handleVisibilityChange = () => {
      if (document.hidden || isAutoPaused) {
        clearTimer();
      } else {
        setNow(new Date());
        scheduleNextTick();
      }
    };

    setNow(new Date());
    scheduleNextTick();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [showSeconds, isAutoPaused]);

  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");

  const fullDateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(now);

  const activeShowSeconds = showSeconds && !isAutoPaused;
  const { day: dayOfYear, total: daysInYear } = getDayOfYear(now);
  const dayProgress = getDayProgress(now, activeShowSeconds);
  const dayProgressPercent = Math.round(dayProgress * 100);

  const isSlotRoll = clockStyle === "slot-roll";
  const animateSlots = isSlotRoll && !isAutoPaused;

  return (
    <div className="flex flex-col justify-between gap-3.5 px-4 pt-5 pb-4 select-text">
      {/* Main Editorial Display Clock */}
      <div className="flex items-baseline justify-between gap-2 py-0.5">
        <time
          dateTime={now.toISOString()}
          className="font-display tabular-nums flex items-baseline leading-[0.92] tracking-[-0.03em] text-[var(--ink)]"
          style={{ fontSize: "clamp(3.35rem, 4.6vw, 4.9rem)" }}
        >
          <DigitSlot value={hours[0]} animate={animateSlots} />
          <DigitSlot value={hours[1]} animate={animateSlots} />
          <span
            aria-hidden="true"
            className={`mx-[0.04em] inline-block text-[var(--ink-secondary)] ${
              !isSlotRoll && !isAutoPaused ? "animate-colon-breathe" : ""
            }`}
          >
            :
          </span>
          <DigitSlot value={minutes[0]} animate={animateSlots} />
          <DigitSlot value={minutes[1]} animate={animateSlots} />

          {activeShowSeconds && (
            <span
              className="font-mono-tabular ml-1.5 inline-flex items-baseline text-[0.3em] font-normal tracking-normal text-[var(--ink-muted)]"
              aria-label={`${seconds} seconds`}
            >
              <span className="mr-[1px] opacity-60">:</span>
              <DigitSlot value={seconds[0]} animate={animateSlots} />
              <DigitSlot value={seconds[1]} animate={animateSlots} />
            </span>
          )}
        </time>
      </div>

      {/* Editorial Date + Day-of-Year Metadata + Whisper-Thin Day Progress */}
      <div className="flex flex-col gap-2 border-t border-[var(--rule-line)] pt-2.5">
        <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--ink-muted)]">
          <span className="truncate font-medium text-[var(--ink-secondary)]">
            {fullDateLabel}
          </span>
          <span className="font-mono-tabular shrink-0 text-[11px] text-[var(--ink-muted)]">
            Day {dayOfYear}/{daysInYear}
          </span>
        </div>

        <div
          className="h-[2.5px] w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]"
          role="progressbar"
          title={`Day elapsed: ${dayProgressPercent}%`}
          aria-label="Day progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={dayProgressPercent}
        >
          <div
            className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
            style={{
              transform: `scaleX(${dayProgress})`,
              transition: "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </div>

        {!isSlotRoll && (
          <p className="font-mono-tabular text-[10.5px] leading-none text-[var(--ink-muted)]">
            Day elapsed · {dayProgressPercent}%
          </p>
        )}
      </div>
    </div>
  );
}
