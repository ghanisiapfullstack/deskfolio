use crate::wallpaper::WallpaperHookStatus;

pub fn status(_active: bool) -> WallpaperHookStatus {
    WallpaperHookStatus {
        supported: false,
        active: false,
        platform: std::env::consts::OS.to_string(),
        note: "Running in frameless fullscreen mode. Native macOS NSWindow desktop-level attachment is planned for a future release."
            .to_string(),
    }
}
