mod auth;
mod commands;
mod db;
mod media;
mod runtime_guard;
mod wallpaper;

use serde::Serialize;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppRuntimeInfo {
    version: &'static str,
    platform: &'static str,
    slice: u8,
}

#[tauri::command]
fn get_runtime_info() -> AppRuntimeInfo {
    AppRuntimeInfo {
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        slice: 6,
    }
}

fn show_and_focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        if !window.is_maximized().unwrap_or(true) {
            let _ = window.maximize();
        }
        let _ = window.set_focus();
    }
}

fn setup_system_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show_item = MenuItem::with_id(app, "show", "Show Dashboard", true, None::<&str>)?;
    let theme_item = MenuItem::with_id(app, "theme-studio", "Theme Studio", true, None::<&str>)?;
    let edit_layout_item =
        MenuItem::with_id(app, "edit-layout", "Toggle Edit Layout", true, None::<&str>)?;
    let wallpaper_mode_item = MenuItem::with_id(
        app,
        "wallpaper-mode",
        "Toggle Wallpaper Mode",
        true,
        None::<&str>,
    )?;
    let wallpaper_layer_item = MenuItem::with_id(
        app,
        "wallpaper-layer",
        "Toggle Desktop Layer",
        true,
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item,
            &theme_item,
            &edit_layout_item,
            &wallpaper_mode_item,
            &wallpaper_layer_item,
            &separator,
            &quit_item,
        ],
    )?;

    let mut tray_builder = TrayIconBuilder::new()
        .tooltip("Wallpaper Dashboard")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app_handle, event| {
            let id = event.id.as_ref();
            match id {
                "show" => {
                    show_and_focus_main_window(app_handle);
                }
                "theme-studio" | "edit-layout" | "wallpaper-mode" => {
                    show_and_focus_main_window(app_handle);
                    let _ = app_handle.emit("tray:action", id);
                }
                "wallpaper-layer" => {
                    let _ = app_handle.emit("tray:action", id);
                }
                "quit" => {
                    app_handle.exit(0);
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_and_focus_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }

    tray_builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
            let conn = db::init_db(&data_dir)?;
            app.manage(db::DbState(Mutex::new(conn)));
            app.manage(commands::system::SystemMonitorState::new());
            app.manage(commands::weather::WeatherCacheState::new());
            app.manage(media::start_media_listener(app.handle().clone()));
            app.manage(wallpaper::WallpaperHookState::default());
            app.manage(runtime_guard::start_auto_pause_watcher(
                app.handle().clone(),
            ));
            setup_system_tray(app.handle())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_runtime_info,
            commands::todo::get_todos,
            commands::todo::create_todo,
            commands::todo::restore_todo,
            commands::todo::toggle_todo,
            commands::todo::update_todo_title,
            commands::todo::update_todo,
            commands::todo::delete_todo,
            commands::notes::get_note,
            commands::notes::save_note,
            commands::schedule::get_schedules,
            commands::schedule::create_schedule,
            commands::schedule::update_schedule,
            commands::schedule::delete_schedule,
            commands::settings::load_settings,
            commands::settings::save_settings,
            commands::settings::reset_settings,
            commands::pomodoro::log_pomodoro_session,
            commands::pomodoro::get_today_pomodoro_count,
            commands::pomodoro::get_pomodoro_dates_in_month,
            commands::system::get_system_metrics,
            commands::weather::get_weather_summary,
            commands::shortcuts::launch_shortcut,
            commands::shortcuts::pick_shortcut_target,
            commands::wallpaper::pick_and_save_wallpaper,
            commands::wallpaper::sync_os_wallpaper,
            commands::wallpaper::resolve_wallpaper_path,
            commands::wallpaper::clear_wallpaper_files,
            commands::autostart::get_autostart_enabled,
            commands::autostart::set_autostart_enabled,
            commands::media::get_media_state,
            commands::media::media_control,
            commands::media::fetch_synced_lyrics,
            commands::cloud::get_cloud_status,
            commands::cloud::connect_cloud_provider,
            commands::cloud::sync_cloud_provider,
            commands::cloud::disconnect_cloud_provider,
            commands::cloud::get_mail_cache,
            commands::runtime::get_wallpaper_hook_status,
            commands::runtime::set_wallpaper_hook_enabled,
            commands::runtime::get_auto_pause_state,
            commands::runtime::check_for_updates,
            commands::runtime::install_available_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Wallpaper Dashboard");
}
