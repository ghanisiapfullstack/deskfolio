use crate::media::{publish_state, MediaControlAction, MediaStateDto};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use tauri::AppHandle;

pub(super) fn start_platform_listener(
    app: AppHandle,
    state: Arc<Mutex<MediaStateDto>>,
    control_rx: mpsc::Receiver<MediaControlAction>,
) {
    let _ = thread::Builder::new()
        .name("media-session-macos".to_string())
        .spawn(move || {
            publish_state(&app, &state, MediaStateDto::idle());
            while control_rx.recv().is_ok() {}
        });
}
