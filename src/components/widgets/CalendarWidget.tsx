import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getLocalDateYmd, shiftDateYmd } from "../../services/ipc";
import { useDashboardDataStore } from "../../stores/useDashboardDataStore";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

interface CalendarCell {
  key: string;
  day: number | null;
  dateYmd: string | null;
}

function parseYmd(
  dateYmd: string
): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

function formatFullAccessibleDate(
  year: number,
  month: number,
  day: number
): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date(year, month, day));
}

export function CalendarWidget() {
  const {
    schedules,
    todos,
    selectedDate,
    setSelectedDate,
    jumpToToday: jumpStoreToToday,
    pomodoroDatesByMonth,
    refreshPomodoroDatesForMonth,
  } = useDashboardDataStore();

  const todayYmd = getLocalDateYmd();
  const tomorrowYmd = shiftDateYmd(todayYmd, 1);
  const parsedToday = parseYmd(todayYmd) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const initialParsed = parseYmd(selectedDate) ?? parsedToday;
  const [viewYear, setViewYear] = useState<number>(initialParsed.year);
  const [viewMonth, setViewMonth] = useState<number>(initialParsed.month);

  // Sync viewed month when selectedDate moves outside the currently displayed month
  useEffect(() => {
    const parsed = parseYmd(selectedDate);
    if (!parsed) return;
    setViewYear((prevYear) => (prevYear !== parsed.year ? parsed.year : prevYear));
    setViewMonth((prevMonth) =>
      prevMonth !== parsed.month ? parsed.month : prevMonth
    );
  }, [selectedDate]);

  const currentYearMonth = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}`;

  useEffect(() => {
    void refreshPomodoroDatesForMonth(currentYearMonth);
  }, [currentYearMonth, refreshPomodoroDatesForMonth]);

  const isViewingCurrentMonth =
    viewYear === parsedToday.year && viewMonth === parsedToday.month;
  const isAtToday = isViewingCurrentMonth && selectedDate === todayYmd;

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
    }).format(new Date(viewYear, viewMonth, 1));
  }, [viewYear, viewMonth]);

  const planCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    schedules.forEach((event) => {
      if (!event.eventDate) return;
      counts.set(event.eventDate, (counts.get(event.eventDate) ?? 0) + 1);
    });
    return counts;
  }, [schedules]);

  const taskDates = useMemo(() => {
    const set = new Set<string>();
    todos.forEach((todo) => {
      if (todo.isDone || !todo.dueDate) return;
      const trimmed = todo.dueDate.trim();
      const lower = trimmed.toLowerCase();
      if (lower.startsWith("today")) {
        set.add(todayYmd);
      } else if (lower.startsWith("tomorrow")) {
        set.add(tomorrowYmd);
      } else if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
        set.add(trimmed.slice(0, 10));
      }
    });
    return set;
  }, [todos, todayYmd, tomorrowYmd]);

  const focusDates = useMemo(() => {
    return new Set<string>(pomodoroDatesByMonth[currentYearMonth] ?? []);
  }, [pomodoroDatesByMonth, currentYearMonth]);

  const cells = useMemo<CalendarCell[]>(() => {
    const firstDayJs = new Date(viewYear, viewMonth, 1).getDay();
    // Convert Sunday (0) .. Saturday (6) into Monday-first offset (0..6)
    const leadingBlanks = (firstDayJs + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const list: CalendarCell[] = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      list.push({ key: `blank-${i}`, day: null, dateYmd: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateYmd = `${viewYear}-${String(viewMonth + 1).padStart(
        2,
        "0"
      )}-${String(day).padStart(2, "0")}`;
      list.push({ key: dateYmd, day, dateYmd });
    }
    return list;
  }, [viewYear, viewMonth]);

  const goToPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToToday = () => {
    setViewYear(parsedToday.year);
    setViewMonth(parsedToday.month);
    jumpStoreToToday();
  };

  return (
    <div className="flex flex-col px-4 pt-3.5 pb-3">
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display truncate text-[17px] leading-tight text-[var(--ink)]">
            {monthLabel}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleJumpToToday}
            disabled={isAtToday}
            className={`rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
              isAtToday
                ? "border-transparent text-[var(--ink-muted)]/60 cursor-default"
                : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={goToPrevMonth}
            aria-label="Previous month"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="Next month"
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="mb-1 grid grid-cols-7 text-center">
        {WEEKDAYS.map((dayName) => (
          <span
            key={dayName}
            className="text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--ink-muted)]"
          >
            {dayName}
          </span>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {cells.map((cell) => {
          if (cell.day === null || cell.dateYmd === null) {
            return <div key={cell.key} className="h-8" aria-hidden="true" />;
          }

          const dateYmd = cell.dateYmd;
          const isSelected = dateYmd === selectedDate;
          const isToday = dateYmd === todayYmd;
          const planCount = planCountByDate.get(dateYmd) ?? 0;
          const hasPlan = planCount > 0;
          const hasTask = taskDates.has(dateYmd);
          const hasFocus = focusDates.has(dateYmd);

          const readableDate = formatFullAccessibleDate(
            viewYear,
            viewMonth,
            cell.day
          );
          const eventLabel =
            planCount === 0
              ? "no events"
              : planCount === 1
                ? "1 event"
                : `${planCount} events`;

          return (
            <button
              key={cell.key}
              type="button"
              onClick={() => setSelectedDate(dateYmd)}
              aria-pressed={isSelected}
              aria-label={`${readableDate}, ${eventLabel}`}
              className="group flex h-8 flex-col items-center justify-center rounded-lg focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] cursor-pointer"
            >
              <span
                className={`font-mono-tabular flex h-6 w-6 items-center justify-center rounded-full text-[11.5px] leading-none transition-colors ${
                  isSelected
                    ? "bg-[var(--accent)] font-semibold text-[var(--accent-ink)]"
                    : isToday
                      ? "ring-1 ring-[var(--accent)] font-semibold text-[var(--accent)] group-hover:bg-[var(--accent-soft)]"
                      : "text-[var(--ink-secondary)] group-hover:bg-[var(--surface-hover)] group-hover:text-[var(--ink)]"
                }`}
              >
                {cell.day}
              </span>

              <div
                className="mt-0.5 flex h-1 items-center justify-center gap-0.5"
                aria-hidden="true"
              >
                {hasPlan && (
                  <span
                    className="h-1 w-1 rounded-full"
                    style={{ backgroundColor: "var(--dot-plan)" }}
                  />
                )}
                {hasTask && (
                  <span
                    className="h-1 w-1 rounded-full"
                    style={{ backgroundColor: "var(--dot-task)" }}
                  />
                )}
                {hasFocus && (
                  <span
                    className="h-1 w-1 rounded-full"
                    style={{ backgroundColor: "var(--dot-focus)" }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quiet 3-item legend */}
      <div className="mt-2 flex items-center justify-center gap-4 border-t border-[var(--border)] pt-2 text-[10.5px] text-[var(--ink-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--dot-plan)" }}
          />
          <span>Plan</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--dot-task)" }}
          />
          <span>Task</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: "var(--dot-focus)" }}
          />
          <span>Focus</span>
        </span>
      </div>
    </div>
  );
}
