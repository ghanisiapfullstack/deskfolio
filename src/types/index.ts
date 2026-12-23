export type ThemeId =
  | "soft-daylight"
  | "charcoal"
  | "floating-glass"
  | "nordic-mist"
  | "swiss-eink"
  | "matcha-paper";

export type FontPairingId = "editorial-serif" | "clean-sans" | "monospace";

export type ClockStyle = "slot-roll" | "breathing-colon";

export type WidgetId =
  | "clock"
  | "now-playing"
  | "notes"
  | "schedule"
  | "todo"
  | "calendar"
  | "hub";

export type HubTabId = "inbox" | "focus" | "system";

export type CloudProvider = "google" | "outlook";

export type ShortcutIconId =
  | "explorer"
  | "terminal"
  | "vscode"
  | "browser"
  | "spotify"
  | "notion"
  | "mail"
  | "calendar";

export interface GlassSettings {
  blur: number;
  opacity: number;
  radius: number;
}

export interface WallpaperSettings {
  filename: string | null;
  dim: number;
}

export interface AppShortcut {
  id: string;
  label: string;
  icon: ShortcutIconId;
  target: string;
}

export interface LayoutConfig {
  columns: [WidgetId[], WidgetId[], WidgetId[], WidgetId[]];
}

export interface DashboardSettings {
  displayName: string;
  weatherLocation: string;
  theme: ThemeId;
  glass: GlassSettings;
  wallpaper: WallpaperSettings;
  font: FontPairingId;
  clockStyle: ClockStyle;
  showSeconds: boolean;
  showLyricsPanel: boolean;
  hiddenWidgets: WidgetId[];
  hubTabs: HubTabId[];
  googleClientId: string;
  outlookClientId: string;
  wallpaperHookEnabled: boolean;
  layout: LayoutConfig;
  shortcuts: AppShortcut[];
}

export interface MediaState {
  isPlaying: boolean;
  hasActiveSession: boolean;
  title: string;
  artist: string;
  sourceApp: string;
  artworkUrl: string | null;
  positionSec: number;
  durationSec: number;
  updatedAtMs: number;
}

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export type TodoCategory = "Work" | "Personal";
export type TodoFilter = "All" | "Due soon" | "Work" | "Personal";

export interface TodoItem {
  id: string;
  title: string;
  category: TodoCategory;
  isDone: boolean;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteDocument {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface ScheduleEvent {
  id: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string | null;
  source: "local" | "google" | "outlook";
  updatedAt: string;
}

export interface MailPreview {
  id: string;
  provider: CloudProvider;
  sender: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  isUnread: boolean;
  webLink: string | null;
}

export type GmailPreview = MailPreview;

export interface CloudConnectionStatus {
  googleConnected: boolean;
  outlookConnected: boolean;
  googleEmail: string | null;
  outlookEmail: string | null;
  lastSyncedAt: string | null;
  googleBuiltinConfigured?: boolean;
  outlookBuiltinConfigured?: boolean;
}

export interface CloudSyncResult {
  status: CloudConnectionStatus;
  schedulesCount: number;
  mailCount: number;
}

export interface SystemMetrics {
  cpuPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  storageUsedGb: number;
  storageTotalGb: number;
  netDownMbps: number;
  netUpMbps: number;
}

export interface WeatherSummary {
  tempC: number;
  condition: string;
  aqi: number;
  aqiLabel: string;
  location: string;
}

export interface CalendarDayMark {
  day: number;
  hasPlan?: boolean;
  hasTask?: boolean;
  hasFocus?: boolean;
}

export interface AppRuntimeInfo {
  version: string;
  platform: string;
  slice: number;
  isTauri: boolean;
}

export interface WallpaperHookStatus {
  supported: boolean;
  active: boolean;
  platform: string;
  note: string;
}

export interface AutoPauseState {
  paused: boolean;
  reason: string | null;
}

export interface UpdateCheckResult {
  configured: boolean;
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string | null;
  notes: string | null;
}
