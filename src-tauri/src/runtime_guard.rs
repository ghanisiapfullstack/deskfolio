use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const AUTO_PAUSE_POLL_INTERVAL: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Serialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutoPauseState {
    pub paused: bool,
    pub reason: Option<String>,
}

pub struct AutoPauseStore {
    state: Arc<Mutex<AutoPauseState>>,
}

impl AutoPauseStore {
    pub fn get_state(&self) -> Result<AutoPauseState, String> {
        let guard = self
            .state
            .lock()
            .map_err(|_| "Auto-pause state lock is unavailable.".to_string())?;
        Ok(guard.clone())
    }
}

pub fn evaluate_power_auto_pause(
    ac_online: bool,
    battery_saver: bool,
    battery_percent: u8,
) -> Option<&'static str> {
    if battery_saver {
        return Some("Battery Saver active");
    }
    if !ac_online && battery_percent <= 20 {
        return Some("Low battery mode");
    }
    None
}

#[cfg(windows)]
fn probe_auto_pause_state() -> AutoPauseState {
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };

    // SAFETY: SHQueryUserNotificationState is a read-only Shell query with no pointer arguments.
    if let Ok(notification_state) = unsafe { SHQueryUserNotificationState() } {
        if matches!(
            notification_state,
            QUNS_BUSY | QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE
        ) {
            return AutoPauseState {
                paused: true,
                reason: Some("Fullscreen app active".to_string()),
            };
        }
    }

    let mut power_status = SYSTEM_POWER_STATUS::default();
    // SAFETY: Passing a valid mutable pointer to a zero-initialized SYSTEM_POWER_STATUS struct.
    if unsafe { GetSystemPowerStatus(&mut power_status) }.is_ok() {
        let ac_online = power_status.ACLineStatus != 0;
        let battery_saver = power_status.SystemStatusFlag != 0;
        let has_no_battery = power_status.BatteryFlag == 128;
        let battery_percent = if has_no_battery {
            255
        } else {
            power_status.BatteryLifePercent
        };

        if let Some(reason) = evaluate_power_auto_pause(ac_online, battery_saver, battery_percent) {
            return AutoPauseState {
                paused: true,
                reason: Some(reason.to_string()),
            };
        }
    }

    AutoPauseState::default()
}

#[cfg(not(windows))]
fn probe_auto_pause_state() -> AutoPauseState {
    AutoPauseState::default()
}

pub fn start_auto_pause_watcher(app: AppHandle) -> AutoPauseStore {
    let initial = probe_auto_pause_state();
    let state = Arc::new(Mutex::new(initial));
    let shared = Arc::clone(&state);

    let _ = thread::Builder::new()
        .name("runtime-auto-pause".to_string())
        .spawn(move || loop {
            thread::sleep(AUTO_PAUSE_POLL_INTERVAL);
            let next = probe_auto_pause_state();

            let changed = match shared.lock() {
                Ok(mut guard) => {
                    if *guard != next {
                        *guard = next.clone();
                        true
                    } else {
                        false
                    }
                }
                Err(_) => false,
            };

            if changed {
                let _ = app.emit("runtime:auto-pause", &next);
            }
        });

    AutoPauseStore { state }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evaluates_battery_saver_and_low_battery_thresholds() {
        assert_eq!(
            evaluate_power_auto_pause(true, true, 100),
            Some("Battery Saver active")
        );
        assert_eq!(
            evaluate_power_auto_pause(false, true, 10),
            Some("Battery Saver active")
        );
        assert_eq!(
            evaluate_power_auto_pause(false, false, 20),
            Some("Low battery mode")
        );
        assert_eq!(
            evaluate_power_auto_pause(false, false, 5),
            Some("Low battery mode")
        );
        assert_eq!(evaluate_power_auto_pause(false, false, 21), None);
        assert_eq!(evaluate_power_auto_pause(true, false, 10), None);
        assert_eq!(evaluate_power_auto_pause(false, false, 255), None);
    }
}
