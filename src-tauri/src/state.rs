use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering};
use tauri::{AppHandle, Manager};

pub struct IslandFlags {
    pub auto_hide_fullscreen: AtomicBool,
    pub auto_hide_idle: AtomicBool,
    pub manual_hidden: AtomicBool,
    pub tray_reveal_trigger: AtomicBool,
    pub auto_hide_delay_ms: AtomicU64,
    pub top_trigger_width_px: AtomicU32,
}

impl Default for IslandFlags {
    fn default() -> Self {
        Self {
            auto_hide_fullscreen: AtomicBool::new(true),
            auto_hide_idle: AtomicBool::new(true),
            manual_hidden: AtomicBool::new(false),
            tray_reveal_trigger: AtomicBool::new(false),
            auto_hide_delay_ms: AtomicU64::new(450),
            top_trigger_width_px: AtomicU32::new(280),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppSettings {
    pub show_mascot: bool,
    pub show_lyrics: bool,
    pub show_lyrics_in_pill: bool,
    pub hover_to_expand: bool,
    pub auto_hide_idle: bool,
    pub auto_hide_fullscreen: bool,
    pub auto_hide_delay_ms: u64,
    pub top_trigger_width_px: u32,
    pub island_opacity: u8,
    pub accent_theme: String,
    pub collapsed_style: String,
    pub expanded_size: String,
    pub default_tab: String,
    pub remember_last_tab: bool,
    pub enable_media: bool,
    pub enable_agenda: bool,
    pub enable_productivity: bool,
    pub enable_wellness: bool,
    pub enable_desktop: bool,
    pub enable_tools: bool,
    pub enable_system: bool,
    pub enable_agents: bool,
    pub show_media_volume: bool,
    pub show_media_ambient: bool,
    pub show_agenda_weather: bool,
    pub show_agenda_calendar: bool,
    pub show_agenda_meetings: bool,
    pub default_prod_subtab: String,
    pub show_prod_pomodoro: bool,
    pub show_prod_tasks: bool,
    pub show_prod_notes: bool,
    pub show_prod_reminders: bool,
    pub default_desktop_subtab: String,
    pub show_desktop_clean: bool,
    pub show_desktop_sort: bool,
    pub show_desktop_folders: bool,
    pub default_tool_subtab: String,
    pub show_tool_clipboard: bool,
    pub show_tool_dictation: bool,
    pub show_sys_cpu_ram: bool,
    pub show_sys_battery: bool,
    pub show_sys_disks: bool,
    pub show_agents_webhook: bool,
    pub pill_show_clock: bool,
    pub pill_show_weather: bool,
    pub pill_show_hydration: bool,
    pub pill_show_cpu: bool,
    pub pill_show_volume_hud: bool,
    pub pill_show_media_status: bool,
    pub pill_show_agent_status: bool,
    pub pill_show_meeting_countdown: bool,
    pub monitor_index: usize,
    pub top_offset: i32,
    pub weather_city: String,
    pub weather_lat: f64,
    pub weather_lon: f64,
    pub pomodoro_focus_min: u32,
    pub pomodoro_short_min: u32,
    pub pomodoro_long_min: u32,
    pub sound_enabled: bool,
    pub start_with_windows: bool,
    pub auto_check_updates: bool,
    pub water_goal_cups: u32,
    pub water_cup_ml: u32,
    pub water_reminder_enabled: bool,
    pub water_reminder_min: u32,
    pub eye_care_enabled: bool,
    pub eye_care_interval_min: u32,
    pub stretch_enabled: bool,
    pub stretch_interval_min: u32,
    pub clipboard_monitor_enabled: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            show_mascot: true,
            show_lyrics: false,
            show_lyrics_in_pill: false,
            hover_to_expand: false,
            auto_hide_idle: true,
            auto_hide_fullscreen: true,
            auto_hide_delay_ms: 450,
            top_trigger_width_px: 280,
            island_opacity: 90,
            accent_theme: "ice".to_string(),
            collapsed_style: "notch".to_string(),
            expanded_size: "compact".to_string(),
            default_tab: "media".to_string(),
            remember_last_tab: true,
            enable_media: true,
            enable_agenda: true,
            enable_productivity: true,
            enable_wellness: true,
            enable_desktop: true,
            enable_tools: true,
            enable_system: true,
            enable_agents: true,
            show_media_volume: true,
            show_media_ambient: false,
            show_agenda_weather: true,
            show_agenda_calendar: true,
            show_agenda_meetings: true,
            default_prod_subtab: "pomodoro".to_string(),
            show_prod_pomodoro: true,
            show_prod_tasks: true,
            show_prod_notes: true,
            show_prod_reminders: true,
            default_desktop_subtab: "clean".to_string(),
            show_desktop_clean: true,
            show_desktop_sort: true,
            show_desktop_folders: true,
            default_tool_subtab: "clipboard".to_string(),
            show_tool_clipboard: true,
            show_tool_dictation: true,
            show_sys_cpu_ram: true,
            show_sys_battery: true,
            show_sys_disks: true,
            show_agents_webhook: true,
            pill_show_clock: true,
            pill_show_weather: true,
            pill_show_hydration: true,
            pill_show_cpu: true,
            pill_show_volume_hud: true,
            pill_show_media_status: true,
            pill_show_agent_status: true,
            pill_show_meeting_countdown: true,
            monitor_index: 0,
            top_offset: 0,
            weather_city: "São Paulo".to_string(),
            weather_lat: -23.5505,
            weather_lon: -46.6333,
            pomodoro_focus_min: 25,
            pomodoro_short_min: 5,
            pomodoro_long_min: 15,
            sound_enabled: true,
            start_with_windows: false,
            auto_check_updates: true,
            water_goal_cups: 8,
            water_cup_ml: 250,
            water_reminder_enabled: true,
            water_reminder_min: 60,
            eye_care_enabled: true,
            eye_care_interval_min: 20,
            stretch_enabled: true,
            stretch_interval_min: 60,
            clipboard_monitor_enabled: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteItem {
    pub id: String,
    pub title: String,
    pub content: String,
    pub pinned: bool,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskItem {
    pub id: String,
    pub text: String,
    pub done: bool,
    pub priority: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ReminderItem {
    pub id: String,
    pub title: String,
    pub trigger_at: i64,
    pub repeat_daily: bool,
    pub done: bool,
    pub snoozed_until: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct HydrationState {
    pub date: String,
    pub cups: u32,
    pub last_drink_at: Option<i64>,
}

impl Default for HydrationState {
    fn default() -> Self {
        Self {
            date: chrono::Local::now().format("%Y-%m-%d").to_string(),
            cups: 0,
            last_drink_at: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MeetingItem {
    pub id: String,
    pub title: String,
    pub start_at: i64,
    pub duration_min: u32,
    pub url: Option<String>,
    pub dismissed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClipboardItem {
    pub id: String,
    pub text: String,
    pub pinned: bool,
    pub copied_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct PersistedData {
    pub settings: AppSettings,
    pub notes: Vec<NoteItem>,
    pub tasks: Vec<TaskItem>,
    pub reminders: Vec<ReminderItem>,
    pub hydration: HydrationState,
    pub meetings: Vec<MeetingItem>,
    pub clipboard_history: Vec<ClipboardItem>,
}

fn state_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Falha ao resolver app_data_dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Falha ao criar diretório de dados: {e}"))?;
    }
    Ok(dir.join("state.json"))
}

pub fn load_persisted_sync(app: &AppHandle) -> PersistedData {
    let Ok(path) = state_file_path(app) else {
        return PersistedData::default();
    };
    if !path.exists() {
        return PersistedData::default();
    }
    match fs::read_to_string(&path) {
        Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
        Err(_) => PersistedData::default(),
    }
}

#[tauri::command]
pub fn load_app_data(app: AppHandle) -> Result<PersistedData, String> {
    Ok(load_persisted_sync(&app))
}

#[tauri::command]
pub fn save_app_data(
    app: AppHandle,
    data: PersistedData,
    flags: tauri::State<'_, std::sync::Arc<IslandFlags>>,
) -> Result<(), String> {
    flags
        .auto_hide_fullscreen
        .store(data.settings.auto_hide_fullscreen, Ordering::Relaxed);
    flags
        .auto_hide_idle
        .store(data.settings.auto_hide_idle, Ordering::Relaxed);
    flags
        .auto_hide_delay_ms
        .store(data.settings.auto_hide_delay_ms, Ordering::Relaxed);
    flags
        .top_trigger_width_px
        .store(data.settings.top_trigger_width_px, Ordering::Relaxed);
    let path = state_file_path(&app)?;
    let json = serde_json::to_string_pretty(&data)
        .map_err(|e| format!("Erro ao serializar estado: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Erro ao gravar state.json: {e}"))?;
    Ok(())
}
