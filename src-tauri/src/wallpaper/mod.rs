#[cfg(all(unix, not(target_os = "macos")))]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperHookStatus {
    pub supported: bool,
    pub active: bool,
    pub platform: String,
    pub note: String,
}

#[derive(Default)]
pub struct WallpaperHookState(Mutex<bool>);

impl WallpaperHookState {
    pub fn is_active(&self) -> bool {
        self.0.lock().map(|guard| *guard).unwrap_or(false)
    }

    pub fn set_active(&self, active: bool) -> Result<(), String> {
        let mut guard = self
            .0
            .lock()
            .map_err(|_| "Wallpaper hook state lock is unavailable.".to_string())?;
        *guard = active;
        Ok(())
    }
}

pub fn get_status(state: &WallpaperHookState) -> WallpaperHookStatus {
    let active = state.is_active();

    #[cfg(windows)]
    {
        windows::status(active)
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        linux::status(active)
    }

    #[cfg(target_os = "macos")]
    {
        macos::status(active)
    }
}

pub fn set_enabled(
    app: &AppHandle,
    state: &WallpaperHookState,
    enabled: bool,
) -> Result<WallpaperHookStatus, String> {
    #[cfg(windows)]
    {
        let window = app
            .get_webview_window("main")
            .ok_or_else(|| "Main dashboard window is unavailable.".to_string())?;

        if enabled {
            let note = windows::attach_to_workerw(&window)?;
            state.set_active(true)?;
            Ok(WallpaperHookStatus {
                supported: true,
                active: true,
                platform: std::env::consts::OS.to_string(),
                note,
            })
        } else {
            windows::detach_from_workerw(&window)?;
            state.set_active(false)?;
            Ok(windows::status(false))
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = app;
        let _ = enabled;
        state.set_active(false)?;
        Ok(linux::status(false))
    }

    #[cfg(target_os = "macos")]
    {
        let _ = app;
        let _ = enabled;
        state.set_active(false)?;
        Ok(macos::status(false))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_defaults_inactive_and_toggles_cleanly() {
        let state = WallpaperHookState::default();
        assert!(!state.is_active());

        let set_on = state.set_active(true);
        assert!(set_on.is_ok());
        assert!(state.is_active());

        let set_off = state.set_active(false);
        assert!(set_off.is_ok());
        assert!(!state.is_active());
    }

    #[test]
    fn status_reflects_platform_and_active_flag() {
        let state = WallpaperHookState::default();
        let initial = get_status(&state);
        assert!(!initial.active);
        assert_eq!(initial.platform, std::env::consts::OS);
        assert!(!initial.note.is_empty());
        assert!(!initial.note.contains('\u{2014}'));
    }
}
