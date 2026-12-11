mod agents;
mod media;
mod state;
mod system;
mod tools;

use agents::{spawn_webhook_server, AgentsMonitor};
use media::{query_media_sync, query_volume_sync, MediaCache, MediaInfo, VolumeInfo};
use state::load_persisted_sync;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use system::{position_window_on_monitor, SysMonitorState};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsWindowVisible,
    SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
};

#[derive(Debug, Clone, Default)]
pub struct IslandHitbox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub expanded: bool,
}

pub struct HitboxState {
    pub bounds: Mutex<IslandHitbox>,
}

impl Default for HitboxState {
    fn default() -> Self {
        Self {
            bounds: Mutex::new(IslandHitbox {
                x: 110.0,
                y: 0.0,
                width: 240.0,
                height: 40.0,
                expanded: false,
            }),
        }
    }
}

#[tauri::command]
fn set_island_bounds(
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    expanded: bool,
    hitbox: tauri::State<'_, Arc<HitboxState>>,
) {
    if let Ok(mut b) = hitbox.bounds.lock() {
        b.x = x;
        b.y = y;
        b.width = width;
        b.height = height;
        b.expanded = expanded;
    }
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

fn apply_tool_window_style(win: &tauri::WebviewWindow) {
    if let Ok(raw_hwnd) = win.hwnd() {
        unsafe {
            let hwnd = HWND(raw_hwnd.0);
            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_style | (WS_EX_TOOLWINDOW.0 as isize));
        }
    }
}

fn is_foreground_fullscreen(own_hwnd: isize) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || (fg.0 as isize) == own_hwnd || !IsWindowVisible(fg).as_bool() {
            return false;
        }
        let mut rect = RECT::default();
        if GetWindowRect(fg, &mut rect).is_err() {
            return false;
        }
        let hmon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        let mut mon_info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !GetMonitorInfoW(hmon, &mut mon_info).as_bool() {
            return false;
        }
        let mon_rect = mon_info.rcMonitor;
        let mon_w = (mon_rect.right - mon_rect.left) as f64;
        let mon_h = (mon_rect.bottom - mon_rect.top) as f64;
        if mon_w <= 0.0 || mon_h <= 0.0 {
            return false;
        }

        // Compara também com o monitor onde a própria ilha está posicionada
        let own_mon = MonitorFromWindow(HWND(own_hwnd as *mut _), MONITOR_DEFAULTTONEAREST);
        if own_mon != hmon {
            return false;
        }

        let win_w = (rect.right - rect.left) as f64;
        let win_h = (rect.bottom - rect.top) as f64;
        win_w >= mon_w * 0.99 && win_h >= mon_h * 0.99
    }
}

fn spawn_hitbox_and_fullscreen_loop(
    app: AppHandle,
    hitbox: Arc<HitboxState>,
    auto_hide_fs: Arc<AtomicBool>,
    manual_hidden: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        let mut last_ignore: Option<bool> = None;
        let mut prev_lbutton_down = false;
        let mut fs_hidden = false;
        let mut tick_count: u32 = 0;

        loop {
            std::thread::sleep(Duration::from_millis(35));
            tick_count = tick_count.wrapping_add(1);

            let Some(win) = app.get_webview_window("main") else {
                continue;
            };

            let own_hwnd = win.hwnd().map(|h| h.0 as isize).unwrap_or(0);

            if tick_count % 28 == 0 && own_hwnd != 0 {
                if auto_hide_fs.load(Ordering::Relaxed) && !manual_hidden.load(Ordering::Relaxed) {
                    let is_fs = is_foreground_fullscreen(own_hwnd);
                    if is_fs && !fs_hidden {
                        let _ = win.hide();
                        fs_hidden = true;
                    } else if !is_fs && fs_hidden {
                        let _ = win.show();
                        fs_hidden = false;
                    }
                } else if fs_hidden && !manual_hidden.load(Ordering::Relaxed) {
                    let _ = win.show();
                    fs_hidden = false;
                }
            }

            if manual_hidden.load(Ordering::Relaxed) || fs_hidden {
                continue;
            }

            let Ok(win_pos) = win.outer_position() else {
                continue;
            };
            let scale = win.scale_factor().unwrap_or(1.0);
            let bounds = hitbox
                .bounds
                .lock()
                .map(|b| b.clone())
                .unwrap_or_default();

            let mut cursor = POINT::default();
            let got_cursor = unsafe { GetCursorPos(&mut cursor).is_ok() };
            if !got_cursor {
                continue;
            }

            let margin = 8.0 * scale;
            let left = (win_pos.x as f64) + bounds.x * scale - margin;
            let top = (win_pos.y as f64) + bounds.y * scale - margin;
            let right = left + bounds.width * scale + margin * 2.0;
            let bottom = top + bounds.height * scale + margin * 2.0;

            let inside = (cursor.x as f64) >= left
                && (cursor.x as f64) <= right
                && (cursor.y as f64) >= top
                && (cursor.y as f64) <= bottom;

            let should_ignore = !inside;
            if last_ignore != Some(should_ignore) {
                if win.set_ignore_cursor_events(should_ignore).is_ok() {
                    last_ignore = Some(should_ignore);
                }
            }

            let lbutton_down = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            let just_clicked = lbutton_down && !prev_lbutton_down;
            prev_lbutton_down = lbutton_down;

            if just_clicked && bounds.expanded && !inside {
                let _ = app.emit("island-outside-click", ());
            }
        }
    });
}

fn spawn_background_pollers(
    app: AppHandle,
    media_cache: Arc<MediaCache>,
    agents_monitor: Arc<AgentsMonitor>,
) {
    tauri::async_runtime::spawn(async move {
        let mut last_media: Option<MediaInfo> = None;
        let mut last_volume: Option<VolumeInfo> = None;
        let mut last_clip_seq: u32 = tools::get_clipboard_seq();
        let mut tick: u64 = 0;

        loop {
            let clip_seq = tools::get_clipboard_seq();
            if clip_seq != last_clip_seq {
                last_clip_seq = clip_seq;
                if let Some(clip_text) = tools::read_clipboard_text() {
                    let _ = app.emit("clipboard-update", &clip_text);
                }
            }

            let cache_clone = media_cache.clone();
            let (media_res, vol_res) = tokio::task::spawn_blocking(move || {
                let m = query_media_sync(&cache_clone);
                let v = query_volume_sync().ok();
                (m, v)
            })
            .await
            .unwrap_or_default();

            let media_changed = match &last_media {
                None => true,
                Some(prev) => {
                    prev.has_media != media_res.has_media
                        || prev.title != media_res.title
                        || prev.artist != media_res.artist
                        || prev.is_playing != media_res.is_playing
                        || (prev.position_secs - media_res.position_secs).abs() > 0.8
                        || (prev.duration_secs - media_res.duration_secs).abs() > 0.5
                }
            };
            if media_changed {
                let _ = app.emit("media-update", &media_res);
                last_media = Some(media_res);
            }

            if let Some(vol) = vol_res {
                let vol_changed = match &last_volume {
                    None => true,
                    Some(prev) => (prev.level - vol.level).abs() >= 0.5 || prev.muted != vol.muted,
                };
                if vol_changed {
                    let is_initial = last_volume.is_none();
                    let _ = app.emit(
                        "volume-update",
                        serde_json::json!({
                            "level": vol.level,
                            "muted": vol.muted,
                            "initial": is_initial
                        }),
                    );
                    last_volume = Some(vol);
                }
            }

            if tick % 4 == 0 {
                let mon = agents_monitor.clone();
                let list = tokio::task::spawn_blocking(move || agents::scan_ai_agents(&mon))
                    .await
                    .unwrap_or_default();
                let _ = app.emit("agents-update", &list);
            }

            tick = tick.wrapping_add(1);
            tokio::time::sleep(Duration::from_secs(1)).await;
        }
    });
}

fn setup_tray(app: &AppHandle, manual_hidden: Arc<AtomicBool>) -> tauri::Result<()> {
    let toggle_expand = MenuItem::with_id(app, "toggle_expand", "Expandir / Recolher", true, None::<&str>)?;
    let toggle_visible = MenuItem::with_id(app, "toggle_visible", "Mostrar / Ocultar", true, None::<&str>)?;
    let open_settings = MenuItem::with_id(app, "open_settings", "Configurações", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Sair do IcexIsland", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&toggle_expand, &toggle_visible, &open_settings, &sep, &quit])?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("IcexIsland — Dynamic Island")
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let hidden_flag = manual_hidden.clone();
    builder
        .on_menu_event(move |app_handle, event| match event.id.as_ref() {
            "toggle_expand" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    hidden_flag.store(false, Ordering::Relaxed);
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-toggle-expand", ());
            }
            "toggle_visible" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let currently_hidden = hidden_flag.load(Ordering::Relaxed);
                    if currently_hidden {
                        hidden_flag.store(false, Ordering::Relaxed);
                        let _ = win.show();
                    } else {
                        hidden_flag.store(true, Ordering::Relaxed);
                        let _ = win.hide();
                    }
                }
            }
            "open_settings" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    hidden_flag.store(false, Ordering::Relaxed);
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-open-settings", ());
            }
            "quit" => {
                app_handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app_handle = tray.app_handle();
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-toggle-expand", ());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let media_cache = Arc::new(MediaCache::default());
    let agents_monitor = Arc::new(AgentsMonitor::default());
    let hitbox_state = Arc::new(HitboxState::default());
    let auto_hide_fullscreen = Arc::new(AtomicBool::new(true));
    let manual_hidden = Arc::new(AtomicBool::new(false));

    tauri::Builder::default()
        .manage(media_cache.clone())
        .manage(agents_monitor.clone())
        .manage(hitbox_state.clone())
        .manage(auto_hide_fullscreen.clone())
        .manage(SysMonitorState::default())
        .invoke_handler(tauri::generate_handler![
            set_island_bounds,
            quit_app,
            state::load_app_data,
            state::save_app_data,
            media::get_media_state,
            media::media_play_pause,
            media::media_next,
            media::media_previous,
            media::get_volume,
            media::set_volume,
            media::toggle_mute,
            media::fetch_lyrics,
            system::get_system_stats,
            system::get_weather,
            system::search_cities,
            system::list_monitors,
            system::reposition_island,
            system::get_autostart,
            system::set_autostart,
            system::open_external_url,
            agents::get_ai_agents,
            agents::get_pending_permissions,
            agents::respond_agent_permission,
            agents::trigger_test_permission,
            tools::set_clipboard_text,
            tools::preview_desktop_organize,
            tools::organize_desktop,
            tools::undo_desktop_organize,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let saved = load_persisted_sync(&handle);
            auto_hide_fullscreen.store(saved.settings.auto_hide_fullscreen, Ordering::Relaxed);

            if let Some(win) = handle.get_webview_window("main") {
                apply_tool_window_style(&win);
                position_window_on_monitor(
                    &handle,
                    saved.settings.monitor_index,
                    saved.settings.top_offset,
                );
            }

            let _ = setup_tray(&handle, manual_hidden.clone());
            spawn_hitbox_and_fullscreen_loop(
                handle.clone(),
                hitbox_state.clone(),
                auto_hide_fullscreen.clone(),
                manual_hidden.clone(),
            );
            spawn_webhook_server(handle.clone(), agents_monitor.clone());
            spawn_background_pollers(handle, media_cache.clone(), agents_monitor.clone());

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar IcexIsland");
}
