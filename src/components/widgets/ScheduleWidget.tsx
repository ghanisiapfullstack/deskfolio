import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getLocalDateYmd, shiftDateYmd } from "../../services/ipc";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";
import { useThemeStore } from "../../stores/useThemeStore";
import type { ScheduleEvent } from "../../types";
import { ScheduleModal } from "./ScheduleModal";

function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}

function isAllDayEvent(event: ScheduleEvent): boolean {
  return event.startTime.trim().toLowerCase() === "all day";
}

function parseHHMM(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

function formatMinutesHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function formatGapDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

function formatSelectedDateLabel(dateYmd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  if (!match) return dateYmd;
  const localDate = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(localDate);
}

function computeLargestOpenWindow(
  schedules: ScheduleEvent[],
  isViewingToday: boolean
): string {
  if (schedules.length === 0) {
    return "Open day ahead";
  }

  const intervals = schedules
    .map((event) => {
      const start = parseHHMM(event.startTime);
      if (start === null) return null;
      const parsedEnd = event.endTime ? parseHHMM(event.endTime) : null;
      const end =
        parsedEnd !== null && parsedEnd > start
          ? parsedEnd
          : Math.min(24 * 60, start + 60);
      return { start, end };
    })
    .filter((item): item is { start: number; end: number } => item !== null)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  if (intervals.length < 2) {
    return isViewingToday ? "Open schedule ahead" : "Open day ahead";
  }

  let currentEnd = intervals[0].end;
  let bestGap = 0;
  let bestStart = 0;
  let bestEnd = 0;

  for (let i = 1; i < intervals.length; i += 1) {
    const { start, end } = intervals[i];
    if (start > currentEnd) {
      const gap = start - currentEnd;
      if (gap > bestGap) {
        bestGap = gap;
        bestStart = currentEnd;
        bestEnd = start;
      }
    }
    if (end > currentEnd) {
      currentEnd = end;
    }
  }

  if (bestGap <= 0) {
    return isViewingToday
      ? "Back-to-back schedule today"
      : "Back-to-back schedule";
  }

  return `Largest open window: ${formatMinutesHHMM(bestStart)} - ${formatMinutesHHMM(
    bestEnd
  )} (${formatGapDuration(bestGap)})`;
}

export function ScheduleWidget() {
  const {
    schedules,
    selectedDate,
    setSelectedDate,
    jumpToToday,
    addLocalSchedule,
    editLocalSchedule,
    removeLocalSchedule,
  } = useDashboardDataStore();
  const { isWallpaperMode } = useThemeStore();

  const [nowHHMM, setNowHHMM] = useState<string>(getCurrentHHMM);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<ScheduleEvent | null>(null);

  const todayYmd = getLocalDateYmd();
  const isViewingToday = selectedDate === todayYmd;
  const selectedDateLabel = useMemo(
    () => formatSelectedDateLabel(selectedDate),
    [selectedDate]
  );

  // Refresh "Up next" comparison once per minute
  useEffect(() => {
    const tick = () => {
      if (!document.hidden) {
        setNowHHMM(getCurrentHHMM());
      }
    };
    const interval = window.setInterval(tick, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const daySchedules = useMemo(() => {
    return schedules
      .filter((event) => event.eventDate === selectedDate)
      .sort((a, b) => {
        const aAllDay = isAllDayEvent(a);
        const bAllDay = isAllDayEvent(b);
        if (aAllDay && !bAllDay) return -1;
        if (!aAllDay && bAllDay) return 1;
        const aMin = parseHHMM(a.startTime);
        const bMin = parseHHMM(b.startTime);
        if (aMin !== null && bMin !== null && aMin !== bMin) {
          return aMin - bMin;
        }
        return a.startTime.localeCompare(b.startTime);
      });
  }, [schedules, selectedDate]);

  const upcomingFutureEvents = useMemo(() => {
    return schedules
      .filter((event) => event.eventDate > selectedDate)
      .sort((a, b) => {
        if (a.eventDate !== b.eventDate) {
          return a.eventDate.localeCompare(b.eventDate);
        }
        const aAllDay = isAllDayEvent(a);
        const bAllDay = isAllDayEvent(b);
        if (aAllDay && !bAllDay) return -1;
        if (!aAllDay && bAllDay) return 1;
        const aMin = parseHHMM(a.startTime);
        const bMin = parseHHMM(b.startTime);
        if (aMin !== null && bMin !== null && aMin !== bMin) {
          return aMin - bMin;
        }
        return a.startTime.localeCompare(b.startTime);
      })
      .slice(0, 3);
  }, [schedules, selectedDate]);

  const upcomingEvent = useMemo(() => {
    if (!isViewingToday) return null;
    const timedEvents = daySchedules.filter(
      (event) => parseHHMM(event.startTime) !== null
    );
    const nowMin = parseHHMM(nowHHMM);
    const nextTimed = timedEvents.find((event) => {
      const eventMin = parseHHMM(event.startTime);
      if (eventMin !== null && nowMin !== null) {
        return eventMin >= nowMin;
      }
      return event.startTime >= nowHHMM;
    });
    return nextTimed ?? timedEvents[0] ?? daySchedules[0] ?? null;
  }, [daySchedules, isViewingToday, nowHHMM]);

  const freeWindowSummary = useMemo(() => {
    if (daySchedules.length === 0 && upcomingFutureEvents.length > 0) {
      return `Open day ahead · ${upcomingFutureEvents.length} upcoming`;
    }
    return computeLargestOpenWindow(daySchedules, isViewingToday);
  }, [daySchedules, isViewingToday, upcomingFutureEvents.length]);

  const handleQuickDeepWork = () => {
    if (isWallpaperMode) return;
    const now = new Date();
    const nextHour = Math.min(23, now.getHours() + 1);
    const startMinutes = nextHour * 60;
    const endMinutes = Math.min(23 * 60 + 45, startMinutes + 60);
    addLocalSchedule(
      "Deep Work",
      selectedDate,
      formatMinutesHHMM(startMinutes),
      formatMinutesHHMM(endMinutes)
    );
  };

  const openCreateModal = () => {
    if (isWallpaperMode) return;
    setEditingEvent(null);
    setIsModalOpen(true);
  };

  const openEditModal = (event: ScheduleEvent) => {
    if (isWallpaperMode || event.source !== "local") return;
    setEditingEvent(event);
    setIsModalOpen(true);
  };

  const handleModalSave = (payload: {
    id: string | null;
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string | null;
  }) => {
    if (payload.id) {
      editLocalSchedule(
        payload.id,
        payload.title,
        payload.eventDate,
        payload.startTime,
        payload.endTime
      );
    } else {
      addLocalSchedule(
        payload.title,
        payload.eventDate,
        payload.startTime,
        payload.endTime
      );
    }
    setSelectedDate(payload.eventDate);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--ink-muted)]">
            {isViewingToday ? "Today's Schedule" : selectedDateLabel}
          </h2>
          {!isViewingToday && (
            <button
              type="button"
              onClick={jumpToToday}
              className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              Today
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateYmd(selectedDate, -1))}
            aria-label="Previous day"
            title="Previous day"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDateYmd(selectedDate, 1))}
            aria-label="Next day"
            title="Next day"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-tabular rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]">
            {daySchedules.length}
          </span>
          {!isWallpaperMode && (
            <button
              type="button"
              onClick={openCreateModal}
              aria-label="New schedule event"
              title="New Event"
              className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Agenda list */}
      <div className="subtle-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {daySchedules.length === 0 ? (
          <div className="flex flex-col">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/75 px-3.5 py-4 text-center">
              <p className="text-[13px] font-medium text-[var(--ink)]">
                {isViewingToday
                  ? "Clear day today"
                  : `Clear day · ${selectedDateLabel}`}
              </p>
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                Open space for deep work or a quick block.
              </p>
              {!isWallpaperMode && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>New Event</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleQuickDeepWork}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Deep Work 1h</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mt-3.5 border-t border-[var(--rule-line)] pt-3">
              <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                  Upcoming
                </span>
                {upcomingFutureEvents.length > 0 && (
                  <span className="font-mono-tabular text-[10px] font-medium text-[var(--ink-muted)]">
                    {upcomingFutureEvents.length}
                  </span>
                )}
              </div>

              {upcomingFutureEvents.length > 0 ? (
                <ul className="space-y-1.5">
                  {upcomingFutureEvents.map((event) => {
                    const allDay = isAllDayEvent(event);
                    const timeRange = allDay
                      ? "All day"
                      : event.endTime
                        ? `${event.startTime} - ${event.endTime}`
                        : event.startTime;
                    const eventDateLabel = formatSelectedDateLabel(
                      event.eventDate
                    );

                    return (
                      <li key={event.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedDate(event.eventDate)}
                          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/70 px-3 py-2.5 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]/75 cursor-pointer"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-[var(--accent)]">
                              {eventDateLabel}
                            </span>
                            <span className="text-[10px] text-[var(--ink-muted)]">
                              ·
                            </span>
                            <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                              {timeRange}
                            </span>
                            <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                              {event.source === "google"
                                ? "Google"
                                : event.source === "outlook"
                                  ? "Outlook"
                                  : "Local"}
                            </span>
                          </div>
                          <p className="mt-1 break-words text-[13px] font-medium leading-[1.35] text-[var(--ink)]">
                            {event.title}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-2 text-[11px] text-[var(--ink-muted)]">
                  No upcoming events scheduled yet.
                </p>
              )}
            </div>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {daySchedules.map((event) => {
              const isUpNext = isViewingToday && upcomingEvent?.id === event.id;
              const allDay = isAllDayEvent(event);
              const timeRange = allDay
                ? "All day"
                : event.endTime
                  ? `${event.startTime} - ${event.endTime}`
                  : event.startTime;

              return (
                <li
                  key={event.id}
                  className={`group relative rounded-xl border px-3 py-2.5 transition-colors ${
                    isUpNext
                      ? "border-[var(--accent)]/35 bg-[var(--accent-soft)]/55"
                      : "border-[var(--border)] bg-[var(--surface-subtle)]/70 hover:bg-[var(--surface-hover)]/75"
                  }`}
                >
                  {/* Top metadata row: time range + source tag + Up next + local edit/delete */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        className={`font-mono-tabular text-[11.5px] font-medium ${
                          isUpNext
                            ? "text-[var(--accent)]"
                            : "text-[var(--ink-muted)]"
                        }`}
                      >
                        {timeRange}
                      </span>

                      <span className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0 text-[9.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink-muted)]">
                        {event.source === "google"
                          ? "Google"
                          : event.source === "outlook"
                            ? "Outlook"
                            : "Local"}
                      </span>

                      {isUpNext && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-ink)]">
                          Up next
                        </span>
                      )}
                    </div>

                    {!isWallpaperMode && event.source === "local" && (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={() => openEditModal(event)}
                          aria-label={`Edit ${event.title}`}
                          title="Edit local event"
                          className="flex h-5 w-5 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLocalSchedule(event.id)}
                          aria-label={`Delete ${event.title}`}
                          title="Remove local event"
                          className="flex h-5 w-5 items-center justify-center rounded text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Second line: full readable title */}
                  <p
                    onDoubleClick={() => openEditModal(event)}
                    className="mt-1 break-words text-[13.5px] font-medium leading-[1.35] text-[var(--ink)] select-text"
                  >
                    {event.title}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Quiet Free Window editorial summary */}
      <div className="shrink-0 border-t border-[var(--rule-line)] px-3.5 py-2">
        <p
          className="tabular-nums truncate text-[11px] text-[var(--ink-muted)]"
          title={freeWindowSummary}
        >
          {freeWindowSummary}
        </p>
      </div>

      <ScheduleModal
        open={isModalOpen}
        defaultDate={selectedDate}
        editingEvent={editingEvent}
        onClose={() => {
          setIsModalOpen(false);
          setEditingEvent(null);
        }}
        onSave={handleModalSave}
        onDelete={removeLocalSchedule}
      />
    </div>
  );
}
