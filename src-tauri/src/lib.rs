mod agents;
mod media;
mod state;
mod system;
mod tools;
mod updater;

use agents::{spawn_webhook_server, AgentsMonitor};
use media::{query_media_sync, query_volume_sync, MediaCache, MediaInfo, VolumeInfo};
use state::{load_persisted_sync, IslandFlags};
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use system::{position_window_on_monitor, SysMonitorState};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetCursorPos, GetDesktopWindow, GetForegroundWindow, GetShellWindow,
    GetWindowLongPtrW, GetWindowRect, IsWindowVisible, SetWindowLongPtrW, GWL_EXSTYLE,
    WS_EX_TOOLWINDOW,
};

#[derive(Debug, Clone, Default)]
pub struct IslandHitbox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub expanded: bool,
    pub force_visible: bool,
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
                width: 262.0,
                height: 40.0,
                expanded: false,
                force_visible: false,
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
    force_visible: bool,
    hitbox: tauri::State<'_, Arc<HitboxState>>,
) {
    if let Ok(mut b) = hitbox.bounds.lock() {
        b.x = x;
        b.y = y;
        b.width = width;
        b.height = height;
        b.expanded = expanded;
        b.force_visible = force_visible;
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

fn is_shell_or_desktop_class(hwnd: HWND) -> bool {
    let mut buf = [0u16; 128];
    let len = unsafe { GetClassNameW(hwnd, &mut buf) };
    if len <= 0 {
        return false;
    }
    let class_name = String::from_utf16_lossy(&buf[..len as usize]);
    matches!(
        class_name.as_str(),
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "Windows.UI.Core.CoreWindow"
            | "XamlExplorerHostIslandWindow"
            | "MultitaskingViewFrame"
    )
}

fn is_foreground_fullscreen(own_hwnd: isize) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || (fg.0 as isize) == own_hwnd || !IsWindowVisible(fg).as_bool() {
            return false;
        }
        if fg == GetDesktopWindow() || fg == GetShellWindow() || is_shell_or_desktop_class(fg) {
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

        let own_mon = MonitorFromWindow(HWND(own_hwnd as *mut _), MONITOR_DEFAULTTONEAREST);
        if own_mon != hmon {
            return false;
        }

        let win_w = (rect.right - rect.left) as f64;
        let win_h = (rect.bottom - rect.top) as f64;
        rect.left <= mon_rect.left
            && rect.top <= mon_rect.top
            && win_w >= mon_w * 0.99
            && win_h >= mon_h * 0.99
    }
}

fn spawn_hitbox_and_fullscreen_loop(
    app: AppHandle,
    hitbox: Arc<HitboxState>,
    flags: Arc<IslandFlags>,
) {
    std::thread::spawn(move || {
        let mut last_ignore: Option<bool> = None;
        let mut prev_lbutton_down = false;
        let mut fs_hidden = false;
        let mut tick_count: u32 = 0;
        let mut revealed = !flags.auto_hide_idle.load(Ordering::Relaxed);
        let mut last_active_instant = Instant::now();

        loop {
            std::thread::sleep(Duration::from_millis(35));
            tick_count = tick_count.wrapping_add(1);

            let Some(win) = app.get_webview_window("main") else {
                continue;
            };

            let own_hwnd = win.hwnd().map(|h| h.0 as isize).unwrap_or(0);

            if tick_count % 28 == 0 && own_hwnd != 0 {
                if flags.auto_hide_fullscreen.load(Ordering::Relaxed)
                    && !flags.manual_hidden.load(Ordering::Relaxed)
                {
                    let is_fs = is_foreground_fullscreen(own_hwnd);
                    if is_fs && !fs_hidden {
                        let _ = win.hide();
                        fs_hidden = true;
                    } else if !is_fs && fs_hidden {
                        let _ = win.show();
                        fs_hidden = false;
                    }
                } else if fs_hidden && !flags.manual_hidden.load(Ordering::Relaxed) {
                    let _ = win.show();
                    fs_hidden = false;
                }
            }

            if flags.manual_hidden.load(Ordering::Relaxed) || fs_hidden {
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
            if unsafe { GetCursorPos(&mut cursor).is_err() } {
                continue;
            }

            // Monitor atual da ilha para definir a zona do topo máximo central
            let mut mon_rect = RECT {
                left: win_pos.x,
                top: win_pos.y,
                right: win_pos.x + (500.0 * scale) as i32,
                bottom: win_pos.y + (470.0 * scale) as i32,
            };
            if own_hwnd != 0 {
                let hmon =
                    unsafe { MonitorFromWindow(HWND(own_hwnd as *mut _), MONITOR_DEFAULTTONEAREST) };
                let mut mon_info = MONITORINFO {
                    cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                if unsafe { GetMonitorInfoW(hmon, &mut mon_info).as_bool() } {
                    mon_rect = mon_info.rcMonitor;
                }
            }

            let mon_center_x = (mon_rect.left + mon_rect.right) as f64 / 2.0;
            let half_w = (flags
                .top_trigger_width_px
                .load(Ordering::Relaxed)
                .clamp(100, 600) as f64)
                * 0.5
                * scale;
            let in_top_trigger = (cursor.x as f64) >= (mon_center_x - half_w)
                && (cursor.x as f64) <= (mon_center_x + half_w)
                && (cursor.y as f64) >= (mon_rect.top as f64 - 2.0)
                && (cursor.y as f64) <= (mon_rect.top as f64 + 14.0 * scale);

            let margin = 8.0 * scale;
            let left = (win_pos.x as f64) + bounds.x * scale - margin;
            let top = ((win_pos.y as f64) + bounds.y * scale - margin).min(mon_rect.top as f64);
            let right = left + bounds.width * scale + margin * 2.0;
            let bottom = ((win_pos.y as f64) + bounds.y * scale - margin) + bounds.height * scale + margin * 2.0;

            let inside_pill = (cursor.x as f64) >= left
                && (cursor.x as f64) <= right
                && (cursor.y as f64) >= top
                && (cursor.y as f64) <= bottom;

            // Máquina de estados para auto-ocultar quando o mouse sair do topo central
            if flags.tray_reveal_trigger.swap(false, Ordering::Relaxed) {
                last_active_instant = Instant::now();
                if !revealed {
                    revealed = true;
                    let _ = app.emit("island-reveal", true);
                }
            }

            let auto_hide_idle = flags.auto_hide_idle.load(Ordering::Relaxed);
            let delay_ms = flags
                .auto_hide_delay_ms
                .load(Ordering::Relaxed)
                .clamp(150, 3000);
            if !auto_hide_idle {
                if !revealed {
                    revealed = true;
                    let _ = app.emit("island-reveal", true);
                }
            } else if bounds.expanded
                || bounds.force_visible
                || in_top_trigger
                || (revealed && inside_pill)
            {
                last_active_instant = Instant::now();
                if !revealed {
                    revealed = true;
                    let _ = app.emit("island-reveal", true);
                }
            } else if revealed && last_active_instant.elapsed() >= Duration::from_millis(delay_ms) {
                revealed = false;
                let _ = app.emit("island-reveal", false);
            }

            let should_ignore = !(revealed && (inside_pill || in_top_trigger));
            if last_ignore != Some(should_ignore) {
                if win.set_ignore_cursor_events(should_ignore).is_ok() {
                    last_ignore = Some(should_ignore);
                }
            }

            let lbutton_down = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            let just_clicked = lbutton_down && !prev_lbutton_down;
            prev_lbutton_down = lbutton_down;

            if just_clicked && bounds.expanded && !inside_pill {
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

fn setup_tray(app: &AppHandle, flags: Arc<IslandFlags>) -> tauri::Result<()> {
    let toggle_expand =
        MenuItem::with_id(app, "toggle_expand", "Expandir / Recolher", true, None::<&str>)?;
    let toggle_visible =
        MenuItem::with_id(app, "toggle_visible", "Mostrar / Ocultar", true, None::<&str>)?;
    let open_settings =
        MenuItem::with_id(app, "open_settings", "Configurações", true, None::<&str>)?;
    let check_updates =
        MenuItem::with_id(app, "check_updates", "Verificar atualizações", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Sair do IcexIsland", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&toggle_expand, &toggle_visible, &open_settings, &check_updates, &sep, &quit],
    )?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("IcexIsland — Dynamic Island")
        .show_menu_on_left_click(false);

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let menu_flags = flags.clone();
    let click_flags = flags;
    builder
        .on_menu_event(move |app_handle, event| match event.id.as_ref() {
            "toggle_expand" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    menu_flags.manual_hidden.store(false, Ordering::Relaxed);
                    menu_flags.tray_reveal_trigger.store(true, Ordering::Relaxed);
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-toggle-expand", ());
            }
            "toggle_visible" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let currently_hidden = menu_flags.manual_hidden.load(Ordering::Relaxed);
                    if currently_hidden {
                        menu_flags.manual_hidden.store(false, Ordering::Relaxed);
                        menu_flags.tray_reveal_trigger.store(true, Ordering::Relaxed);
                        let _ = win.show();
                    } else {
                        menu_flags.manual_hidden.store(true, Ordering::Relaxed);
                        let _ = win.hide();
                    }
                }
            }
            "open_settings" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    menu_flags.manual_hidden.store(false, Ordering::Relaxed);
                    menu_flags.tray_reveal_trigger.store(true, Ordering::Relaxed);
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-open-settings", ());
            }
            "check_updates" => {
                if let Some(win) = app_handle.get_webview_window("main") {
                    menu_flags.manual_hidden.store(false, Ordering::Relaxed);
                    menu_flags.tray_reveal_trigger.store(true, Ordering::Relaxed);
                    let _ = win.show();
                }
                let _ = app_handle.emit("tray-check-updates", ());
            }
            "quit" => {
                app_handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(move |tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app_handle = tray.app_handle();
                if let Some(win) = app_handle.get_webview_window("main") {
                    click_flags.manual_hidden.store(false, Ordering::Relaxed);
                    click_flags.tray_reveal_trigger.store(true, Ordering::Relaxed);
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
    let island_flags = Arc::new(IslandFlags::default());

    tauri::Builder::default()
        .manage(media_cache.clone())
        .manage(agents_monitor.clone())
        .manage(hitbox_state.clone())
        .manage(island_flags.clone())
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
            tools::get_desktop_state,
            tools::set_desktop_icons_visible,
            tools::sort_desktop_icons,
            tools::set_desktop_layout_flag,
            tools::archive_desktop_clean,
            updater::get_app_version,
            updater::check_for_updates,
            updater::download_and_install_update,
        ])
        .setup(move |app| {
            let handle = app.handle().clone();
            let saved = load_persisted_sync(&handle);
            island_flags
                .auto_hide_fullscreen
                .store(saved.settings.auto_hide_fullscreen, Ordering::Relaxed);
            island_flags
                .auto_hide_idle
                .store(saved.settings.auto_hide_idle, Ordering::Relaxed);
            island_flags
                .auto_hide_delay_ms
                .store(saved.settings.auto_hide_delay_ms, Ordering::Relaxed);
            island_flags
                .top_trigger_width_px
                .store(saved.settings.top_trigger_width_px, Ordering::Relaxed);

            if let Some(win) = handle.get_webview_window("main") {
                apply_tool_window_style(&win);
                let eff_offset = if saved.settings.collapsed_style == "notch" {
                    0
                } else {
                    saved.settings.top_offset
                };
                position_window_on_monitor(&handle, saved.settings.monitor_index, eff_offset);
            }

            let _ = setup_tray(&handle, island_flags.clone());
            spawn_hitbox_and_fullscreen_loop(handle.clone(), hitbox_state.clone(), island_flags);
            spawn_webhook_server(handle.clone(), agents_monitor.clone());
            spawn_background_pollers(handle, media_cache.clone(), agents_monitor.clone());

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Erro ao iniciar IcexIsland");
}
