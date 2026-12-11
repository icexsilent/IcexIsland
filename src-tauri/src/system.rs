use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use sysinfo::{Disks, System};
use tauri::{AppHandle, Manager, PhysicalPosition};
use windows::core::{PCWSTR, PWSTR};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::System::Registry::{
    RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
    HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_SZ,
};

pub struct SysMonitorState {
    pub sys: Mutex<System>,
}

impl Default for SysMonitorState {
    fn default() -> Self {
        let mut sys = System::new_all();
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        Self {
            sys: Mutex::new(sys),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiskStats {
    pub name: String,
    pub mount: String,
    pub used_gb: f64,
    pub total_gb: f64,
    pub percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatteryInfo {
    pub has_battery: bool,
    pub percent: u8,
    pub is_charging: bool,
    pub ac_plugged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemStats {
    pub cpu_percent: f32,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_percent: f32,
    pub disks: Vec<DiskStats>,
    pub battery: BatteryInfo,
}

fn read_battery_info() -> BatteryInfo {
    let mut status = SYSTEM_POWER_STATUS::default();
    let ok = unsafe { GetSystemPowerStatus(&mut status).is_ok() };
    if !ok {
        return BatteryInfo {
            has_battery: false,
            percent: 100,
            is_charging: false,
            ac_plugged: true,
        };
    }

    let no_battery = (status.BatteryFlag & 128) != 0 || status.BatteryLifePercent == 255;
    let is_charging = (status.BatteryFlag & 8) != 0;
    let ac_plugged = status.ACLineStatus == 1;

    BatteryInfo {
        has_battery: !no_battery,
        percent: if no_battery {
            100
        } else {
            status.BatteryLifePercent.min(100)
        },
        is_charging,
        ac_plugged,
    }
}

#[tauri::command]
pub fn get_system_stats(state: tauri::State<'_, SysMonitorState>) -> Result<SystemStats, String> {
    let mut sys = state
        .sys
        .lock()
        .map_err(|_| "Falha ao travar SysMonitorState".to_string())?;
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let cpu_percent = sys.global_cpu_usage().clamp(0.0, 100.0);
    let total_mem = sys.total_memory() as f64;
    let used_mem = sys.used_memory() as f64;
    let ram_total_gb = total_mem / 1_073_741_824.0;
    let ram_used_gb = used_mem / 1_073_741_824.0;
    let ram_percent = if total_mem > 0.0 {
        ((used_mem / total_mem) * 100.0) as f32
    } else {
        0.0
    };

    let disks_list = Disks::new_with_refreshed_list();
    let mut disks = Vec::new();
    for disk in disks_list.list() {
        let total = disk.total_space() as f64;
        if total <= 0.0 {
            continue;
        }
        let avail = disk.available_space() as f64;
        let used = (total - avail).max(0.0);
        let total_gb = total / 1_073_741_824.0;
        let used_gb = used / 1_073_741_824.0;
        let percent = ((used / total) * 100.0) as f32;

        disks.push(DiskStats {
            name: disk.name().to_string_lossy().to_string(),
            mount: disk.mount_point().to_string_lossy().to_string(),
            used_gb,
            total_gb,
            percent,
        });
    }

    Ok(SystemStats {
        cpu_percent,
        ram_used_gb,
        ram_total_gb,
        ram_percent,
        disks,
        battery: read_battery_info(),
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherData {
    pub temperature: f64,
    pub apparent_temperature: f64,
    pub humidity: i64,
    pub weather_code: i64,
    pub wind_speed: f64,
    pub is_day: bool,
    pub temp_max: f64,
    pub temp_min: f64,
    pub description: String,
}

#[derive(Debug, Deserialize)]
struct OpenMeteoCurrent {
    temperature_2m: f64,
    apparent_temperature: f64,
    relative_humidity_2m: i64,
    weather_code: i64,
    wind_speed_10m: f64,
    is_day: i64,
}

#[derive(Debug, Deserialize)]
struct OpenMeteoDaily {
    temperature_2m_max: Vec<f64>,
    temperature_2m_min: Vec<f64>,
}

#[derive(Debug, Deserialize)]
struct OpenMeteoResponse {
    current: OpenMeteoCurrent,
    daily: OpenMeteoDaily,
}

fn wmo_description_pt(code: i64) -> &'static str {
    match code {
        0 => "Céu limpo",
        1 => "Predominantemente limpo",
        2 => "Parcialmente nublado",
        3 => "Nublado",
        45 | 48 => "Neblina",
        51 | 53 | 55 => "Garoa",
        56 | 57 => "Garoa congelante",
        61 | 63 | 65 => "Chuva",
        66 | 67 => "Chuva congelante",
        71 | 73 | 75 | 77 => "Neve",
        80 | 81 | 82 => "Pancadas de chuva",
        85 | 86 => "Neve forte",
        95 => "Trovoada",
        96 | 99 => "Trovoada com granizo",
        _ => "Tempo variável",
    }
}

#[tauri::command]
pub async fn get_weather(lat: f64, lon: f64) -> Result<WeatherData, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| format!("{e}"))?;

    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1"
    );

    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Erro ao buscar clima: {e}"))?
        .json::<OpenMeteoResponse>()
        .await
        .map_err(|e| format!("Erro ao interpretar clima: {e}"))?;

    Ok(WeatherData {
        temperature: resp.current.temperature_2m,
        apparent_temperature: resp.current.apparent_temperature,
        humidity: resp.current.relative_humidity_2m,
        weather_code: resp.current.weather_code,
        wind_speed: resp.current.wind_speed_10m,
        is_day: resp.current.is_day == 1,
        temp_max: resp
            .daily
            .temperature_2m_max
            .first()
            .copied()
            .unwrap_or(resp.current.temperature_2m),
        temp_min: resp
            .daily
            .temperature_2m_min
            .first()
            .copied()
            .unwrap_or(resp.current.temperature_2m),
        description: wmo_description_pt(resp.current.weather_code).to_string(),
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CitySearchResult {
    pub name: String,
    pub admin1: Option<String>,
    pub country: Option<String>,
    pub latitude: f64,
    pub longitude: f64,
}

#[derive(Debug, Deserialize)]
struct GeocodeResponse {
    results: Option<Vec<CitySearchResult>>,
}

#[tauri::command]
pub async fn search_cities(query: String) -> Result<Vec<CitySearchResult>, String> {
    let trimmed = query.trim();
    if trimmed.len() < 2 {
        return Ok(vec![]);
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .map_err(|e| format!("{e}"))?;

    let resp = client
        .get("https://geocoding-api.open-meteo.com/v1/search")
        .query(&[
            ("name", trimmed),
            ("count", "6"),
            ("language", "pt"),
            ("format", "json"),
        ])
        .send()
        .await
        .map_err(|e| format!("Erro na busca de cidades: {e}"))?
        .json::<GeocodeResponse>()
        .await
        .map_err(|e| format!("Erro JSON geocoding: {e}"))?;

    Ok(resp.results.unwrap_or_default())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub scale_factor: f64,
}

#[tauri::command]
pub fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app
        .available_monitors()
        .map_err(|e| format!("Erro ao listar monitores: {e}"))?;
    Ok(monitors
        .into_iter()
        .enumerate()
        .map(|(i, m)| MonitorInfo {
            index: i,
            name: m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Monitor {}", i + 1)),
            width: m.size().width,
            height: m.size().height,
            scale_factor: m.scale_factor(),
        })
        .collect())
}

pub fn position_window_on_monitor(app: &AppHandle, monitor_index: usize, top_offset: i32) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let Ok(monitors) = app.available_monitors() else {
        return;
    };
    let Some(monitor) = monitors.get(monitor_index).or_else(|| monitors.first()) else {
        return;
    };

    let scale = monitor.scale_factor();
    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let win_size = win
        .outer_size()
        .unwrap_or(tauri::PhysicalSize::new((500.0 * scale) as u32, (470.0 * scale) as u32));

    let x = mon_pos.x + ((mon_size.width as i32 - win_size.width as i32) / 2);
    let y = mon_pos.y + ((top_offset.max(0) as f64) * scale).round() as i32;

    let _ = win.set_position(PhysicalPosition::new(x, y));
}

#[tauri::command]
pub fn reposition_island(app: AppHandle, monitor_index: usize, top_offset: i32) {
    position_window_on_monitor(&app, monitor_index, top_offset);
}

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const VALUE_NAME: &str = "IcexIsland";

#[tauri::command]
pub fn get_autostart() -> bool {
    unsafe {
        let subkey = to_wide(RUN_SUBKEY);
        let value = to_wide(VALUE_NAME);
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
        .is_err()
        {
            return false;
        }
        let mut buf = [0u16; 512];
        let mut buf_size = (buf.len() * 2) as u32;
        let res = RegQueryValueExW(
            hkey,
            PCWSTR(value.as_ptr()),
            None,
            None,
            Some(buf.as_mut_ptr() as *mut u8),
            Some(&mut buf_size),
        );
        let _ = RegCloseKey(hkey);
        res.is_ok() && buf_size > 2
    }
}

#[tauri::command]
pub fn set_autostart(enabled: bool) -> Result<(), String> {
    unsafe {
        let subkey = to_wide(RUN_SUBKEY);
        let value = to_wide(VALUE_NAME);
        let mut hkey = HKEY::default();
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_WRITE,
            &mut hkey,
        )
        .ok()
        .map_err(|e| format!("Erro ao abrir registro: {e}"))?;

        let result = if enabled {
            let exe_path = std::env::current_exe().map_err(|e| format!("{e}"))?;
            let quoted = format!("\"{}\"", exe_path.to_string_lossy());
            let wide = to_wide(&quoted);
            let bytes =
                std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2);
            RegSetValueExW(hkey, PCWSTR(value.as_ptr()), 0, REG_SZ, Some(bytes))
                .ok()
                .map_err(|e| format!("Erro ao gravar autostart: {e}"))
        } else {
            let _ = RegDeleteValueW(hkey, PCWSTR(value.as_ptr()));
            Ok(())
        };

        let _ = RegCloseKey(hkey);
        let _ = PWSTR::null();
        result
    }
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("URL inválida: apenas http:// ou https:// são permitidos".to_string());
    }
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    std::process::Command::new("cmd")
        .args(["/C", "start", "", trimmed])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("Falha ao abrir link: {e}"))?;
    Ok(())
}
