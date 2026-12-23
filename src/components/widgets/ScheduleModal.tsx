import { X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { getLocalDateYmd, shiftDateYmd } from "../../services/ipc";
import type { ScheduleEvent } from "../../types";

export interface ScheduleModalProps {
  open: boolean;
  defaultDate: string;
  editingEvent: ScheduleEvent | null;
  onClose: () => void;
  onSave: (payload: {
    id: string | null;
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string | null;
  }) => void;
  onDelete?: (id: string) => void;
}

const MAX_AUTO_END_MINUTES = 23 * 60 + 45;

function getNextRoundedHour(): string {
  const now = new Date();
  const nextHour = (now.getHours() + 1) % 24;
  return `${String(nextHour).padStart(2, "0")}:00`;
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
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function addMinutesCapped(startHHMM: string, deltaMinutes: number): string {
  const startMinutes = parseHHMM(startHHMM);
  if (startMinutes === null) return "";
  const cap =
    startMinutes < MAX_AUTO_END_MINUTES ? MAX_AUTO_END_MINUTES : 23 * 60 + 59;
  const target = Math.min(cap, startMinutes + deltaMinutes);
  return formatMinutesHHMM(target);
}

export function ScheduleModal({
  open,
  defaultDate,
  editingEvent,
  onClose,
  onSave,
  onDelete,
}: ScheduleModalProps) {
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState(
    () => editingEvent?.eventDate ?? defaultDate
  );
  const [isAllDay, setIsAllDay] = useState(false);
  const [startTime, setStartTime] = useState(getNextRoundedHour);
  const [endTime, setEndTime] = useState("");
  const [hasManualEnd, setHasManualEnd] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const todayYmd = useMemo(() => getLocalDateYmd(), [open]);
  const tomorrowYmd = useMemo(() => shiftDateYmd(todayYmd, 1), [todayYmd]);

  useEffect(() => {
    if (!open) return;

    if (editingEvent) {
      const allDay = editingEvent.startTime.trim().toLowerCase() === "all day";
      const fallbackStart = getNextRoundedHour();
      setTitle(editingEvent.title);
      setEventDate(editingEvent.eventDate || defaultDate);
      setIsAllDay(allDay);
      setStartTime(allDay ? fallbackStart : editingEvent.startTime);
      setEndTime(
        allDay ? addMinutesCapped(fallbackStart, 60) : (editingEvent.endTime ?? "")
      );
      setHasManualEnd(true);
    } else {
      const nextHour = getNextRoundedHour();
      setTitle("");
      setEventDate(defaultDate);
      setIsAllDay(false);
      setStartTime(nextHour);
      setEndTime(addMinutesCapped(nextHour, 60));
      setHasManualEnd(false);
    }

    const frame = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, editingEvent, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const canSubmit =
    Boolean(title.trim()) &&
    Boolean(eventDate.trim()) &&
    (isAllDay || Boolean(startTime.trim()));

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    const startMin = parseHHMM(nextStart);
    if (startMin === null) return;
    const currentEndMin = endTime ? parseHHMM(endTime) : null;
    if (!hasManualEnd || (currentEndMin !== null && currentEndMin <= startMin)) {
      setEndTime(addMinutesCapped(nextStart, 60));
    }
  };

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTime(nextEnd);
    setHasManualEnd(true);
  };

  const applyQuickDuration = (minutes: number | null) => {
    setHasManualEnd(true);
    if (minutes === null) {
      setEndTime("");
      return;
    }
    setEndTime(addMinutesCapped(startTime, minutes));
  };

  const currentDurationMinutes = (() => {
    if (!endTime) return null;
    const s = parseHHMM(startTime);
    const e = parseHHMM(endTime);
    if (s === null || e === null || e <= s) return undefined;
    return e - s;
  })();

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedDate = eventDate.trim() || defaultDate;
    if (!trimmedTitle || !trimmedDate) return;
    if (!isAllDay && !startTime.trim()) return;

    onSave({
      id: editingEvent?.id ?? null,
      title: trimmedTitle,
      eventDate: trimmedDate,
      startTime: isAllDay ? "All day" : startTime.trim(),
      endTime: isAllDay ? null : endTime.trim() ? endTime.trim() : null,
    });
    onClose();
  };

  const handleDelete = () => {
    if (!editingEvent || !onDelete) return;
    onDelete(editingEvent.id);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingEvent ? "Edit Event" : "New Event"}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="glass-surface w-full max-w-[380px] overflow-hidden shadow-2xl"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink)] cursor-pointer"
          >
            Cancel
          </button>

          <h2 className="text-[13px] font-semibold tracking-[0.01em] text-[var(--ink)]">
            {editingEvent ? "Edit Event" : "New Event"}
          </h2>

          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-full bg-[var(--accent)] px-3.5 py-1 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            {editingEvent ? "Save" : "Add"}
          </button>
        </div>

        {/* Body */}
        <div className="space-y-3 p-4">
          {/* Grouped Card 1: Title */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            <input
              ref={titleInputRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title"
              maxLength={120}
              aria-label="Event title"
              className="w-full bg-transparent px-3.5 py-2.5 text-[13.5px] font-medium text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
            />
          </div>

          {/* Grouped Card 2: Schedule Timing */}
          <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
            {/* Row 1: Date (always visible even when All-day is ON) */}
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <label
                htmlFor="schedule-modal-date"
                className="shrink-0 text-xs font-medium text-[var(--ink)]"
              >
                Date
              </label>
              <div className="flex min-w-0 items-center gap-1">
                {(
                  [
                    { label: "Today", value: todayYmd },
                    { label: "Tomorrow", value: tomorrowYmd },
                  ] as const
                ).map((chip) => {
                  const isActive = eventDate === chip.value;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setEventDate(chip.value)}
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? "border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
                <input
                  id="schedule-modal-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                  aria-label="Event date"
                  className="font-mono-tabular min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {/* Row 2: All-day switch */}
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="text-xs font-medium text-[var(--ink)]">
                All-day
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={isAllDay}
                aria-label="All-day event"
                onClick={() => setIsAllDay((prev) => !prev)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  isAllDay
                    ? "border-[var(--accent)] bg-[var(--accent)]"
                    : "border-[var(--border-strong)] bg-[var(--surface-hover)]"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                    isAllDay ? "translate-x-[18px]" : "translate-x-[2px]"
                  }`}
                />
              </button>
            </div>

            {!isAllDay && (
              <>
                {/* Row 3: Starts */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <label
                    htmlFor="schedule-modal-start"
                    className="text-xs font-medium text-[var(--ink)]"
                  >
                    Starts
                  </label>
                  <input
                    id="schedule-modal-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    required
                    aria-label="Start time"
                    className="font-mono-tabular rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                {/* Row 3: Ends */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <label
                    htmlFor="schedule-modal-end"
                    className="text-xs font-medium text-[var(--ink)]"
                  >
                    Ends
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="schedule-modal-end"
                      type="time"
                      value={endTime}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
                      aria-label="Optional end time"
                      className="font-mono-tabular rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    {endTime && (
                      <button
                        type="button"
                        onClick={() => applyQuickDuration(null)}
                        aria-label="Clear end time"
                        title="Clear end time"
                        className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 4: Quick duration chips */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Duration
                  </span>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { label: "30m", minutes: 30 },
                        { label: "1h", minutes: 60 },
                        { label: "2h", minutes: 120 },
                        { label: "No end", minutes: null },
                      ] as const
                    ).map((chip) => {
                      const isActive =
                        chip.minutes === null
                          ? currentDurationMinutes === null
                          : currentDurationMinutes === chip.minutes;
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          onClick={() => applyQuickDuration(chip.minutes)}
                          className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                            isActive
                              ? "border-[var(--accent)]/45 bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Delete button in Edit mode */}
          {editingEvent && onDelete && (
            <button
              type="button"
              onClick={handleDelete}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] py-2.5 text-xs font-medium text-red-500/90 transition-colors hover:bg-red-500/10 cursor-pointer"
            >
              Delete Event
            </button>
          )}
        </div>
      </form>
    </div>,
    document.body
  );
}
