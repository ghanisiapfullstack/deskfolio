use crate::media::lyrics::{self, SyncedLyricLine};
use crate::media::{MediaControlAction, MediaStateDto, MediaStateStore};
use tauri::State;

#[tauri::command]
pub fn get_media_state(state: State<'_, MediaStateStore>) -> Result<MediaStateDto, String> {
    state.get_state()
}

#[tauri::command]
pub fn media_control(
    state: State<'_, MediaStateStore>,
    action: String,
    seek_sec: Option<f64>,
) -> Result<(), String> {
    let parsed = match action.trim().to_ascii_lowercase().as_str() {
        "playpause" | "play_pause" | "toggle" => MediaControlAction::PlayPause,
        "next" => MediaControlAction::Next,
        "prev" | "previous" => MediaControlAction::Prev,
        "seek" => {
            let target = seek_sec
                .ok_or_else(|| "Seek action requires a numeric seekSec value.".to_string())?;
            if !target.is_finite() || target < 0.0 {
                return Err("Seek position must be a non-negative finite number.".to_string());
            }
            MediaControlAction::Seek(target)
        }
        _ => {
            return Err(format!("Unsupported media control action '{action}'."));
        }
    };

    state.send_control(parsed)
}

#[tauri::command]
pub async fn fetch_synced_lyrics(
    title: String,
    artist: String,
    duration_sec: f64,
) -> Result<Vec<SyncedLyricLine>, String> {
    lyrics::fetch_synced_lyrics(&title, &artist, duration_sec).await
}
