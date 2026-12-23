use crate::runtime_guard::{AutoPauseState, AutoPauseStore};
use crate::wallpaper::{self, WallpaperHookState, WallpaperHookStatus};
use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_updater::UpdaterExt;

const UNCONFIGURED_UPDATER_NOTE: &str =
    "Auto-updater activates automatically on signed GitHub Releases.";

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub configured: bool,
    pub update_available: bool,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub notes: Option<String>,
}

fn unconfigured_update_result() -> UpdateCheckResult {
    UpdateCheckResult {
        configured: false,
        update_available: false,
        current_version: env!("CARGO_PKG_VERSION").to_string(),
        latest_version: None,
        notes: Some(UNCONFIGURED_UPDATER_NOTE.to_string()),
    }
}

#[tauri::command]
pub fn get_wallpaper_hook_status(
    state: State<'_, WallpaperHookState>,
) -> Result<WallpaperHookStatus, String> {
    Ok(wallpaper::get_status(&state))
}

#[tauri::command]
pub fn set_wallpaper_hook_enabled(
    app: AppHandle,
    state: State<'_, WallpaperHookState>,
    enabled: bool,
) -> Result<WallpaperHookStatus, String> {
    wallpaper::set_enabled(&app, &state, enabled)
}

#[tauri::command]
pub fn get_auto_pause_state(state: State<'_, AutoPauseStore>) -> Result<AutoPauseState, String> {
    state.get_state()
}

#[tauri::command]
pub async fn check_for_updates(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(_) => return Ok(unconfigured_update_result()),
    };

    let current_version = env!("CARGO_PKG_VERSION").to_string();
    match updater.check().await {
        Ok(Some(update)) => Ok(UpdateCheckResult {
            configured: true,
            update_available: true,
            current_version,
            latest_version: Some(update.version),
            notes: update.body,
        }),
        Ok(None) => Ok(UpdateCheckResult {
            configured: true,
            update_available: false,
            current_version,
            latest_version: None,
            notes: Some("You are running the latest version.".to_string()),
        }),
        Err(tauri_plugin_updater::Error::EmptyEndpoints) => Ok(unconfigured_update_result()),
        Err(err) => Err(format!("Failed to check for updates: {err}")),
    }
}

#[tauri::command]
pub async fn install_available_update(app: AppHandle) -> Result<String, String> {
    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(_) => return Ok(UNCONFIGURED_UPDATER_NOTE.to_string()),
    };

    let maybe_update = match updater.check().await {
        Ok(update) => update,
        Err(tauri_plugin_updater::Error::EmptyEndpoints) => {
            return Ok(UNCONFIGURED_UPDATER_NOTE.to_string());
        }
        Err(err) => return Err(format!("Failed to check for updates: {err}")),
    };

    if let Some(update) = maybe_update {
        update
            .download_and_install(|_, _| {}, || {})
            .await
            .map_err(|err| format!("Failed to install update: {err}"))?;
        app.restart();
    }

    Ok("You are already running the latest version.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unconfigured_updater_result_has_safe_defaults() {
        let result = unconfigured_update_result();
        assert!(!result.configured);
        assert!(!result.update_available);
        assert_eq!(result.current_version, env!("CARGO_PKG_VERSION"));
        assert!(result.latest_version.is_none());
        assert_eq!(result.notes.as_deref(), Some(UNCONFIGURED_UPDATER_NOTE));
        assert!(!UNCONFIGURED_UPDATER_NOTE.contains('\u{2014}'));
    }
}
