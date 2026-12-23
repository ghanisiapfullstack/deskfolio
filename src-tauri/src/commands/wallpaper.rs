use serde::Serialize;
use std::ffi::OsStr;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

const ALLOWED_EXTENSIONS: [&str; 6] = ["png", "jpg", "jpeg", "webp", "bmp", "avif"];
const WALLPAPERS_DIR_NAME: &str = "wallpapers";
const MAX_WALLPAPER_BYTES: u64 = 25 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperAssetResult {
    pub filename: String,
    pub path: String,
}

fn validate_wallpaper_filename(filename: &str) -> Result<&str, String> {
    if filename.is_empty() || filename.trim() != filename {
        return Err("Wallpaper filename cannot be empty or padded with whitespace.".to_string());
    }

    if filename.contains('/')
        || filename.contains('\\')
        || filename.contains("..")
        || filename.contains('\0')
        || filename.contains(':')
    {
        return Err("Wallpaper filename contains invalid path characters.".to_string());
    }

    let path = Path::new(filename);
    if path.file_name() != Some(OsStr::new(filename)) {
        return Err("Wallpaper filename must be a plain file name.".to_string());
    }

    Ok(filename)
}

fn validate_image_extension(path: &Path) -> Result<String, String> {
    let ext = path
        .extension()
        .and_then(OsStr::to_str)
        .map(str::to_ascii_lowercase)
        .ok_or_else(|| "Wallpaper image must have a supported image extension.".to_string())?;

    if !ALLOWED_EXTENSIONS.contains(&ext.as_str()) {
        return Err(format!("Unsupported wallpaper image format '.{ext}'."));
    }

    Ok(ext)
}

fn detect_extension_from_header(path: &Path) -> Option<&'static str> {
    let mut file = fs::File::open(path).ok()?;
    let mut buf = [0_u8; 12];
    let read_len = file.read(&mut buf).ok()?;
    if read_len >= 8 && buf[..8] == [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A] {
        return Some("png");
    }
    if read_len >= 3 && buf[..3] == [0xFF, 0xD8, 0xFF] {
        return Some("jpg");
    }
    if read_len >= 12 && &buf[..4] == b"RIFF" && &buf[8..12] == b"WEBP" {
        return Some("webp");
    }
    if read_len >= 2 && &buf[..2] == b"BM" {
        return Some("bmp");
    }
    if read_len >= 12 && &buf[4..8] == b"ftyp" && &buf[8..12] == b"avif" {
        return Some("avif");
    }
    None
}

fn resolve_wallpapers_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(data_dir.join(WALLPAPERS_DIR_NAME))
}

fn copy_into_wallpapers_dir(
    app: &AppHandle,
    source: &Path,
    prefix: &str,
    allow_header_fallback: bool,
) -> Result<WallpaperAssetResult, String> {
    let meta = fs::symlink_metadata(source).map_err(|_| {
        format!(
            "Wallpaper source file does not exist: '{}'",
            source.display()
        )
    })?;
    if meta.file_type().is_symlink() {
        return Err("Symbolic links are not allowed as wallpaper sources.".to_string());
    }
    if !meta.is_file() {
        return Err(format!(
            "Wallpaper source is not a regular file: '{}'",
            source.display()
        ));
    }
    if meta.len() == 0 || meta.len() > MAX_WALLPAPER_BYTES {
        return Err("Wallpaper file size must be between 1 byte and 25 MB.".to_string());
    }

    let detected_ext = detect_extension_from_header(source).ok_or_else(|| {
        "Wallpaper file is not a valid PNG, JPEG, WebP, BMP, or AVIF image.".to_string()
    })?;

    let ext = match validate_image_extension(source) {
        Ok(valid) => valid,
        Err(_) if allow_header_fallback && source.extension().is_none() => detected_ext.to_string(),
        Err(err) => return Err(err),
    };

    let wallpapers_dir = resolve_wallpapers_dir(app)?;
    fs::create_dir_all(&wallpapers_dir)
        .map_err(|e| format!("Failed to create wallpapers directory: {e}"))?;

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let filename = format!("{prefix}-{timestamp}.{ext}");
    let destination = wallpapers_dir.join(&filename);

    fs::copy(source, &destination)
        .map_err(|e| format!("Failed to copy wallpaper into app storage: {e}"))?;

    if let Ok(entries) = fs::read_dir(&wallpapers_dir) {
        for entry in entries.flatten() {
            let entry_path = entry.path();
            if !entry_path.is_file() {
                continue;
            }
            if let Some(name) = entry_path.file_name().and_then(OsStr::to_str) {
                let is_generated =
                    name.starts_with("wallpaper-") || name.starts_with("os-wallpaper-");
                if is_generated && name != filename {
                    let _ = fs::remove_file(&entry_path);
                }
            }
        }
    }

    Ok(WallpaperAssetResult {
        filename,
        path: destination.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub async fn pick_and_save_wallpaper(
    app: AppHandle,
) -> Result<Option<WallpaperAssetResult>, String> {
    let app_handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let selected = app_handle
            .dialog()
            .file()
            .add_filter("Images", &ALLOWED_EXTENSIONS)
            .blocking_pick_file();

        let Some(file_path) = selected else {
            return Ok(None);
        };

        let source = file_path
            .into_path()
            .map_err(|e| format!("Failed to resolve selected wallpaper path: {e}"))?;

        copy_into_wallpapers_dir(&app_handle, &source, "wallpaper", false).map(Some)
    })
    .await
    .map_err(|e| format!("Wallpaper picker task failed: {e}"))?
}

#[tauri::command]
pub fn sync_os_wallpaper(app: AppHandle) -> Result<WallpaperAssetResult, String> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let desktop_key = hkcu
            .open_subkey("Control Panel\\Desktop")
            .map_err(|e| format!("Failed to inspect Windows desktop wallpaper settings: {e}"))?;

        let raw_path: String = desktop_key
            .get_value("WallPaper")
            .map_err(|e| format!("Failed to read active Windows wallpaper path: {e}"))?;
        let trimmed = raw_path.trim();
        if trimmed.is_empty() {
            return Err(
                "No active Windows desktop wallpaper was found. Use Upload Wallpaper to select an image."
                    .to_string(),
            );
        }

        let source = PathBuf::from(trimmed);
        if !source.is_file() {
            return Err(format!(
                "Active Windows wallpaper file is no longer available at '{}'. Use Upload Wallpaper instead.",
                source.display()
            ));
        }

        copy_into_wallpapers_dir(&app, &source, "os-wallpaper", true)
    }

    #[cfg(not(windows))]
    {
        let _ = app;
        Err(
            "OS wallpaper sync is currently supported on Windows; use Upload Wallpaper to select your image."
                .to_string(),
        )
    }
}

#[tauri::command]
pub fn resolve_wallpaper_path(app: AppHandle, filename: String) -> Result<Option<String>, String> {
    let safe_name = validate_wallpaper_filename(&filename)?;
    let wallpapers_dir = resolve_wallpapers_dir(&app)?;
    let full_path = wallpapers_dir.join(safe_name);
    let Ok(meta) = fs::symlink_metadata(&full_path) else {
        return Ok(None);
    };
    if meta.file_type().is_symlink() || !meta.is_file() {
        return Ok(None);
    }

    let canonical_dir = fs::canonicalize(&wallpapers_dir)
        .map_err(|e| format!("Failed to verify wallpapers directory: {e}"))?;
    let canonical_file = fs::canonicalize(&full_path)
        .map_err(|e| format!("Failed to verify wallpaper file path: {e}"))?;
    if !canonical_file.starts_with(&canonical_dir) {
        return Err("Wallpaper path escaped app storage directory.".to_string());
    }

    Ok(Some(canonical_file.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn clear_wallpaper_files(app: AppHandle) -> Result<bool, String> {
    let wallpapers_dir = resolve_wallpapers_dir(&app)?;
    if !wallpapers_dir.exists() {
        return Ok(false);
    }

    let entries = fs::read_dir(&wallpapers_dir)
        .map_err(|e| format!("Failed to read wallpapers directory: {e}"))?;

    let mut removed_any = false;
    for entry in entries {
        let entry = entry.map_err(|e| format!("Failed to inspect wallpaper entry: {e}"))?;
        let path = entry.path();
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink() || !meta.is_file() {
            continue;
        }
        fs::remove_file(&path)
            .map_err(|e| format!("Failed to delete wallpaper '{}': {e}", path.display()))?;
        removed_any = true;
    }

    Ok(removed_any)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_path_traversal_and_invalid_filenames() {
        assert!(validate_wallpaper_filename("").is_err());
        assert!(validate_wallpaper_filename("   ").is_err());
        assert!(validate_wallpaper_filename(" wallpaper.png ").is_err());
        assert!(validate_wallpaper_filename("../secret.png").is_err());
        assert!(validate_wallpaper_filename("..\\secret.png").is_err());
        assert!(validate_wallpaper_filename("a/b.png").is_err());
        assert!(validate_wallpaper_filename("a\\b.png").is_err());
        assert!(validate_wallpaper_filename("..").is_err());
        assert!(validate_wallpaper_filename(".").is_err());
        assert!(validate_wallpaper_filename("C:test.png").is_err());
        assert!(validate_wallpaper_filename("bad\0name.png").is_err());
    }

    #[test]
    fn accepts_plain_filenames_and_validates_image_extensions() {
        assert_eq!(
            validate_wallpaper_filename("wallpaper-1734752823000.png"),
            Ok("wallpaper-1734752823000.png")
        );
        assert_eq!(
            validate_wallpaper_filename("os-wallpaper-99.webp"),
            Ok("os-wallpaper-99.webp")
        );

        assert_eq!(
            validate_image_extension(Path::new("photo.JPG")),
            Ok("jpg".to_string())
        );
        assert_eq!(
            validate_image_extension(Path::new("cover.avif")),
            Ok("avif".to_string())
        );
        assert!(validate_image_extension(Path::new("script.sh")).is_err());
        assert!(validate_image_extension(Path::new("vector.svg")).is_err());
        assert!(validate_image_extension(Path::new("no_extension")).is_err());
    }
}
