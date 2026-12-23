pub mod lyrics;

#[cfg(all(unix, not(target_os = "macos")))]
mod linux;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(windows)]
mod windows;

use serde::Serialize;
use std::ffi::OsStr;
use std::fs;
use std::path::Path;
use std::sync::{mpsc, Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const MAX_ARTWORK_BYTES: usize = 5 * 1024 * 1024;
const ARTWORK_PREFIX: &str = "artwork-";
const POSITION_DRIFT_THRESHOLD_SEC: f64 = 1.5;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MediaStateDto {
    pub is_playing: bool,
    pub has_active_session: bool,
    pub title: String,
    pub artist: String,
    pub source_app: String,
    pub artwork_path: Option<String>,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub updated_at_ms: i64,
}

impl MediaStateDto {
    pub fn idle() -> Self {
        Self {
            is_playing: false,
            has_active_session: false,
            title: String::new(),
            artist: String::new(),
            source_app: String::new(),
            artwork_path: None,
            position_sec: 0.0,
            duration_sec: 0.0,
            updated_at_ms: current_timestamp_ms(),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum MediaControlAction {
    PlayPause,
    Next,
    Prev,
    Seek(f64),
}

pub struct MediaStateStore {
    state: Arc<Mutex<MediaStateDto>>,
    control_tx: Mutex<mpsc::Sender<MediaControlAction>>,
}

impl MediaStateStore {
    pub fn get_state(&self) -> Result<MediaStateDto, String> {
        let guard = self
            .state
            .lock()
            .map_err(|_| "Media session state lock is unavailable.".to_string())?;
        Ok(guard.clone())
    }

    pub fn send_control(&self, action: MediaControlAction) -> Result<(), String> {
        let sender = self
            .control_tx
            .lock()
            .map_err(|_| "Media control channel lock is unavailable.".to_string())?;
        sender
            .send(action)
            .map_err(|_| "OS media session controller is not currently running.".to_string())
    }
}

pub fn current_timestamp_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| i64::try_from(duration.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

pub fn has_meaningful_change(prev: &MediaStateDto, next: &MediaStateDto) -> bool {
    if prev.is_playing != next.is_playing
        || prev.has_active_session != next.has_active_session
        || prev.title != next.title
        || prev.artist != next.artist
        || prev.source_app != next.source_app
        || prev.artwork_path != next.artwork_path
        || (prev.duration_sec - next.duration_sec).abs() > 0.5
    {
        return true;
    }

    if prev.is_playing && next.is_playing {
        let elapsed_sec = (next.updated_at_ms - prev.updated_at_ms).max(0) as f64 / 1000.0;
        let expected_pos = prev.position_sec + elapsed_sec;
        (next.position_sec - expected_pos).abs() > POSITION_DRIFT_THRESHOLD_SEC
    } else {
        (next.position_sec - prev.position_sec).abs() > POSITION_DRIFT_THRESHOLD_SEC
    }
}

pub(crate) fn publish_state(
    app: &AppHandle,
    shared: &Arc<Mutex<MediaStateDto>>,
    next_state: MediaStateDto,
) {
    let should_emit = match shared.lock() {
        Ok(mut guard) => {
            if has_meaningful_change(&guard, &next_state) {
                *guard = next_state.clone();
                true
            } else {
                false
            }
        }
        Err(_) => false,
    };

    if should_emit {
        let _ = app.emit("media:state", &next_state);
    }
}

pub fn detect_artwork_extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 8 && bytes[..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        return Some("png");
    }
    if bytes.len() >= 3 && bytes[..3] == [0xFF, 0xD8, 0xFF] {
        return Some("jpg");
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    if bytes.len() >= 2 && &bytes[..2] == b"BM" {
        return Some("bmp");
    }
    None
}

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for &byte in bytes {
        hash ^= u64::from(byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

fn save_temp_artwork_in_dir(artwork_dir: &Path, bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() > MAX_ARTWORK_BYTES {
        return None;
    }

    let ext = detect_artwork_extension(bytes)?;
    fs::create_dir_all(artwork_dir).ok()?;

    let hash = fnv1a_64(bytes);
    let filename = format!("{ARTWORK_PREFIX}{hash:016x}.{ext}");
    let destination = artwork_dir.join(&filename);

    let already_exists = fs::symlink_metadata(&destination)
        .map(|meta| !meta.file_type().is_symlink() && meta.is_file())
        .unwrap_or(false);

    if !already_exists {
        fs::write(&destination, bytes).ok()?;

        if let Ok(entries) = fs::read_dir(artwork_dir) {
            for entry in entries.flatten() {
                let entry_path = entry.path();
                let Ok(meta) = fs::symlink_metadata(&entry_path) else {
                    continue;
                };
                if meta.file_type().is_symlink() || !meta.is_file() {
                    continue;
                }
                if let Some(name) = entry_path.file_name().and_then(OsStr::to_str) {
                    if name.starts_with(ARTWORK_PREFIX) && name != filename {
                        let _ = fs::remove_file(&entry_path);
                    }
                }
            }
        }
    }

    Some(destination.to_string_lossy().to_string())
}

pub fn save_temp_artwork(app: &AppHandle, bytes: &[u8]) -> Option<String> {
    let data_dir = app.path().app_data_dir().ok()?;
    let artwork_dir = data_dir.join("cache").join("artwork");
    save_temp_artwork_in_dir(&artwork_dir, bytes)
}

pub fn normalize_source_app(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "Media".to_string();
    }

    let lower = trimmed.to_ascii_lowercase();

    if lower.contains("spotify") {
        return "Spotify".to_string();
    }
    if lower.contains("applemusic")
        || lower.contains("apple.music")
        || lower.contains("apple_music")
        || lower.contains("itunes")
    {
        return "Apple Music".to_string();
    }
    if lower.contains("youtubemusic")
        || lower.contains("youtube-music")
        || lower.contains("youtube_music")
        || lower.contains("ytmusic")
    {
        return "YouTube Music".to_string();
    }
    if lower.contains("msedge") || lower.contains("microsoftedge") || lower == "edge" {
        return "Edge".to_string();
    }
    if lower.contains("brave") {
        return "Brave".to_string();
    }
    if lower.contains("chrome") || lower.contains("chromium") {
        return "Chrome".to_string();
    }
    if lower.contains("firefox") || lower.contains("mozilla") {
        return "Firefox".to_string();
    }
    if lower.contains("vivaldi") {
        return "Vivaldi".to_string();
    }
    if lower.contains("opera") {
        return "Opera".to_string();
    }
    if lower.contains("vlc") {
        return "VLC".to_string();
    }
    if lower.contains("tidal") {
        return "Tidal".to_string();
    }
    if lower.contains("deezer") {
        return "Deezer".to_string();
    }
    if lower.contains("soundcloud") {
        return "SoundCloud".to_string();
    }
    if lower.contains("foobar2000") {
        return "foobar2000".to_string();
    }
    if lower.contains("musicbee") {
        return "MusicBee".to_string();
    }
    if lower.contains("zunemusic")
        || lower.contains("windowsmediaplayer")
        || lower.contains("wmplayer")
        || lower.contains("microsoft.media")
    {
        return "Media Player".to_string();
    }

    let without_mpris = trimmed
        .strip_prefix("org.mpris.MediaPlayer2.")
        .unwrap_or(trimmed);
    let without_mpris_instance = without_mpris
        .split(".instance")
        .next()
        .unwrap_or(without_mpris);

    let base_segment = without_mpris_instance
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(without_mpris_instance);
    let before_bang = base_segment.split('!').next().unwrap_or(base_segment);
    let before_pkg_hash = before_bang.split('_').next().unwrap_or(before_bang);
    let without_ext = before_pkg_hash
        .strip_suffix(".exe")
        .or_else(|| before_pkg_hash.strip_suffix(".EXE"))
        .unwrap_or(before_pkg_hash);
    let final_token = without_ext.rsplit('.').next().unwrap_or(without_ext).trim();

    if final_token.is_empty() {
        return "Media".to_string();
    }

    let mut chars = final_token.chars();
    match chars.next() {
        Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
        None => "Media".to_string(),
    }
}

pub fn start_media_listener(app: AppHandle) -> MediaStateStore {
    let state = Arc::new(Mutex::new(MediaStateDto::idle()));
    let (control_tx, control_rx) = mpsc::channel();

    #[cfg(windows)]
    windows::start_platform_listener(app, Arc::clone(&state), control_rx);

    #[cfg(all(unix, not(target_os = "macos")))]
    linux::start_platform_listener(app, Arc::clone(&state), control_rx);

    #[cfg(target_os = "macos")]
    macos::start_platform_listener(app, Arc::clone(&state), control_rx);

    MediaStateStore {
        state,
        control_tx: Mutex::new(control_tx),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn normalizes_windows_aumids_and_mpris_names() {
        assert_eq!(
            normalize_source_app("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"),
            "Spotify"
        );
        assert_eq!(
            normalize_source_app("org.mpris.MediaPlayer2.spotify"),
            "Spotify"
        );
        assert_eq!(
            normalize_source_app("AppleInc.AppleMusicWin_nzyj5cx40ttqa!App"),
            "Apple Music"
        );
        assert_eq!(normalize_source_app("msedge.exe"), "Edge");
        assert_eq!(
            normalize_source_app("org.mpris.MediaPlayer2.chromium.instance1234"),
            "Chrome"
        );
        assert_eq!(normalize_source_app("brave.exe"), "Brave");
        assert_eq!(
            normalize_source_app("org.mpris.MediaPlayer2.firefox.instance_1_2"),
            "Firefox"
        );
        assert_eq!(normalize_source_app("vlc.exe"), "VLC");
        assert_eq!(
            normalize_source_app("com.github.th-ch.youtube-music"),
            "YouTube Music"
        );
        assert_eq!(normalize_source_app("   "), "Media");
        assert_eq!(
            normalize_source_app("C:\\Program Files\\CustomPlayer\\aurora.exe"),
            "Aurora"
        );
    }

    #[test]
    fn validates_artwork_magic_bytes_cap_and_cleanup() {
        let unique = format!("media-artwork-test-{}", uuid::Uuid::new_v4());
        let dir: PathBuf = std::env::temp_dir().join(unique);

        let png_bytes = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3, 4];
        let jpg_bytes = vec![0xFF, 0xD8, 0xFF, 0xE0, 5, 6, 7];

        assert!(save_temp_artwork_in_dir(&dir, &[]).is_none());
        assert!(save_temp_artwork_in_dir(&dir, b"not an image").is_none());

        let oversized = vec![0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]
            .into_iter()
            .chain(std::iter::repeat_n(0_u8, MAX_ARTWORK_BYTES))
            .collect::<Vec<_>>();
        assert!(save_temp_artwork_in_dir(&dir, &oversized).is_none());

        let first = save_temp_artwork_in_dir(&dir, &png_bytes);
        assert!(first.as_deref().is_some_and(|p| p.ends_with(".png")));
        let first_again = save_temp_artwork_in_dir(&dir, &png_bytes);
        assert_eq!(first, first_again);

        let second = save_temp_artwork_in_dir(&dir, &jpg_bytes);
        assert!(second.as_deref().is_some_and(|p| p.ends_with(".jpg")));
        assert_ne!(first, second);

        if let Some(first_path) = first {
            assert!(!Path::new(&first_path).exists());
        }
        if let Some(second_path) = second {
            assert!(Path::new(&second_path).exists());
        }

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn detects_meaningful_state_changes_and_position_drift() {
        let base = MediaStateDto {
            is_playing: true,
            has_active_session: true,
            title: "Midnight City".to_string(),
            artist: "M83".to_string(),
            source_app: "Spotify".to_string(),
            artwork_path: None,
            position_sec: 10.0,
            duration_sec: 243.0,
            updated_at_ms: 1_000_000,
        };

        let steady_tick = MediaStateDto {
            position_sec: 15.2,
            updated_at_ms: 1_005_000,
            ..base.clone()
        };
        assert!(!has_meaningful_change(&base, &steady_tick));

        let seek_jump = MediaStateDto {
            position_sec: 45.0,
            updated_at_ms: 1_005_000,
            ..base.clone()
        };
        assert!(has_meaningful_change(&base, &seek_jump));

        let paused = MediaStateDto {
            is_playing: false,
            ..base.clone()
        };
        assert!(has_meaningful_change(&base, &paused));
    }
}
