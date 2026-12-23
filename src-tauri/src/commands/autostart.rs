use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;

#[tauri::command]
pub fn get_autostart_enabled(app: AppHandle) -> Result<bool, String> {
    app.autolaunch()
        .is_enabled()
        .map_err(|e| format!("Failed to read autostart status: {e}"))
}

#[tauri::command]
pub fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let manager = app.autolaunch();
    if enabled {
        manager
            .enable()
            .map_err(|e| format!("Failed to enable launch at startup: {e}"))?;
    } else {
        manager
            .disable()
            .map_err(|e| format!("Failed to disable launch at startup: {e}"))?;
    }

    manager
        .is_enabled()
        .map_err(|e| format!("Failed to verify autostart status: {e}"))
}
