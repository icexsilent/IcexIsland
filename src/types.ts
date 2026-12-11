export type AccentTheme = "ice" | "emerald" | "violet" | "amber" | "rose";
export type CollapsedStyle = "notch" | "pill";
export type ExpandedSize = "mini" | "compact" | "medium" | "large";

export interface AppSettings {
  show_mascot: boolean;
  show_lyrics: boolean;
  show_lyrics_in_pill: boolean;
  hover_to_expand: boolean;
  auto_hide_idle: boolean;
  auto_hide_fullscreen: boolean;
  auto_hide_delay_ms: number;
  top_trigger_width_px: number;
  island_opacity: number;
  accent_theme: AccentTheme | string;
  collapsed_style: CollapsedStyle | string;
  expanded_size: ExpandedSize | string;
  default_tab: IslandTab | string;
  remember_last_tab: boolean;
  enable_media: boolean;
  enable_agenda: boolean;
  enable_productivity: boolean;
  enable_wellness: boolean;
  enable_desktop: boolean;
  enable_tools: boolean;
  enable_system: boolean;
  enable_agents: boolean;
  show_media_volume: boolean;
  show_media_ambient: boolean;
  show_agenda_weather: boolean;
  show_agenda_calendar: boolean;
  show_agenda_meetings: boolean;
  default_prod_subtab: string;
  show_prod_pomodoro: boolean;
  show_prod_tasks: boolean;
  show_prod_notes: boolean;
  show_prod_reminders: boolean;
  default_desktop_subtab: string;
  show_desktop_clean: boolean;
  show_desktop_sort: boolean;
  show_desktop_folders: boolean;
  default_tool_subtab: string;
  show_tool_clipboard: boolean;
  show_tool_dictation: boolean;
  show_sys_cpu_ram: boolean;
  show_sys_battery: boolean;
  show_sys_disks: boolean;
  show_agents_webhook: boolean;
  pill_show_clock: boolean;
  pill_show_weather: boolean;
  pill_show_hydration: boolean;
  pill_show_cpu: boolean;
  pill_show_volume_hud: boolean;
  pill_show_media_status: boolean;
  pill_show_agent_status: boolean;
  pill_show_meeting_countdown: boolean;
  monitor_index: number;
  top_offset: number;
  weather_city: string;
  weather_lat: number;
  weather_lon: number;
  pomodoro_focus_min: number;
  pomodoro_short_min: number;
  pomodoro_long_min: number;
  sound_enabled: boolean;
  start_with_windows: boolean;
  auto_check_updates: boolean;
  water_goal_cups: number;
  water_cup_ml: number;
  water_reminder_enabled: boolean;
  water_reminder_min: number;
  eye_care_enabled: boolean;
  eye_care_interval_min: number;
  stretch_enabled: boolean;
  stretch_interval_min: number;
  clipboard_monitor_enabled: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  updated_at: number;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
  priority: "low" | "medium" | "high";
  created_at: number;
}

export interface ReminderItem {
  id: string;
  title: string;
  trigger_at: number;
  repeat_daily: boolean;
  done: boolean;
  snoozed_until: number | null;
}

export interface HydrationState {
  date: string;
  cups: number;
  last_drink_at: number | null;
}

export interface MeetingItem {
  id: string;
  title: string;
  start_at: number;
  duration_min: number;
  url: string | null;
  dismissed: boolean;
}

export interface ClipboardItem {
  id: string;
  text: string;
  pinned: boolean;
  copied_at: number;
}

export interface PersistedData {
  settings: AppSettings;
  notes: NoteItem[];
  tasks: TaskItem[];
  reminders: ReminderItem[];
  hydration: HydrationState;
  meetings: MeetingItem[];
  clipboard_history: ClipboardItem[];
}

export interface MediaInfo {
  has_media: boolean;
  title: string;
  artist: string;
  album: string;
  is_playing: boolean;
  position_secs: number;
  duration_secs: number;
  thumbnail_base64: string | null;
  app_id: string;
  updated_at_ms: number;
}

export interface VolumeInfo {
  level: number;
  muted: boolean;
  initial?: boolean;
}

export interface LyricLine {
  time_secs: number;
  text: string;
}

export interface LyricsResult {
  found: boolean;
  synced: LyricLine[];
  plain_lyrics: string | null;
}

export interface DiskStats {
  name: string;
  mount: string;
  used_gb: number;
  total_gb: number;
  percent: number;
}

export interface BatteryInfo {
  has_battery: boolean;
  percent: number;
  is_charging: boolean;
  ac_plugged: boolean;
}

export interface SystemStats {
  cpu_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  ram_percent: number;
  disks: DiskStats[];
  battery: BatteryInfo;
}

export interface WeatherData {
  temperature: number;
  apparent_temperature: number;
  humidity: number;
  weather_code: number;
  wind_speed: number;
  is_day: boolean;
  temp_max: number;
  temp_min: number;
  description: string;
}

export interface CitySearchResult {
  name: string;
  admin1: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
}

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  scale_factor: number;
}

export interface AiAgentInfo {
  id: string;
  name: string;
  status: "thinking" | "idle" | "done" | "waiting" | "error" | string;
  source: string;
  message: string;
  cpu_percent: number;
  updated_at_ms: number;
}

export interface PermissionRequest {
  id: string;
  agent: string;
  title: string;
  detail: string;
  created_at_ms: number;
}

export interface DesktopCategoryPreview {
  category: string;
  count: number;
  sample_files: string[];
}

export interface DesktopPreview {
  desktop_path: string;
  total_files: number;
  categories: DesktopCategoryPreview[];
  can_undo: boolean;
  last_organized_at: number | null;
}

export interface DesktopState {
  icons_visible: boolean;
  auto_arrange: boolean;
  snap_to_grid: boolean;
}

export interface UpdateInfo {
  current_version: string;
  latest_version: string;
  has_update: boolean;
  release_name: string;
  release_notes: string;
  release_url: string;
  download_url: string | null;
  asset_name: string | null;
  asset_size: number | null;
  published_at: string | null;
}

export interface UpdateProgress {
  downloaded: number;
  total: number;
  percent: number;
  stage: "downloading" | "installing" | string;
}

export type WellnessAlert =
  | { kind: "water" }
  | { kind: "eye"; remainingSecs: number }
  | { kind: "stretch"; tip: string };

export type AmbientMode = "rain" | "brown" | "arctic" | "lofi";

export type IslandTab =
  | "media"
  | "agenda"
  | "productivity"
  | "wellness"
  | "desktop"
  | "tools"
  | "system"
  | "agents"
  | "settings";

export type MascotMood =
  | "idle"
  | "music"
  | "focus"
  | "ai"
  | "alert"
  | "sleep"
  | "celebrate"
  | "hydrate";

export type PomodoroPhase = "focus" | "short" | "long";

export interface PomodoroState {
  phase: PomodoroPhase;
  running: boolean;
  remainingSecs: number;
  totalSecs: number;
}
