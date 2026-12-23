use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;

const SETTINGS_STORE_FILE: &str = "settings.json";
const SETTINGS_STORE_KEY: &str = "settings";
const MAX_SHORTCUTS: usize = 6;
const MAX_DISPLAY_NAME_CHARS: usize = 28;
const MAX_CLIENT_ID_CHARS: usize = 160;
const BOARD_COLUMN_COUNT: usize = 4;

const ALLOWED_THEMES: [&str; 6] = [
    "soft-daylight",
    "charcoal",
    "floating-glass",
    "nordic-mist",
    "swiss-eink",
    "matcha-paper",
];

const ALLOWED_FONTS: [&str; 3] = ["editorial-serif", "clean-sans", "monospace"];

const ALLOWED_CLOCK_STYLES: [&str; 2] = ["slot-roll", "breathing-colon"];

const ALLOWED_WIDGETS: [&str; 7] = [
    "clock",
    "now-playing",
    "notes",
    "schedule",
    "todo",
    "calendar",
    "hub",
];

const ALLOWED_SHORTCUT_ICONS: [&str; 8] = [
    "explorer", "terminal", "vscode", "browser", "spotify", "notion", "mail", "calendar",
];

const ALLOWED_HUB_TABS: [&str; 3] = ["inbox", "focus", "system"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct GlassSettings {
    pub blur: u32,
    pub opacity: f64,
    pub radius: u32,
}

impl Default for GlassSettings {
    fn default() -> Self {
        Self {
            blur: 16,
            opacity: 0.72,
            radius: 20,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct WallpaperSettings {
    pub filename: Option<String>,
    pub dim: f64,
}

impl Default for WallpaperSettings {
    fn default() -> Self {
        Self {
            filename: None,
            dim: 0.15,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppShortcut {
    pub id: String,
    pub label: String,
    pub icon: String,
    pub target: String,
}

impl Default for AppShortcut {
    fn default() -> Self {
        Self {
            id: String::new(),
            label: String::new(),
            icon: "browser".to_string(),
            target: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct LayoutConfig {
    pub columns: Vec<Vec<String>>,
}

impl Default for LayoutConfig {
    fn default() -> Self {
        Self {
            columns: default_columns(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct DashboardSettings {
    pub display_name: String,
    pub theme: String,
    pub glass: GlassSettings,
    pub wallpaper: WallpaperSettings,
    pub font: String,
    pub clock_style: String,
    pub show_seconds: bool,
    pub show_lyrics_panel: bool,
    pub hidden_widgets: Vec<String>,
    pub layout: LayoutConfig,
    pub shortcuts: Vec<AppShortcut>,
    pub hub_tabs: Vec<String>,
    pub google_client_id: String,
    pub outlook_client_id: String,
    pub wallpaper_hook_enabled: bool,
    #[serde(default = "default_weather_location")]
    pub weather_location: String,
}

impl Default for DashboardSettings {
    fn default() -> Self {
        Self {
            display_name: "Ghani".to_string(),
            theme: "soft-daylight".to_string(),
            glass: GlassSettings::default(),
            wallpaper: WallpaperSettings::default(),
            font: "editorial-serif".to_string(),
            clock_style: "slot-roll".to_string(),
            show_seconds: false,
            show_lyrics_panel: false,
            hidden_widgets: Vec::new(),
            layout: LayoutConfig::default(),
            shortcuts: default_shortcuts(),
            hub_tabs: default_hub_tabs(),
            google_client_id: String::new(),
            outlook_client_id: String::new(),
            wallpaper_hook_enabled: false,
            weather_location: default_weather_location(),
        }
    }
}

fn default_weather_location() -> String {
    "Jakarta".to_string()
}

fn default_hub_tabs() -> Vec<String> {
    ALLOWED_HUB_TABS
        .iter()
        .map(|tab| (*tab).to_string())
        .collect()
}

fn sanitize_client_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| !c.is_whitespace() && !c.is_control())
        .take(MAX_CLIENT_ID_CHARS)
        .collect()
}

fn default_columns() -> Vec<Vec<String>> {
    vec![
        vec![
            "clock".to_string(),
            "now-playing".to_string(),
            "notes".to_string(),
        ],
        vec!["schedule".to_string()],
        vec!["todo".to_string()],
        vec!["calendar".to_string(), "hub".to_string()],
    ]
}

fn default_shortcuts() -> Vec<AppShortcut> {
    vec![
        AppShortcut {
            id: "1".to_string(),
            label: "File Explorer".to_string(),
            icon: "explorer".to_string(),
            target: "home".to_string(),
        },
        AppShortcut {
            id: "2".to_string(),
            label: "Terminal".to_string(),
            icon: "terminal".to_string(),
            target: "terminal".to_string(),
        },
        AppShortcut {
            id: "3".to_string(),
            label: "VS Code".to_string(),
            icon: "vscode".to_string(),
            target: "code".to_string(),
        },
        AppShortcut {
            id: "4".to_string(),
            label: "Browser".to_string(),
            icon: "browser".to_string(),
            target: "https://developer.mozilla.org".to_string(),
        },
    ]
}

impl DashboardSettings {
    pub fn sanitize(mut self) -> Self {
        self.display_name = self
            .display_name
            .trim()
            .chars()
            .take(MAX_DISPLAY_NAME_CHARS)
            .collect();

        if self.theme == "warm-espresso" {
            self.theme = "floating-glass".to_string();
        }
        if !ALLOWED_THEMES.contains(&self.theme.as_str()) {
            self.theme = "soft-daylight".to_string();
        }

        if !ALLOWED_FONTS.contains(&self.font.as_str()) {
            self.font = "editorial-serif".to_string();
        }

        if !ALLOWED_CLOCK_STYLES.contains(&self.clock_style.as_str()) {
            self.clock_style = "slot-roll".to_string();
        }

        self.glass.blur = self.glass.blur.clamp(0, 32);
        self.glass.opacity = if self.glass.opacity.is_finite() {
            self.glass.opacity.clamp(0.10, 0.98)
        } else {
            GlassSettings::default().opacity
        };
        self.glass.radius = self.glass.radius.clamp(4, 28);

        self.wallpaper.filename = self.wallpaper.filename.and_then(|raw| {
            let trimmed = raw.trim();
            if trimmed.is_empty()
                || trimmed.contains('/')
                || trimmed.contains('\\')
                || trimmed.contains("..")
                || trimmed.contains(':')
                || trimmed.contains('\0')
            {
                None
            } else {
                Some(trimmed.to_string())
            }
        });
        self.wallpaper.dim = if self.wallpaper.dim.is_finite() {
            self.wallpaper.dim.clamp(0.0, 0.65)
        } else {
            WallpaperSettings::default().dim
        };

        let mut seen_hidden = HashSet::new();
        self.hidden_widgets.retain(|widget| {
            ALLOWED_WIDGETS.contains(&widget.as_str()) && seen_hidden.insert(widget.clone())
        });

        let mut seen_layout_widgets = HashSet::new();
        let mut sanitized_columns: Vec<Vec<String>> = self
            .layout
            .columns
            .into_iter()
            .take(BOARD_COLUMN_COUNT)
            .map(|col| {
                col.into_iter()
                    .filter(|widget| {
                        ALLOWED_WIDGETS.contains(&widget.as_str())
                            && seen_layout_widgets.insert(widget.clone())
                    })
                    .collect()
            })
            .collect();

        while sanitized_columns.len() < BOARD_COLUMN_COUNT {
            sanitized_columns.push(Vec::new());
        }

        if seen_layout_widgets.is_empty() {
            sanitized_columns = default_columns();
        } else {
            for widget in ALLOWED_WIDGETS {
                if !seen_layout_widgets.contains(widget) {
                    sanitized_columns[BOARD_COLUMN_COUNT - 1].push(widget.to_string());
                }
            }
        }
        self.layout.columns = sanitized_columns;

        let mut cleaned_shortcuts = Vec::new();
        for (idx, shortcut) in self.shortcuts.into_iter().enumerate() {
            if cleaned_shortcuts.len() >= MAX_SHORTCUTS {
                break;
            }
            let label = shortcut.label.trim().chars().take(48).collect::<String>();
            let target = shortcut.target.trim().chars().take(512).collect::<String>();
            let target_lower = target.to_ascii_lowercase();
            let is_http_url =
                target_lower.starts_with("https://") || target_lower.starts_with("http://");
            let has_unsafe_target = target.is_empty()
                || target.starts_with("\\\\")
                || target.starts_with("//")
                || target_lower.starts_with("javascript:")
                || target_lower.starts_with("data:")
                || target_lower.starts_with("vbscript:")
                || target_lower.starts_with("file:")
                || if is_http_url {
                    target
                        .chars()
                        .any(|c| c.is_whitespace() || c.is_control() || c == '\0')
                } else {
                    target
                        .chars()
                        .any(|c| [';', '&', '|', '`', '$', '<', '>', '\n', '\r', '\0'].contains(&c))
                };
            if label.is_empty() || has_unsafe_target {
                continue;
            }
            let id = if shortcut.id.trim().is_empty() {
                format!("shortcut-{}", idx + 1)
            } else {
                shortcut.id.trim().to_string()
            };
            let icon = if ALLOWED_SHORTCUT_ICONS.contains(&shortcut.icon.as_str()) {
                shortcut.icon
            } else {
                "browser".to_string()
            };
            cleaned_shortcuts.push(AppShortcut {
                id,
                label,
                icon,
                target,
            });
        }
        self.shortcuts = cleaned_shortcuts;

        let mut seen_hub_tabs = HashSet::new();
        self.hub_tabs.retain(|tab| {
            ALLOWED_HUB_TABS.contains(&tab.as_str()) && seen_hub_tabs.insert(tab.clone())
        });
        if self.hub_tabs.is_empty() {
            self.hub_tabs = default_hub_tabs();
        }

        self.google_client_id = sanitize_client_id(&self.google_client_id);
        self.outlook_client_id = sanitize_client_id(&self.outlook_client_id);
        self.weather_location = crate::commands::weather::sanitize_location(&self.weather_location);

        self
    }
}

#[tauri::command]
pub fn load_settings(app: AppHandle) -> Result<DashboardSettings, String> {
    let store = app
        .store(SETTINGS_STORE_FILE)
        .map_err(|e| format!("Failed to open settings store: {e}"))?;

    if let Some(raw_value) = store.get(SETTINGS_STORE_KEY) {
        let parsed = match serde_json::from_value::<DashboardSettings>(raw_value) {
            Ok(settings) => settings.sanitize(),
            Err(_) => DashboardSettings::default().sanitize(),
        };
        return Ok(parsed);
    }

    let defaults = DashboardSettings::default().sanitize();
    let serialized = serde_json::to_value(&defaults)
        .map_err(|e| format!("Failed to serialize default settings: {e}"))?;
    store.set(SETTINGS_STORE_KEY, serialized);
    store
        .save()
        .map_err(|e| format!("Failed to save default settings: {e}"))?;
    Ok(defaults)
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    settings: DashboardSettings,
) -> Result<DashboardSettings, String> {
    let sanitized = settings.sanitize();
    let store = app
        .store(SETTINGS_STORE_FILE)
        .map_err(|e| format!("Failed to open settings store: {e}"))?;
    let serialized = serde_json::to_value(&sanitized)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    store.set(SETTINGS_STORE_KEY, serialized);
    store
        .save()
        .map_err(|e| format!("Failed to persist settings: {e}"))?;
    Ok(sanitized)
}

#[tauri::command]
pub fn reset_settings(app: AppHandle) -> Result<DashboardSettings, String> {
    let defaults = DashboardSettings::default().sanitize();
    save_settings(app, defaults)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_clamps_values_and_enforces_allowed_lists() {
        let mut raw = DashboardSettings {
            display_name: "   ".to_string(),
            theme: "golden-clay".to_string(),
            glass: GlassSettings {
                blur: 99,
                opacity: 1.5,
                radius: 1,
            },
            wallpaper: WallpaperSettings {
                filename: Some("   ".to_string()),
                dim: -0.5,
            },
            font: "comic-sans".to_string(),
            clock_style: "flip-clock".to_string(),
            show_seconds: true,
            show_lyrics_panel: true,
            hidden_widgets: vec![
                "hub".to_string(),
                "hub".to_string(),
                "invalid-widget".to_string(),
            ],
            layout: LayoutConfig {
                columns: vec![
                    vec!["clock".to_string(), "invalid".to_string()],
                    vec!["clock".to_string(), "todo".to_string()],
                ],
            },
            shortcuts: (1..=8)
                .map(|i| AppShortcut {
                    id: format!("{i}"),
                    label: format!("App {i}"),
                    icon: if i == 1 {
                        "unknown-icon".to_string()
                    } else {
                        "terminal".to_string()
                    },
                    target: format!("https://example.com/{i}"),
                })
                .collect(),
            ..DashboardSettings::default()
        };

        raw = raw.sanitize();

        assert_eq!(raw.display_name, "");
        assert_eq!(raw.theme, "soft-daylight");
        assert_eq!(raw.font, "editorial-serif");
        assert_eq!(raw.clock_style, "slot-roll");
        assert_eq!(raw.glass.blur, 32);
        assert_eq!(raw.glass.opacity, 0.98);
        assert_eq!(raw.glass.radius, 4);
        assert_eq!(raw.wallpaper.filename, None);
        assert_eq!(raw.wallpaper.dim, 0.0);
        assert_eq!(raw.hidden_widgets, vec!["hub".to_string()]);
        assert_eq!(raw.layout.columns.len(), 4);
        assert_eq!(raw.layout.columns[0], vec!["clock".to_string()]);
        assert_eq!(raw.layout.columns[1], vec!["todo".to_string()]);
        assert!(raw.layout.columns[2].is_empty());
        assert_eq!(
            raw.layout.columns[3],
            vec![
                "now-playing".to_string(),
                "notes".to_string(),
                "schedule".to_string(),
                "calendar".to_string(),
                "hub".to_string(),
            ]
        );
        assert_eq!(raw.shortcuts.len(), 6);
        assert_eq!(raw.shortcuts[0].icon, "browser");
        assert!(!raw.wallpaper_hook_enabled);
    }

    #[test]
    fn sanitize_recovers_from_nan_and_empty_layout() {
        let raw = DashboardSettings {
            glass: GlassSettings {
                blur: 0,
                opacity: f64::NAN,
                radius: 40,
            },
            wallpaper: WallpaperSettings {
                filename: Some("mist.jpg".to_string()),
                dim: f64::INFINITY,
            },
            layout: LayoutConfig {
                columns: vec![vec![], vec![]],
            },
            ..DashboardSettings::default()
        };

        let clean = raw.sanitize();
        assert_eq!(clean.glass.opacity, 0.72);
        assert_eq!(clean.glass.radius, 28);
        assert_eq!(clean.wallpaper.dim, 0.15);
        assert_eq!(clean.wallpaper.filename.as_deref(), Some("mist.jpg"));
        assert_eq!(clean.layout.columns.len(), 4);
        assert_eq!(clean.layout.columns, default_columns());
    }

    #[test]
    fn sanitize_supports_floating_glass_migrates_legacy_theme_and_caps_display_name() {
        let floating = DashboardSettings {
            theme: "floating-glass".to_string(),
            display_name: "   ABCDEFGHIJKLMNOPQRSTUVWXYZ123456   ".to_string(),
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(floating.theme, "floating-glass");
        assert_eq!(floating.display_name, "ABCDEFGHIJKLMNOPQRSTUVWXYZ12");
        assert_eq!(floating.display_name.chars().count(), 28);

        let migrated = DashboardSettings {
            theme: "warm-espresso".to_string(),
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(migrated.theme, "floating-glass");

        let low_clamped = DashboardSettings {
            glass: GlassSettings {
                opacity: 0.02,
                ..GlassSettings::default()
            },
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(low_clamped.glass.opacity, 0.10);

        let floating_opacity = DashboardSettings {
            theme: "floating-glass".to_string(),
            glass: GlassSettings {
                opacity: 0.22,
                ..GlassSettings::default()
            },
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(floating_opacity.glass.opacity, 0.22);

        let swiss_opacity = DashboardSettings {
            theme: "swiss-eink".to_string(),
            glass: GlassSettings {
                opacity: 0.96,
                ..GlassSettings::default()
            },
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(swiss_opacity.glass.opacity, 0.96);
    }

    #[test]
    fn sanitize_strips_traversal_wallpaper_and_unsafe_shortcuts() {
        let raw = DashboardSettings {
            wallpaper: WallpaperSettings {
                filename: Some("../../secret.png".to_string()),
                dim: 0.2,
            },
            shortcuts: vec![
                AppShortcut {
                    id: "1".to_string(),
                    label: "Evil UNC".to_string(),
                    icon: "explorer".to_string(),
                    target: "\\\\evil.example\\share\\file".to_string(),
                },
                AppShortcut {
                    id: "2".to_string(),
                    label: "Shell Inject".to_string(),
                    icon: "terminal".to_string(),
                    target: "home; calc".to_string(),
                },
                AppShortcut {
                    id: "3".to_string(),
                    label: "Safe Docs".to_string(),
                    icon: "browser".to_string(),
                    target: "https://developer.mozilla.org".to_string(),
                },
            ],
            ..DashboardSettings::default()
        };

        let clean = raw.sanitize();
        assert_eq!(clean.wallpaper.filename, None);
        assert_eq!(clean.shortcuts.len(), 1);
        assert_eq!(clean.shortcuts[0].label, "Safe Docs");
    }

    #[test]
    fn sanitize_dedupes_hub_tabs_restores_empty_and_cleans_client_ids() {
        let long_id = format!("  {} \n\t extra ", "a".repeat(200));
        let cleaned = DashboardSettings {
            hub_tabs: vec![
                "focus".to_string(),
                "invalid".to_string(),
                "focus".to_string(),
                "system".to_string(),
            ],
            google_client_id: "  12345-abc\n.apps.googleusercontent.com  ".to_string(),
            outlook_client_id: long_id,
            ..DashboardSettings::default()
        }
        .sanitize();

        assert_eq!(
            cleaned.hub_tabs,
            vec!["focus".to_string(), "system".to_string()]
        );
        assert_eq!(
            cleaned.google_client_id,
            "12345-abc.apps.googleusercontent.com"
        );
        assert_eq!(cleaned.outlook_client_id.chars().count(), 160);
        assert!(!cleaned
            .outlook_client_id
            .chars()
            .any(|c| c.is_whitespace() || c.is_control()));

        let fallback = DashboardSettings {
            hub_tabs: vec!["unknown".to_string()],
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(
            fallback.hub_tabs,
            vec![
                "inbox".to_string(),
                "focus".to_string(),
                "system".to_string()
            ]
        );
    }

    #[test]
    fn sanitize_and_deserialize_weather_location() {
        let legacy_json = serde_json::json!({
            "displayName": "Ada",
            "theme": "charcoal"
        });
        let deserialized: DashboardSettings = serde_json::from_value(legacy_json).unwrap();
        assert_eq!(deserialized.display_name, "Ada");
        assert_eq!(deserialized.theme, "charcoal");
        assert_eq!(deserialized.weather_location, "Jakarta");

        let empty_city = DashboardSettings {
            weather_location: "   \n\t ".to_string(),
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(empty_city.weather_location, "Jakarta");

        let noisy_city = DashboardSettings {
            weather_location: format!("  Surabaya\x07{}  ", "x".repeat(80)),
            ..DashboardSettings::default()
        }
        .sanitize();
        assert_eq!(noisy_city.weather_location.chars().count(), 60);
        assert!(noisy_city.weather_location.starts_with("Surabaya"));
        assert!(!noisy_city.weather_location.chars().any(|c| c.is_control()));
    }
}
