import type { DemoThemeId } from "../data/themes";

export type TabletTodoCategory = "work" | "personal";

export interface TabletTodoItem {
  id: string;
  title: string;
  completed: boolean;
  category: TabletTodoCategory;
  dueDate: string | null;
  createdAt: number;
}

export interface TabletScheduleItem {
  id: string;
  title: string;
  eventDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM or "All day"
  endTime?: string;
  tag?: string;
}

export interface TabletStateSnapshot {
  version: 1;
  displayName: string;
  themeId: DemoThemeId;
  weatherCity: string;
  showSeconds: boolean;
  noteMarkdown: string;
  todos: TabletTodoItem[];
  schedules: TabletScheduleItem[];
  pomodoroByDate: Record<string, number>;
}

const DB_NAME = "deskfolio-tablet-db";
const STORE_NAME = "state";
const STATE_KEY = "snapshot-v1";

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createDefaultTabletState(): TabletStateSnapshot {
  const today = formatLocalDateKey(new Date());
  return {
    version: 1,
    displayName: "Friend",
    themeId: "soft-daylight",
    weatherCity: "Jakarta",
    showSeconds: false,
    noteMarkdown:
      "# Desk Notes\n- Keep this tablet on a stand next to your laptop.\n- Tap any date on the calendar to plan ahead.\n- Press [ or ] on a keyboard, or tap the theme pill to switch moods.",
    todos: [
      {
        id: "t-welcome-1",
        title: "Tap Add to Home Screen for fullscreen tablet mode",
        completed: false,
        category: "personal",
        dueDate: today,
        createdAt: Date.now() - 3000,
      },
      {
        id: "t-welcome-2",
        title: "Plan one 25-minute deep focus block today",
        completed: false,
        category: "work",
        dueDate: today,
        createdAt: Date.now() - 2000,
      },
    ],
    schedules: [],
    pomodoroByDate: {},
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IDB open failed"));
  });
}

export async function loadTabletState(): Promise<TabletStateSnapshot> {
  try {
    const db = await openDb();
    const loaded = await new Promise<TabletStateSnapshot | undefined>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve(req.result as TabletStateSnapshot | undefined);
        req.onerror = () => reject(req.error);
      }
    );
    db.close();
    if (loaded && loaded.version === 1) {
      return {
        ...createDefaultTabletState(),
        ...loaded,
        todos: Array.isArray(loaded.todos) ? loaded.todos : [],
        schedules: Array.isArray(loaded.schedules) ? loaded.schedules : [],
        pomodoroByDate:
          loaded.pomodoroByDate && typeof loaded.pomodoroByDate === "object"
            ? loaded.pomodoroByDate
            : {},
      };
    }
  } catch {
    // Graceful fallback to defaults if private browsing blocks IndexedDB
  }
  return createDefaultTabletState();
}

export async function saveTabletState(
  snapshot: TabletStateSnapshot
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(snapshot, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // Ignore storage quota / private mode errors gracefully
  }
}
