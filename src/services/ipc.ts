import type {
  AppRuntimeInfo,
  AppShortcut,
  AutoPauseState,
  CalendarDayMark,
  CloudConnectionStatus,
  CloudProvider,
  CloudSyncResult,
  DashboardSettings,
  MailPreview,
  MediaState,
  NoteDocument,
  ScheduleEvent,
  ShortcutIconId,
  SyncedLyricLine,
  SystemMetrics,
  TodoCategory,
  TodoItem,
  UpdateCheckResult,
  WallpaperHookStatus,
  WeatherSummary,
} from "../types";

export interface CreateTodoPayload {
  title: string;
  category: TodoCategory;
  dueDate: string | null;
}

export interface UpdateTodoPayload {
  id: string;
  title: string;
  category: TodoCategory;
  dueDate: string | null;
}

export interface SaveNotePayload {
  id: string;
  title: string;
  content: string;
}

export interface CreateSchedulePayload {
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string | null;
}

export interface UpdateSchedulePayload {
  id: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string | null;
}

export function getLocalDateYmd(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftDateYmd(dateYmd: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  if (!match) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + deltaDays);
    return getLocalDateYmd(fallback);
  }
  const shifted = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays
  );
  return getLocalDateYmd(shifted);
}

function compareScheduleEvents(a: ScheduleEvent, b: ScheduleEvent): number {
  return (
    a.eventDate.localeCompare(b.eventDate) ||
    a.startTime.localeCompare(b.startTime)
  );
}

export interface WallpaperAsset {
  filename: string;
  url: string;
}

export interface PickedShortcutTarget {
  label: string;
  target: string;
  icon: ShortcutIconId;
}

export type TrayAction =
  | "theme-studio"
  | "edit-layout"
  | "wallpaper-mode"
  | "wallpaper-layer";

interface RawWallpaperResult {
  filename: string;
  path: string;
}

interface RawMediaState {
  isPlaying: boolean;
  hasActiveSession: boolean;
  title: string;
  artist: string;
  sourceApp: string;
  artworkPath: string | null;
  positionSec: number;
  durationSec: number;
  updatedAtMs: number;
}

interface MockTrackEntry {
  id: string;
  title: string;
  artist: string;
  sourceApp: string;
  artworkUrl: string;
  durationSec: number;
  initialPositionSec: number;
  lyrics: SyncedLyricLine[];
}

function makeEditorialArtwork(
  bg: string,
  accent: string,
  ring: string,
  monogram: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
    <rect width="160" height="160" fill="${bg}"/>
    <circle cx="116" cy="48" r="44" fill="${accent}" fill-opacity="0.82"/>
    <circle cx="62" cy="112" r="56" fill="none" stroke="${ring}" stroke-width="1.5" stroke-opacity="0.55"/>
    <line x1="20" y1="26" x2="72" y2="26" stroke="${ring}" stroke-width="1.5" stroke-opacity="0.5"/>
    <text x="20" y="138" fill="${ring}" font-family="Georgia,serif" font-size="22" letter-spacing="2">${monogram}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const MOCK_TRACKS: MockTrackEntry[] = [
  {
    id: "track-1",
    title: "Quiet Morning in Kyoto",
    artist: "Haruka Nakamura & Janis Crunch",
    sourceApp: "Apple Music",
    artworkUrl: makeEditorialArtwork("#25231F", "#B45E38", "#F4EAD9", "HN"),
    durationSec: 264,
    initialPositionSec: 46,
    lyrics: [
      { timeSec: 0, text: "Soft light gathers on the wooden floor" },
      { timeSec: 18, text: "Kettle breathing steam against the glass" },
      { timeSec: 36, text: "Pages open to an unmarked morning" },
      { timeSec: 52, text: "Distant trains dissolve into the rain" },
      { timeSec: 70, text: "Hold the hour before the noise begins" },
      { timeSec: 94, text: "Paper shadow stretching toward the sill" },
      { timeSec: 122, text: "Every quiet note stays in the room" },
      { timeSec: 158, text: "Slow footsteps along the cedar walk" },
    ],
  },
  {
    id: "track-2",
    title: "Editorial Print & Calm Desktops: Studio Walkthrough",
    artist: "Monocle Design Archive",
    sourceApp: "YouTube",
    artworkUrl: makeEditorialArtwork("#1C252E", "#5C83A3", "#E8F0F6", "MD"),
    durationSec: 6683,
    initialPositionSec: 5088, // 1:24:48 elapsed / -26:35 remaining
    lyrics: [],
  },
  {
    id: "track-3",
    title: "Rain on Linen (Analog Tape Mix)",
    artist: "Kaito & Studio Sabi",
    sourceApp: "Spotify",
    artworkUrl: makeEditorialArtwork("#1F2B23", "#648F68", "#EDF2E8", "KS"),
    durationSec: 218,
    initialPositionSec: 28,
    lyrics: [
      { timeSec: 0, text: "Warm tape hiss across an empty desk" },
      { timeSec: 22, text: "Cedar window open to the mist" },
      { timeSec: 45, text: "Notes aligned in pencil down the page" },
      { timeSec: 74, text: "Steady rhythm keeps the afternoon" },
      { timeSec: 108, text: "Evening settles soft behind the trees" },
    ],
  },
];

export const DEFAULT_DASHBOARD_SETTINGS: DashboardSettings = {
  displayName: "Ghani",
  weatherLocation: "Jakarta",
  theme: "soft-daylight",
  glass: { blur: 16, opacity: 0.72, radius: 20 },
  wallpaper: { filename: null, dim: 0.12 },
  font: "editorial-serif",
  clockStyle: "slot-roll",
  showSeconds: false,
  showLyricsPanel: false,
  hiddenWidgets: [],
  hubTabs: ["inbox", "focus", "system"],
  googleClientId: "",
  outlookClientId: "",
  wallpaperHookEnabled: false,
  layout: {
    columns: [
      ["clock", "now-playing", "notes"],
      ["schedule"],
      ["todo"],
      ["calendar", "hub"],
    ],
  },
  shortcuts: [
    { id: "1", label: "File Explorer", icon: "explorer", target: "home" },
    { id: "2", label: "Terminal", icon: "terminal", target: "terminal" },
    { id: "3", label: "VS Code", icon: "vscode", target: "code" },
    { id: "4", label: "Browser", icon: "browser", target: "https://developer.mozilla.org" },
  ],
};

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function tauriInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}

async function toAssetUrl(path: string): Promise<string> {
  const { convertFileSrc } = await import("@tauri-apps/api/core");
  return convertFileSrc(path);
}

export async function getRuntimeInfo(): Promise<AppRuntimeInfo> {
  if (isTauriRuntime()) {
    try {
      const info = await tauriInvoke<Omit<AppRuntimeInfo, "isTauri">>("get_runtime_info");
      return { ...info, isTauri: true };
    } catch {
      return { version: "0.1.0", platform: "tauri", slice: 6, isTauri: true };
    }
  }
  return { version: "0.1.0", platform: "browser", slice: 6, isTauri: false };
}

// Stateful in-memory fallback store for browser preview mode (!isTauriRuntime())

let inMemorySeq = 0;

function nextInMemoryId(prefix: string): string {
  inMemorySeq += 1;
  return `${prefix}-${Date.now()}-${inMemorySeq}`;
}

function buildInitialTodos(): TodoItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: "todo-1",
      title: "Finalize Bento drag-and-drop board polish",
      category: "Work",
      isDone: true,
      dueDate: "Today",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "todo-2",
      title: "Review IEEE methodology draft Section 3.2",
      category: "Work",
      isDone: false,
      dueDate: "Today 16:00",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "todo-3",
      title: "Audit contrast ratios for Swiss E-Ink & Floating Glass",
      category: "Work",
      isDone: false,
      dueDate: "Tomorrow",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "todo-4",
      title: "Refill pour-over beans & desk carafe",
      category: "Personal",
      isDone: false,
      dueDate: "Today",
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "todo-5",
      title: "Evening 30-minute walk before dusk",
      category: "Personal",
      isDone: false,
      dueDate: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function buildInitialNote(): NoteDocument {
  return {
    id: "daily-note",
    title: "Daily Note",
    content: [
      "# Morning Focus",
      "- Keep workspace calm: zero notifications until 11:30.",
      "- Test dragging widgets across columns in Edit Layout mode.",
      "- Try `[` and `]` to step through all 6 editorial themes.",
      "",
      "## Scratchpad",
      "Selecting this text while the board is locked should feel natural.",
    ].join("\n"),
    updatedAt: new Date().toISOString(),
  };
}

function buildInitialSchedules(): ScheduleEvent[] {
  const now = new Date().toISOString();
  const today = getLocalDateYmd();
  return [
    {
      id: "sched-1",
      title: "Deep Work: Architecture & Layout Review",
      eventDate: today,
      startTime: "09:00",
      endTime: "10:30",
      source: "local",
      updatedAt: now,
    },
    {
      id: "sched-4",
      title: "Wrap-up & Tomorrow's Top 3",
      eventDate: today,
      startTime: "17:15",
      endTime: "17:45",
      source: "local",
      updatedAt: now,
    },
  ];
}

function buildProviderPreviewMail(provider: CloudProvider): MailPreview[] {
  if (provider === "google") {
    return [
      {
        id: "mail-g-1",
        provider: "google",
        sender: "Dr. R. Santoso",
        subject: "Feedback on Architecture Diagram v2",
        snippet:
          "The 4-column local-first flow looks clean. Let's refine the IPC diagram caption.",
        receivedAt: "09:42",
        isUnread: true,
        webLink: "https://mail.google.com/mail/u/0/#inbox",
      },
      {
        id: "mail-g-2",
        provider: "google",
        sender: "GitHub Actions",
        subject: "Workflow reminder: multi-OS desktop matrix",
        snippet:
          "Desktop release builds passed across Windows, Linux, and macOS runners.",
        receivedAt: "08:15",
        isUnread: false,
        webLink: "https://mail.google.com/mail/u/0/#inbox",
      },
    ];
  }

  return [
    {
      id: "mail-o-1",
      provider: "outlook",
      sender: "Academic Affairs",
      subject: "Thesis defense slot confirmation",
      snippet:
        "Your room reservation for Thursday at 14:00 has been confirmed in Building C.",
      receivedAt: "08:55",
      isUnread: true,
      webLink: "https://outlook.office.com/mail/inbox",
    },
    {
      id: "mail-o-2",
      provider: "outlook",
      sender: "Campus Library",
      subject: "Reserved journal access approved",
      snippet:
        "Your IEEE Xplore offline export request is ready for download.",
      receivedAt: "Yesterday",
      isUnread: false,
      webLink: "https://outlook.office.com/mail/inbox",
    },
  ];
}

function buildProviderPreviewSchedules(provider: CloudProvider): ScheduleEvent[] {
  const now = new Date().toISOString();
  const today = getLocalDateYmd();
  const tomorrow = shiftDateYmd(today, 1);
  if (provider === "google") {
    return [
      {
        id: "sched-google-1",
        title: "Design Critique & Contrast Check",
        eventDate: today,
        startTime: "11:00",
        endTime: "11:45",
        source: "google",
        updatedAt: now,
      },
      {
        id: "sched-google-2",
        title: "Weekly Research Reading Group",
        eventDate: tomorrow,
        startTime: "10:00",
        endTime: "11:00",
        source: "google",
        updatedAt: now,
      },
    ];
  }
  return [
    {
      id: "sched-outlook-1",
      title: "Advisor Sync: Research Paper Outline",
      eventDate: today,
      startTime: "14:00",
      endTime: "15:00",
      source: "outlook",
      updatedAt: now,
    },
    {
      id: "sched-outlook-2",
      title: "Lab Demo & Progress Checkpoint",
      eventDate: tomorrow,
      startTime: "15:30",
      endTime: "16:30",
      source: "outlook",
      updatedAt: now,
    },
  ];
}

let inMemorySettings: DashboardSettings = structuredClone(DEFAULT_DASHBOARD_SETTINGS);
let inMemoryTodos: TodoItem[] = buildInitialTodos();
let inMemoryNote: NoteDocument = buildInitialNote();
let inMemorySchedules: ScheduleEvent[] = buildInitialSchedules();
let inMemoryMailCache: MailPreview[] = [];
let inMemoryCloudStatus: CloudConnectionStatus = {
  googleConnected: false,
  outlookConnected: false,
  googleEmail: null,
  outlookEmail: null,
  lastSyncedAt: null,
  googleBuiltinConfigured: false,
  outlookBuiltinConfigured: false,
};
const inMemoryIncludeMail: Record<CloudProvider, boolean> = {
  google: true,
  outlook: true,
};
let inMemoryAutostartEnabled = false;
let inMemoryTodayPomodoroCount = 0;
const inMemoryPomodoroDates = new Set<string>();
let lastSyncedSettingsJson: string | null = null;

// Desktop runtime (wallpaper layer, Smart Auto-Pause, updater) IPC

export async function getWallpaperHookStatus(): Promise<WallpaperHookStatus> {
  if (isTauriRuntime()) {
    return tauriInvoke<WallpaperHookStatus>("get_wallpaper_hook_status");
  }
  return {
    supported: false,
    active: false,
    platform: "browser",
    note: "Desktop wallpaper layer runs in the native desktop app.",
  };
}

export async function setWallpaperHookEnabled(
  enabled: boolean
): Promise<WallpaperHookStatus> {
  if (isTauriRuntime()) {
    return tauriInvoke<WallpaperHookStatus>("set_wallpaper_hook_enabled", {
      enabled,
    });
  }
  return {
    supported: false,
    active: false,
    platform: "browser",
    note: enabled
      ? "Desktop wallpaper layer is available in the native desktop app."
      : "Desktop wallpaper layer is off.",
  };
}

export async function getAutoPauseState(): Promise<AutoPauseState> {
  if (isTauriRuntime()) {
    return tauriInvoke<AutoPauseState>("get_auto_pause_state");
  }
  return {
    paused: false,
    reason: null,
  };
}

export async function subscribeAutoPause(
  callback: (state: AutoPauseState) => void
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  const { listen } = await import("@tauri-apps/api/event");
  return listen<AutoPauseState>("runtime:auto-pause", (event) => {
    callback(event.payload);
  });
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (isTauriRuntime()) {
    return tauriInvoke<UpdateCheckResult>("check_for_updates");
  }
  return {
    configured: false,
    updateAvailable: false,
    currentVersion: "0.1.0",
    latestVersion: null,
    notes: "Update checks run in the installed desktop app.",
  };
}

export async function installAvailableUpdate(): Promise<string> {
  if (isTauriRuntime()) {
    return tauriInvoke<string>("install_available_update");
  }
  return "Updates can only be installed in the native desktop app.";
}

function recordSyncedSettings(settings: DashboardSettings): void {
  lastSyncedSettingsJson = JSON.stringify(settings);
}

export function getLastSyncedSettingsJson(): string | null {
  return lastSyncedSettingsJson;
}

// Settings IPC

export async function loadSettings(): Promise<DashboardSettings> {
  const result = isTauriRuntime()
    ? await tauriInvoke<DashboardSettings>("load_settings")
    : structuredClone(inMemorySettings);
  recordSyncedSettings(result);
  return result;
}

export async function saveSettings(
  settings: DashboardSettings
): Promise<DashboardSettings> {
  const result = isTauriRuntime()
    ? await tauriInvoke<DashboardSettings>("save_settings", { settings })
    : ((inMemorySettings = structuredClone(settings)),
      structuredClone(inMemorySettings));
  recordSyncedSettings(result);
  return result;
}

export async function resetSettings(): Promise<DashboardSettings> {
  const result = isTauriRuntime()
    ? await tauriInvoke<DashboardSettings>("reset_settings")
    : ((inMemorySettings = structuredClone(DEFAULT_DASHBOARD_SETTINGS)),
      structuredClone(inMemorySettings));
  recordSyncedSettings(result);
  return result;
}

// Todos IPC

export async function loadTodos(): Promise<TodoItem[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem[]>("get_todos");
  }
  return structuredClone(inMemoryTodos);
}

export async function createTodo(payload: CreateTodoPayload): Promise<TodoItem> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem>("create_todo", { payload });
  }
  const now = new Date().toISOString();
  const item: TodoItem = {
    id: nextInMemoryId("todo"),
    title: payload.title.trim(),
    category: payload.category,
    isDone: false,
    dueDate: payload.dueDate?.trim() ? payload.dueDate.trim() : null,
    createdAt: now,
    updatedAt: now,
  };
  inMemoryTodos = [item, ...inMemoryTodos];
  return structuredClone(item);
}

export async function restoreTodo(todo: TodoItem): Promise<TodoItem> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem>("restore_todo", { todo });
  }
  const copy = structuredClone(todo);
  const existingIdx = inMemoryTodos.findIndex((item) => item.id === copy.id);
  if (existingIdx >= 0) {
    inMemoryTodos[existingIdx] = copy;
  } else {
    inMemoryTodos = [copy, ...inMemoryTodos];
  }
  return structuredClone(copy);
}

export async function toggleTodo(id: string): Promise<TodoItem> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem>("toggle_todo", { id });
  }
  const index = inMemoryTodos.findIndex((item) => item.id === id);
  if (index < 0) {
    throw new Error(`Todo item not found: ${id}`);
  }
  const updated: TodoItem = {
    ...inMemoryTodos[index],
    isDone: !inMemoryTodos[index].isDone,
    updatedAt: new Date().toISOString(),
  };
  inMemoryTodos[index] = updated;
  return structuredClone(updated);
}

export async function updateTodoTitle(id: string, title: string): Promise<TodoItem> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem>("update_todo_title", { id, title });
  }
  const index = inMemoryTodos.findIndex((item) => item.id === id);
  if (index < 0) {
    throw new Error(`Todo item not found: ${id}`);
  }
  const updated: TodoItem = {
    ...inMemoryTodos[index],
    title: title.trim(),
    updatedAt: new Date().toISOString(),
  };
  inMemoryTodos[index] = updated;
  return structuredClone(updated);
}

export async function updateTodo(payload: UpdateTodoPayload): Promise<TodoItem> {
  if (isTauriRuntime()) {
    return tauriInvoke<TodoItem>("update_todo", { payload });
  }
  const index = inMemoryTodos.findIndex((item) => item.id === payload.id);
  if (index < 0) {
    throw new Error(`Todo item not found: ${payload.id}`);
  }
  const trimmedTitle = payload.title.trim();
  if (!trimmedTitle) {
    throw new Error("Todo title cannot be empty.");
  }
  const updated: TodoItem = {
    ...inMemoryTodos[index],
    title: trimmedTitle,
    category: payload.category,
    dueDate: payload.dueDate?.trim() ? payload.dueDate.trim() : null,
    updatedAt: new Date().toISOString(),
  };
  inMemoryTodos[index] = updated;
  return structuredClone(updated);
}

export async function deleteTodo(id: string): Promise<boolean> {
  if (isTauriRuntime()) {
    return tauriInvoke<boolean>("delete_todo", { id });
  }
  const prevLen = inMemoryTodos.length;
  inMemoryTodos = inMemoryTodos.filter((item) => item.id !== id);
  return inMemoryTodos.length < prevLen;
}

// Notes IPC

export async function loadNote(): Promise<NoteDocument> {
  if (isTauriRuntime()) {
    return tauriInvoke<NoteDocument>("get_note");
  }
  return structuredClone(inMemoryNote);
}

export async function saveNote(note: SaveNotePayload): Promise<NoteDocument> {
  const payload: SaveNotePayload = {
    id: note.id,
    title: note.title,
    content: note.content,
  };
  if (isTauriRuntime()) {
    return tauriInvoke<NoteDocument>("save_note", { note: payload });
  }
  inMemoryNote = {
    ...payload,
    updatedAt: new Date().toISOString(),
  };
  return structuredClone(inMemoryNote);
}

// Schedules IPC

export async function loadSchedules(): Promise<ScheduleEvent[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<ScheduleEvent[]>("get_schedules");
  }
  return structuredClone(inMemorySchedules);
}

export async function createSchedule(
  payload: CreateSchedulePayload
): Promise<ScheduleEvent> {
  if (isTauriRuntime()) {
    return tauriInvoke<ScheduleEvent>("create_schedule", { payload });
  }
  const item: ScheduleEvent = {
    id: nextInMemoryId("sched"),
    title: payload.title.trim(),
    eventDate: payload.eventDate.trim() || getLocalDateYmd(),
    startTime: payload.startTime.trim(),
    endTime: payload.endTime?.trim() ? payload.endTime.trim() : null,
    source: "local",
    updatedAt: new Date().toISOString(),
  };
  inMemorySchedules = [...inMemorySchedules, item].sort(compareScheduleEvents);
  return structuredClone(item);
}

export async function updateSchedule(
  payload: UpdateSchedulePayload
): Promise<ScheduleEvent> {
  if (isTauriRuntime()) {
    return tauriInvoke<ScheduleEvent>("update_schedule", { payload });
  }
  const index = inMemorySchedules.findIndex((item) => item.id === payload.id);
  if (index < 0) {
    throw new Error(`Schedule event not found: ${payload.id}`);
  }
  const trimmedTitle = payload.title.trim();
  const trimmedDate = payload.eventDate.trim() || inMemorySchedules[index].eventDate;
  const trimmedStart = payload.startTime.trim();
  if (!trimmedTitle || !trimmedStart) {
    throw new Error("Schedule title and start time cannot be empty.");
  }
  const updated: ScheduleEvent = {
    ...inMemorySchedules[index],
    title: trimmedTitle,
    eventDate: trimmedDate,
    startTime: trimmedStart,
    endTime: payload.endTime?.trim() ? payload.endTime.trim() : null,
    updatedAt: new Date().toISOString(),
  };
  inMemorySchedules = inMemorySchedules
    .map((item, idx) => (idx === index ? updated : item))
    .sort(compareScheduleEvents);
  return structuredClone(updated);
}

export async function deleteSchedule(id: string): Promise<boolean> {
  if (isTauriRuntime()) {
    return tauriInvoke<boolean>("delete_schedule", { id });
  }
  const prevLen = inMemorySchedules.length;
  inMemorySchedules = inMemorySchedules.filter((item) => item.id !== id);
  return inMemorySchedules.length < prevLen;
}

// Cloud Accounts & Mail Cache IPC

export async function loadMailCache(): Promise<MailPreview[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<MailPreview[]>("get_mail_cache");
  }
  return structuredClone(inMemoryMailCache);
}

export async function loadGmailPreviews(): Promise<MailPreview[]> {
  return loadMailCache();
}

export async function getCloudStatus(): Promise<CloudConnectionStatus> {
  if (isTauriRuntime()) {
    return tauriInvoke<CloudConnectionStatus>("get_cloud_status");
  }
  return structuredClone(inMemoryCloudStatus);
}

export async function connectCloudProvider(
  provider: CloudProvider,
  clientId: string,
  includeMail: boolean
): Promise<CloudSyncResult> {
  if (isTauriRuntime()) {
    return tauriInvoke<CloudSyncResult>("connect_cloud_provider", {
      provider,
      clientId,
      includeMail,
    });
  }

  inMemoryIncludeMail[provider] = includeMail;
  const now = new Date().toISOString();

  if (provider === "google") {
    inMemoryCloudStatus = {
      ...inMemoryCloudStatus,
      googleConnected: true,
      googleEmail: "ghani@gmail.com",
      lastSyncedAt: now,
    };
  } else {
    inMemoryCloudStatus = {
      ...inMemoryCloudStatus,
      outlookConnected: true,
      outlookEmail: "ghani@outlook.com",
      lastSyncedAt: now,
    };
  }

  const providerEvents = buildProviderPreviewSchedules(provider);
  inMemorySchedules = [
    ...inMemorySchedules.filter((item) => item.source !== provider),
    ...providerEvents,
  ].sort(compareScheduleEvents);

  const providerMail = includeMail ? buildProviderPreviewMail(provider) : [];
  inMemoryMailCache = [
    ...providerMail,
    ...inMemoryMailCache.filter((item) => item.provider !== provider),
  ];

  return {
    status: structuredClone(inMemoryCloudStatus),
    schedulesCount: providerEvents.length,
    mailCount: providerMail.length,
  };
}

export async function syncCloudProvider(
  provider: CloudProvider | "all",
  googleClientId: string,
  outlookClientId: string
): Promise<CloudSyncResult> {
  if (isTauriRuntime()) {
    return tauriInvoke<CloudSyncResult>("sync_cloud_provider", {
      provider,
      googleClientId,
      outlookClientId,
    });
  }

  const providersToSync: CloudProvider[] =
    provider === "all"
      ? (["google", "outlook"] as CloudProvider[]).filter((p) =>
          p === "google"
            ? inMemoryCloudStatus.googleConnected
            : inMemoryCloudStatus.outlookConnected
        )
      : [provider];

  if (providersToSync.length === 0) {
    return {
      status: structuredClone(inMemoryCloudStatus),
      schedulesCount: 0,
      mailCount: 0,
    };
  }

  let syncedSchedules = 0;
  let syncedMail = 0;

  for (const target of providersToSync) {
    const providerEvents = buildProviderPreviewSchedules(target);
    inMemorySchedules = [
      ...inMemorySchedules.filter((item) => item.source !== target),
      ...providerEvents,
    ].sort(compareScheduleEvents);
    syncedSchedules += providerEvents.length;

    const providerMail = inMemoryIncludeMail[target]
      ? buildProviderPreviewMail(target)
      : [];
    inMemoryMailCache = [
      ...providerMail,
      ...inMemoryMailCache.filter((item) => item.provider !== target),
    ];
    syncedMail += providerMail.length;
  }

  inMemoryCloudStatus = {
    ...inMemoryCloudStatus,
    lastSyncedAt: new Date().toISOString(),
  };

  return {
    status: structuredClone(inMemoryCloudStatus),
    schedulesCount: syncedSchedules,
    mailCount: syncedMail,
  };
}

export async function disconnectCloudProvider(
  provider: CloudProvider
): Promise<CloudConnectionStatus> {
  if (isTauriRuntime()) {
    return tauriInvoke<CloudConnectionStatus>("disconnect_cloud_provider", {
      provider,
    });
  }

  if (provider === "google") {
    inMemoryCloudStatus = {
      ...inMemoryCloudStatus,
      googleConnected: false,
      googleEmail: null,
    };
  } else {
    inMemoryCloudStatus = {
      ...inMemoryCloudStatus,
      outlookConnected: false,
      outlookEmail: null,
    };
  }

  inMemorySchedules = inMemorySchedules.filter(
    (item) => item.source !== provider
  );
  inMemoryMailCache = inMemoryMailCache.filter(
    (item) => item.provider !== provider
  );

  return structuredClone(inMemoryCloudStatus);
}

export async function loadWeather(
  location?: string,
  forceRefresh?: boolean
): Promise<WeatherSummary> {
  if (isTauriRuntime()) {
    return tauriInvoke<WeatherSummary>("get_weather_summary", {
      location: location?.trim() || null,
      forceRefresh: Boolean(forceRefresh),
    });
  }
  return {
    tempC: 27,
    condition: "Partly Cloudy",
    aqi: 42,
    aqiLabel: "Good",
    location: location?.trim() || "Jakarta",
  };
}

export async function loadCalendarMarks(): Promise<CalendarDayMark[]> {
  return [];
}

export async function loadSystemMetrics(): Promise<SystemMetrics> {
  if (isTauriRuntime()) {
    return tauriInvoke<SystemMetrics>("get_system_metrics");
  }
  const jitter = () => Math.round((Math.random() - 0.5) * 6);
  return {
    cpuPercent: Math.max(6, Math.min(48, 18 + jitter())),
    ramUsedGb: Number((6.4 + (Math.random() - 0.5) * 0.4).toFixed(1)),
    ramTotalGb: 16,
    storageUsedGb: 214,
    storageTotalGb: 512,
    netDownMbps: Number((12.4 + Math.random() * 4.5).toFixed(1)),
    netUpMbps: Number((2.1 + Math.random() * 1.4).toFixed(1)),
  };
}

export async function launchShortcut(shortcut: AppShortcut): Promise<string> {
  if (isTauriRuntime()) {
    return tauriInvoke<string>("launch_shortcut", { target: shortcut.target });
  }
  return `Opening "${shortcut.label}" (${shortcut.target}) in preview mode.`;
}

export async function pickShortcutTarget(
  kind: "app" | "folder"
): Promise<PickedShortcutTarget | null> {
  if (isTauriRuntime()) {
    return tauriInvoke<PickedShortcutTarget | null>("pick_shortcut_target", {
      kind,
    });
  }
  return null;
}

// Wallpaper media IPC

export async function pickAndSaveWallpaper(): Promise<WallpaperAsset | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const res = await tauriInvoke<RawWallpaperResult | null>("pick_and_save_wallpaper");
  if (!res) return null;
  return {
    filename: res.filename,
    url: await toAssetUrl(res.path),
  };
}

export async function syncOsWallpaper(): Promise<WallpaperAsset> {
  if (!isTauriRuntime()) {
    throw new Error("OS wallpaper sync is available in the desktop app.");
  }
  const res = await tauriInvoke<RawWallpaperResult>("sync_os_wallpaper");
  return {
    filename: res.filename,
    url: await toAssetUrl(res.path),
  };
}

export async function resolveWallpaperUrl(
  filename: string | null
): Promise<string | null> {
  if (!filename || !isTauriRuntime()) {
    return null;
  }
  const path = await tauriInvoke<string | null>("resolve_wallpaper_path", {
    filename,
  });
  if (!path) return null;
  return toAssetUrl(path);
}

export async function clearWallpaperFiles(): Promise<boolean> {
  if (isTauriRuntime()) {
    return tauriInvoke<boolean>("clear_wallpaper_files");
  }
  return true;
}

// Autostart IPC

export async function getAutostartEnabled(): Promise<boolean> {
  if (isTauriRuntime()) {
    return tauriInvoke<boolean>("get_autostart_enabled");
  }
  return inMemoryAutostartEnabled;
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  if (isTauriRuntime()) {
    return tauriInvoke<boolean>("set_autostart_enabled", { enabled });
  }
  inMemoryAutostartEnabled = enabled;
  return inMemoryAutostartEnabled;
}

// Pomodoro logs IPC

export async function logPomodoroSession(
  durationMinutes: number
): Promise<number> {
  if (isTauriRuntime()) {
    return tauriInvoke<number>("log_pomodoro_session", { durationMinutes });
  }
  if (durationMinutes > 0) {
    inMemoryTodayPomodoroCount += 1;
    inMemoryPomodoroDates.add(getLocalDateYmd());
  }
  return inMemoryTodayPomodoroCount;
}

export async function getTodayPomodoroCount(): Promise<number> {
  if (isTauriRuntime()) {
    return tauriInvoke<number>("get_today_pomodoro_count");
  }
  return inMemoryTodayPomodoroCount;
}

export async function getPomodoroDatesInMonth(
  yearMonth: string
): Promise<string[]> {
  if (isTauriRuntime()) {
    return tauriInvoke<string[]>("get_pomodoro_dates_in_month", { yearMonth });
  }
  const prefix = `${yearMonth}-`;
  return Array.from(inMemoryPomodoroDates)
    .filter((dateYmd) => dateYmd.startsWith(prefix))
    .sort();
}

// System tray events IPC

export async function subscribeTrayActions(
  callback: (action: TrayAction) => void
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  const { listen } = await import("@tauri-apps/api/event");
  return listen<TrayAction>("tray:action", (event) => {
    callback(event.payload);
  });
}

// Event-driven media session bridge (native OS session in Tauri, mock playlist in browser)

type MediaListener = (state: MediaState) => void;

const MAX_LYRICS_CACHE_ENTRIES = 32;
const lyricsCache = new Map<string, SyncedLyricLine[]>();

let currentTrackIndex = 0;
let mockMediaState: MediaState = buildMediaState(MOCK_TRACKS[0], true, true);
const mediaListeners = new Set<MediaListener>();

function buildLyricsCacheKey(title: string, artist: string): string {
  return `${title.trim().toLowerCase()}::${artist.trim().toLowerCase()}`;
}

function setCachedLyrics(key: string, lines: SyncedLyricLine[]): void {
  if (lyricsCache.has(key)) {
    lyricsCache.delete(key);
  } else if (lyricsCache.size >= MAX_LYRICS_CACHE_ENTRIES) {
    const oldestKey = lyricsCache.keys().next().value;
    if (oldestKey !== undefined) {
      lyricsCache.delete(oldestKey);
    }
  }
  lyricsCache.set(key, lines);
}

async function hydrateRawMedia(raw: RawMediaState): Promise<MediaState> {
  let artworkUrl: string | null = null;
  if (raw.artworkPath) {
    try {
      artworkUrl = await toAssetUrl(raw.artworkPath);
    } catch {
      artworkUrl = null;
    }
  }

  return {
    isPlaying: raw.isPlaying,
    hasActiveSession: raw.hasActiveSession,
    title: raw.title,
    artist: raw.artist,
    sourceApp: raw.sourceApp,
    artworkUrl,
    positionSec: raw.positionSec,
    durationSec: raw.durationSec,
    updatedAtMs: raw.updatedAtMs,
  };
}

function createEmptyMediaState(): MediaState {
  return {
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
}

function buildMediaState(
  track: MockTrackEntry,
  isPlaying: boolean,
  hasActiveSession: boolean,
  positionSec = track.initialPositionSec
): MediaState {
  return {
    isPlaying,
    hasActiveSession,
    title: track.title,
    artist: track.artist,
    sourceApp: track.sourceApp,
    artworkUrl: track.artworkUrl,
    positionSec,
    durationSec: track.durationSec,
    updatedAtMs: Date.now(),
  };
}

function getLivePosition(state: MediaState): number {
  if (!state.isPlaying || !state.hasActiveSession) return state.positionSec;
  const elapsed = (Date.now() - state.updatedAtMs) / 1000;
  return state.durationSec > 0
    ? Math.min(state.durationSec, state.positionSec + elapsed)
    : state.positionSec + elapsed;
}

function emitMediaUpdate(): void {
  const snapshot = { ...mockMediaState };
  mediaListeners.forEach((listener) => listener(snapshot));
}

export async function fetchLyricsForTrack(
  title: string,
  artist: string,
  durationSec: number
): Promise<SyncedLyricLine[]> {
  if (!title.trim()) {
    return [];
  }

  const key = buildLyricsCacheKey(title, artist);

  if (!isTauriRuntime()) {
    const matched = MOCK_TRACKS.find(
      (track) => buildLyricsCacheKey(track.title, track.artist) === key
    );
    return matched ? matched.lyrics : [];
  }

  const cached = lyricsCache.get(key);
  if (cached !== undefined) {
    return cached;
  }

  try {
    const lines = await tauriInvoke<SyncedLyricLine[]>("fetch_synced_lyrics", {
      title,
      artist,
      durationSec,
    });
    const safeLines = Array.isArray(lines) ? lines : [];
    setCachedLyrics(key, safeLines);
    return safeLines;
  } catch {
    return [];
  }
}

export async function getInitialMedia(): Promise<{
  state: MediaState;
  lyrics: SyncedLyricLine[];
}> {
  if (isTauriRuntime()) {
    try {
      const raw = await tauriInvoke<RawMediaState>("get_media_state");
      const state = await hydrateRawMedia(raw);
      return { state, lyrics: [] };
    } catch {
      return { state: createEmptyMediaState(), lyrics: [] };
    }
  }

  return {
    state: { ...mockMediaState },
    lyrics: mockMediaState.hasActiveSession
      ? MOCK_TRACKS[currentTrackIndex].lyrics
      : [],
  };
}

export async function subscribeMediaSession(
  listener: MediaListener
): Promise<() => void> {
  if (!isTauriRuntime()) {
    mediaListeners.add(listener);
    return () => {
      mediaListeners.delete(listener);
    };
  }

  let disposed = false;
  let eventSeq = 0;

  const { listen } = await import("@tauri-apps/api/event");
  const unlisten = await listen<RawMediaState>("media:state", async (event) => {
    const seq = ++eventSeq;
    try {
      const state = await hydrateRawMedia(event.payload);
      if (disposed || seq !== eventSeq) return;
      listener(state);
    } catch {
      // Ignore malformed media event payloads
    }
  });

  return () => {
    disposed = true;
    unlisten();
  };
}

export async function sendMediaControl(
  action: "play_pause" | "next" | "prev" | "toggle_idle" | "seek",
  seekSec?: number
): Promise<void> {
  if (isTauriRuntime()) {
    if (action === "toggle_idle") {
      return;
    }
    await tauriInvoke<void>("media_control", {
      action,
      seekSec: seekSec ?? null,
    });
    return;
  }

  if (action === "seek") {
    if (typeof seekSec === "number") {
      mockMediaState = {
        ...mockMediaState,
        positionSec: Math.max(0, Math.min(mockMediaState.durationSec, seekSec)),
        updatedAtMs: Date.now(),
      };
      emitMediaUpdate();
    }
    return;
  }

  if (action === "toggle_idle") {
    if (mockMediaState.hasActiveSession) {
      mockMediaState = {
        ...mockMediaState,
        hasActiveSession: false,
        isPlaying: false,
        updatedAtMs: Date.now(),
      };
    } else {
      const track = MOCK_TRACKS[currentTrackIndex];
      mockMediaState = buildMediaState(track, true, true);
    }
    emitMediaUpdate();
    return;
  }

  if (action === "play_pause") {
    if (!mockMediaState.hasActiveSession) {
      mockMediaState = buildMediaState(MOCK_TRACKS[currentTrackIndex], true, true);
    } else {
      const currentPos = getLivePosition(mockMediaState);
      mockMediaState = {
        ...mockMediaState,
        isPlaying: !mockMediaState.isPlaying,
        positionSec: currentPos,
        updatedAtMs: Date.now(),
      };
    }
    emitMediaUpdate();
    return;
  }

  if (action === "next") {
    currentTrackIndex = (currentTrackIndex + 1) % MOCK_TRACKS.length;
    mockMediaState = buildMediaState(MOCK_TRACKS[currentTrackIndex], true, true);
    emitMediaUpdate();
    return;
  }

  if (action === "prev") {
    currentTrackIndex =
      (currentTrackIndex - 1 + MOCK_TRACKS.length) % MOCK_TRACKS.length;
    mockMediaState = buildMediaState(MOCK_TRACKS[currentTrackIndex], true, true);
    emitMediaUpdate();
  }
}

export async function seekMedia(positionSec: number): Promise<void> {
  await sendMediaControl("seek", positionSec);
}
