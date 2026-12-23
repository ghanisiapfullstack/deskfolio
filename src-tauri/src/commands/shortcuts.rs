use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const MAX_SHORTCUT_LABEL_CHARS: usize = 40;
const DISALLOWED_SHELL_CHARS: [char; 10] = [';', '&', '|', '`', '$', '<', '>', '\n', '\r', '\0'];
const DISALLOWED_LOCAL_EXTENSIONS: [&str; 20] = [
    "bat", "cmd", "ps1", "psm1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta", "msi", "msp",
    "scr", "pif", "reg", "com", "sh", "bash", "zsh",
];

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PickedShortcutTarget {
    pub label: String,
    pub target: String,
    pub icon: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum KnownDir {
    Home,
    Documents,
    Downloads,
    Desktop,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum KnownApp {
    Terminal,
    VsCode,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum ShortcutAction {
    Url(String),
    KnownDir(KnownDir),
    KnownApp(KnownApp),
    LocalPath(String),
}

fn contains_shell_metacharacters(input: &str) -> bool {
    input.chars().any(|c| DISALLOWED_SHELL_CHARS.contains(&c))
}

fn parse_shortcut_target(raw: &str) -> Result<ShortcutAction, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Shortcut target cannot be empty.".to_string());
    }

    let lower = trimmed.to_ascii_lowercase();

    if lower.starts_with("https://") || lower.starts_with("http://") {
        if trimmed
            .chars()
            .any(|c| c.is_whitespace() || c.is_control() || c == '\0')
        {
            return Err(
                "Shortcut URL cannot contain whitespace or control characters.".to_string(),
            );
        }
        let parsed =
            Url::parse(trimmed).map_err(|_| "Shortcut URL must be a valid URL.".to_string())?;
        let Some(host) = parsed.host_str() else {
            return Err("Shortcut URL must include a valid host.".to_string());
        };
        if host.is_empty() || host.starts_with('.') {
            return Err("Shortcut URL must include a valid host.".to_string());
        }
        return Ok(ShortcutAction::Url(trimmed.to_string()));
    }

    if contains_shell_metacharacters(trimmed) {
        return Err("Shortcut target contains disallowed shell characters.".to_string());
    }

    if trimmed.contains("://")
        || lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("file:")
    {
        return Err(format!(
            "Unsupported or unsafe URI scheme in shortcut target: {trimmed}"
        ));
    }

    match lower.as_str() {
        "home" => return Ok(ShortcutAction::KnownDir(KnownDir::Home)),
        "documents" => return Ok(ShortcutAction::KnownDir(KnownDir::Documents)),
        "downloads" => return Ok(ShortcutAction::KnownDir(KnownDir::Downloads)),
        "desktop" => return Ok(ShortcutAction::KnownDir(KnownDir::Desktop)),
        "terminal" => return Ok(ShortcutAction::KnownApp(KnownApp::Terminal)),
        "code" => return Ok(ShortcutAction::KnownApp(KnownApp::VsCode)),
        _ => {}
    }

    if trimmed.starts_with("\\\\") || trimmed.starts_with("//") {
        return Err("Network or UNC paths are not allowed in shortcuts.".to_string());
    }

    let local_path = Path::new(trimmed);
    if !local_path.is_absolute() {
        return Err(format!(
            "Shortcut target not found or unsupported: {trimmed}"
        ));
    }

    if let Some(ext) = local_path
        .extension()
        .and_then(|e| e.to_str())
        .map(str::to_ascii_lowercase)
    {
        if DISALLOWED_LOCAL_EXTENSIONS.contains(&ext.as_str()) {
            return Err(format!(
                "Launching script or installer file '.{ext}' is blocked for security."
            ));
        }
    }

    if local_path.exists() {
        return Ok(ShortcutAction::LocalPath(trimmed.to_string()));
    }

    Err(format!(
        "Shortcut target not found or unsupported: {trimmed}"
    ))
}

fn resolve_known_app_path(app_kind: KnownApp) -> String {
    #[cfg(windows)]
    {
        match app_kind {
            KnownApp::Terminal => {
                if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
                    let wt = PathBuf::from(local_app_data)
                        .join("Microsoft")
                        .join("WindowsApps")
                        .join("wt.exe");
                    if wt.is_file() {
                        return wt.to_string_lossy().to_string();
                    }
                }
                if let Ok(system_root) = std::env::var("SystemRoot") {
                    let ps = PathBuf::from(system_root)
                        .join("System32")
                        .join("WindowsPowerShell")
                        .join("v1.0")
                        .join("powershell.exe");
                    if ps.is_file() {
                        return ps.to_string_lossy().to_string();
                    }
                }
                "powershell.exe".to_string()
            }
            KnownApp::VsCode => {
                if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
                    let user_code = PathBuf::from(local_app_data)
                        .join("Programs")
                        .join("Microsoft VS Code")
                        .join("Code.exe");
                    if user_code.is_file() {
                        return user_code.to_string_lossy().to_string();
                    }
                }
                if let Ok(program_files) = std::env::var("ProgramFiles") {
                    let system_code = PathBuf::from(program_files)
                        .join("Microsoft VS Code")
                        .join("Code.exe");
                    if system_code.is_file() {
                        return system_code.to_string_lossy().to_string();
                    }
                }
                "code".to_string()
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        match app_kind {
            KnownApp::Terminal => "/System/Applications/Utilities/Terminal.app".to_string(),
            KnownApp::VsCode => "/Applications/Visual Studio Code.app".to_string(),
        }
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let candidates: &[&str] = match app_kind {
            KnownApp::Terminal => &[
                "/usr/bin/konsole",
                "/usr/bin/alacritty",
                "/usr/bin/kitty",
                "/usr/bin/gnome-terminal",
                "/usr/bin/xfce4-terminal",
                "/usr/bin/xterm",
            ],
            KnownApp::VsCode => &["/usr/bin/code", "/usr/local/bin/code", "/snap/bin/code"],
        };
        for candidate in candidates {
            if PathBuf::from(candidate).is_file() {
                return (*candidate).to_string();
            }
        }
        match app_kind {
            KnownApp::Terminal => "x-terminal-emulator".to_string(),
            KnownApp::VsCode => "code".to_string(),
        }
    }
}

fn infer_shortcut_meta(path: &Path, is_folder: bool) -> (String, String) {
    let raw_label = if is_folder {
        path.file_name().and_then(|n| n.to_str())
    } else {
        path.file_stem()
            .or_else(|| path.file_name())
            .and_then(|n| n.to_str())
    };

    let trimmed = raw_label.map(str::trim).unwrap_or_default();
    let fallback = if is_folder { "Folder" } else { "App" };
    let label: String = if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.chars().take(MAX_SHORTCUT_LABEL_CHARS).collect()
    };

    let icon = if is_folder {
        "explorer"
    } else {
        let name_lower = path
            .file_stem()
            .or_else(|| path.file_name())
            .and_then(|n| n.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();

        if name_lower.contains("code") || name_lower.contains("cursor") {
            "vscode"
        } else if name_lower.contains("wt")
            || name_lower.contains("terminal")
            || name_lower.contains("powershell")
            || name_lower.contains("alacritty")
            || name_lower.contains("kitty")
            || name_lower.contains("konsole")
            || name_lower.contains("wezterm")
        {
            "terminal"
        } else if name_lower.contains("chrome")
            || name_lower.contains("brave")
            || name_lower.contains("firefox")
            || name_lower.contains("msedge")
            || name_lower.contains("edge")
            || name_lower.contains("arc")
            || name_lower.contains("opera")
            || name_lower.contains("vivaldi")
        {
            "browser"
        } else if name_lower.contains("spotify") {
            "spotify"
        } else if name_lower.contains("notion") {
            "notion"
        } else if name_lower.contains("outlook")
            || name_lower.contains("mail")
            || name_lower.contains("thunderbird")
        {
            "mail"
        } else if name_lower.contains("calendar") {
            "calendar"
        } else {
            "explorer"
        }
    };

    (label, icon.to_string())
}

#[tauri::command]
pub async fn pick_shortcut_target(
    app: AppHandle,
    kind: String,
) -> Result<Option<PickedShortcutTarget>, String> {
    let is_folder = kind.trim().eq_ignore_ascii_case("folder");
    let app_handle = app.clone();

    tauri::async_runtime::spawn_blocking(move || {
        let selected = if is_folder {
            app_handle
                .dialog()
                .file()
                .set_title("Choose Folder for Shortcut")
                .blocking_pick_folder()
        } else {
            #[cfg_attr(not(any(windows, target_os = "macos")), allow(unused_mut))]
            let mut dialog = app_handle
                .dialog()
                .file()
                .set_title("Choose Application for Shortcut");

            #[cfg(windows)]
            {
                dialog = dialog.add_filter("Applications", &["exe", "lnk"]);
            }
            #[cfg(target_os = "macos")]
            {
                dialog = dialog.add_filter("Applications", &["app"]);
            }

            dialog.blocking_pick_file()
        };

        let Some(file_path) = selected else {
            return Ok(None);
        };

        let path = file_path
            .into_path()
            .map_err(|e| format!("Failed to resolve selected shortcut path: {e}"))?;
        let path_str = path.to_string_lossy().to_string();

        parse_shortcut_target(&path_str)?;

        let (label, icon) = infer_shortcut_meta(&path, is_folder);
        Ok(Some(PickedShortcutTarget {
            label,
            target: path_str,
            icon,
        }))
    })
    .await
    .map_err(|e| format!("Shortcut picker task failed: {e}"))?
}

#[tauri::command]
pub fn launch_shortcut(app: AppHandle, target: String) -> Result<String, String> {
    let action = parse_shortcut_target(&target)?;

    match action {
        ShortcutAction::Url(url) => {
            app.opener()
                .open_url(&url, None::<&str>)
                .map_err(|e| format!("Failed to open URL '{url}': {e}"))?;
            Ok(url)
        }
        ShortcutAction::KnownDir(dir) => {
            let resolved = match dir {
                KnownDir::Home => app.path().home_dir(),
                KnownDir::Documents => app.path().document_dir(),
                KnownDir::Downloads => app.path().download_dir(),
                KnownDir::Desktop => app.path().desktop_dir(),
            }
            .map_err(|e| format!("Failed to resolve directory shortcut: {e}"))?;

            let path_str = resolved.to_string_lossy().to_string();
            app.opener()
                .open_path(&path_str, None::<&str>)
                .map_err(|e| format!("Failed to open directory '{path_str}': {e}"))?;
            Ok(path_str)
        }
        ShortcutAction::KnownApp(app_kind) => {
            let app_path = resolve_known_app_path(app_kind);
            app.opener()
                .open_path(&app_path, None::<&str>)
                .map_err(|e| format!("Failed to launch application '{app_path}': {e}"))?;
            Ok(app_path)
        }
        ShortcutAction::LocalPath(path_str) => {
            app.opener()
                .open_path(&path_str, None::<&str>)
                .map_err(|e| format!("Failed to open path '{path_str}': {e}"))?;
            Ok(path_str)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_and_shell_metacharacters() {
        assert!(parse_shortcut_target("").is_err());
        assert!(parse_shortcut_target("   ").is_err());
        assert!(parse_shortcut_target("home; rm -rf /").is_err());
        assert!(parse_shortcut_target("terminal && calc").is_err());
        assert!(parse_shortcut_target("code | whoami").is_err());
        assert!(parse_shortcut_target("`id`").is_err());
        assert!(parse_shortcut_target("$(whoami)").is_err());
        assert!(parse_shortcut_target("home > out.txt").is_err());
        assert!(parse_shortcut_target("home\ncalc").is_err());
    }

    #[test]
    fn rejects_unsafe_and_unsupported_schemes() {
        assert!(parse_shortcut_target("file:///etc/passwd").is_err());
        assert!(parse_shortcut_target("FILE:///C:/Windows/win.ini").is_err());
        assert!(parse_shortcut_target("javascript:alert(1)").is_err());
        assert!(parse_shortcut_target("data:text/html,<h1>x</h1>").is_err());
        assert!(parse_shortcut_target("vbscript:msgbox(1)").is_err());
        assert!(parse_shortcut_target("ftp://example.com/file").is_err());
        assert!(parse_shortcut_target("https://").is_err());
        assert!(parse_shortcut_target("https://example.com/with space").is_err());
    }

    #[test]
    fn rejects_unc_relative_and_dangerous_script_paths() {
        assert!(parse_shortcut_target("\\\\evil.example\\share\\payload.exe").is_err());
        assert!(parse_shortcut_target("//evil.example/share/doc.pdf").is_err());
        assert!(parse_shortcut_target("\\\\?\\C:\\Windows\\System32\\cmd.exe").is_err());
        assert!(parse_shortcut_target("relative/path/app.exe").is_err());
        assert!(parse_shortcut_target("C:\\Users\\Public\\run.bat").is_err());
        assert!(parse_shortcut_target("C:\\Users\\Public\\script.ps1").is_err());
        assert!(parse_shortcut_target("C:\\Users\\Public\\payload.hta").is_err());
        assert!(parse_shortcut_target("/tmp/install.sh").is_err());
    }

    #[test]
    fn accepts_valid_urls_and_safe_aliases() {
        assert_eq!(
            parse_shortcut_target("https://developer.mozilla.org"),
            Ok(ShortcutAction::Url(
                "https://developer.mozilla.org".to_string()
            ))
        );
        assert_eq!(
            parse_shortcut_target("  http://localhost:1420  "),
            Ok(ShortcutAction::Url("http://localhost:1420".to_string()))
        );
        assert_eq!(
            parse_shortcut_target("HOME"),
            Ok(ShortcutAction::KnownDir(KnownDir::Home))
        );
        assert_eq!(
            parse_shortcut_target("documents"),
            Ok(ShortcutAction::KnownDir(KnownDir::Documents))
        );
        assert_eq!(
            parse_shortcut_target("Downloads"),
            Ok(ShortcutAction::KnownDir(KnownDir::Downloads))
        );
        assert_eq!(
            parse_shortcut_target("desktop"),
            Ok(ShortcutAction::KnownDir(KnownDir::Desktop))
        );
        assert_eq!(
            parse_shortcut_target("terminal"),
            Ok(ShortcutAction::KnownApp(KnownApp::Terminal))
        );
        assert_eq!(
            parse_shortcut_target("CODE"),
            Ok(ShortcutAction::KnownApp(KnownApp::VsCode))
        );
        assert_eq!(
            parse_shortcut_target("https://outlook.office365.com/owa/?ItemID=abc123&exvsurl=1"),
            Ok(ShortcutAction::Url(
                "https://outlook.office365.com/owa/?ItemID=abc123&exvsurl=1".to_string()
            ))
        );
        assert!(parse_shortcut_target("nonexistent_command_xyz_12345").is_err());
    }

    #[test]
    fn infers_shortcut_labels_and_icons() {
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Users\\Dev\\Projects"), true),
            ("Projects".to_string(), "explorer".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("/"), true),
            ("Folder".to_string(), "explorer".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(
                Path::new("C:\\Program Files\\Microsoft VS Code\\Code.exe"),
                false
            ),
            ("Code".to_string(), "vscode".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("/Applications/Cursor.app"), false),
            ("Cursor".to_string(), "vscode".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\WindowsApps\\wt.exe"), false),
            ("wt".to_string(), "terminal".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("/usr/bin/alacritty"), false),
            ("alacritty".to_string(), "terminal".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(
                Path::new("C:\\Program Files\\Google\\Chrome\\chrome.exe"),
                false
            ),
            ("chrome".to_string(), "browser".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Apps\\Spotify.lnk"), false),
            ("Spotify".to_string(), "spotify".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Apps\\Notion.exe"), false),
            ("Notion".to_string(), "notion".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Apps\\Thunderbird.exe"), false),
            ("Thunderbird".to_string(), "mail".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Apps\\Calendar.exe"), false),
            ("Calendar".to_string(), "calendar".to_string())
        );
        assert_eq!(
            infer_shortcut_meta(Path::new("C:\\Apps\\Blender.exe"), false),
            ("Blender".to_string(), "explorer".to_string())
        );

        let long_name = format!("C:\\Apps\\{}.exe", "A".repeat(60));
        let (label, icon) = infer_shortcut_meta(Path::new(&long_name), false);
        assert_eq!(label.chars().count(), 40);
        assert_eq!(icon, "explorer");
    }
}
