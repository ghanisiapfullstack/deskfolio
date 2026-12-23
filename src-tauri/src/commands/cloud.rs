use crate::auth::{keyring, oauth, providers, CloudProvider, StoredOAuthToken};
use crate::db::queries::{self, MailPreview};
use crate::db::DbState;
use chrono::{SecondsFormat, Utc};
use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CloudConnectionStatus {
    pub google_connected: bool,
    pub outlook_connected: bool,
    pub google_email: Option<String>,
    pub outlook_email: Option<String>,
    pub last_synced_at: Option<String>,
    pub google_builtin_configured: bool,
    pub outlook_builtin_configured: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CloudSyncResult {
    pub status: CloudConnectionStatus,
    pub schedules_count: usize,
    pub mail_count: usize,
}

fn resolve_app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))
}

fn build_cloud_status(app_data_dir: &Path) -> CloudConnectionStatus {
    let google = keyring::load_token(app_data_dir, CloudProvider::Google)
        .ok()
        .flatten();
    let outlook = keyring::load_token(app_data_dir, CloudProvider::Outlook)
        .ok()
        .flatten();

    let last_synced_at = match (
        google.as_ref().and_then(|t| t.last_synced_at.as_deref()),
        outlook.as_ref().and_then(|t| t.last_synced_at.as_deref()),
    ) {
        (Some(g), Some(o)) => Some(if g >= o { g.to_string() } else { o.to_string() }),
        (Some(g), None) => Some(g.to_string()),
        (None, Some(o)) => Some(o.to_string()),
        (None, None) => None,
    };

    CloudConnectionStatus {
        google_connected: google.is_some(),
        outlook_connected: outlook.is_some(),
        google_email: google.and_then(|t| t.account_email),
        outlook_email: outlook.and_then(|t| t.account_email),
        last_synced_at,
        google_builtin_configured: oauth::has_builtin_client_id(CloudProvider::Google),
        outlook_builtin_configured: oauth::has_builtin_client_id(CloudProvider::Outlook),
    }
}

async fn sync_single_provider(
    app_data_dir: &Path,
    db: &DbState,
    provider: CloudProvider,
    mut token: StoredOAuthToken,
) -> Result<(usize, usize), String> {
    let (account_email, schedules, mails) = match provider {
        CloudProvider::Google => providers::sync_google(&token).await?,
        CloudProvider::Outlook => providers::sync_outlook(&token).await?,
    };

    if account_email.is_some() {
        token.account_email = account_email;
    }
    token.last_synced_at = Some(Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true));
    keyring::save_token(app_data_dir, provider, &token)?;

    let (schedules_count, mail_count) = {
        let mut conn = db.lock()?;
        let sc = queries::replace_external_schedules(&mut conn, provider.as_str(), &schedules)?;
        let mc = if token.include_mail {
            queries::replace_mail_cache(&mut conn, provider.as_str(), &mails)?
        } else {
            queries::replace_mail_cache(&mut conn, provider.as_str(), &[])?
        };
        (sc, mc)
    };

    Ok((schedules_count, mail_count))
}

#[tauri::command]
pub fn get_cloud_status(app: AppHandle) -> Result<CloudConnectionStatus, String> {
    let data_dir = resolve_app_data_dir(&app)?;
    Ok(build_cloud_status(&data_dir))
}

#[tauri::command]
pub async fn connect_cloud_provider(
    app: AppHandle,
    db: State<'_, DbState>,
    provider: String,
    client_id: String,
    include_mail: bool,
) -> Result<CloudSyncResult, String> {
    let provider_enum = CloudProvider::parse(&provider)?;
    let data_dir = resolve_app_data_dir(&app)?;

    let token = oauth::run_oauth_pkce_flow(&app, provider_enum, &client_id, include_mail).await?;
    keyring::save_token(&data_dir, provider_enum, &token)?;

    let (schedules_count, mail_count) =
        sync_single_provider(&data_dir, db.inner(), provider_enum, token).await?;

    Ok(CloudSyncResult {
        status: build_cloud_status(&data_dir),
        schedules_count,
        mail_count,
    })
}

#[tauri::command]
pub async fn sync_cloud_provider(
    app: AppHandle,
    db: State<'_, DbState>,
    provider: String,
    google_client_id: String,
    outlook_client_id: String,
) -> Result<CloudSyncResult, String> {
    let data_dir = resolve_app_data_dir(&app)?;
    let normalized = provider.trim().to_ascii_lowercase();

    let targets: Vec<(CloudProvider, &str)> = if normalized == "all" {
        let mut list = Vec::new();
        if keyring::load_token(&data_dir, CloudProvider::Google)
            .ok()
            .flatten()
            .is_some()
        {
            list.push((CloudProvider::Google, google_client_id.as_str()));
        }
        if keyring::load_token(&data_dir, CloudProvider::Outlook)
            .ok()
            .flatten()
            .is_some()
        {
            list.push((CloudProvider::Outlook, outlook_client_id.as_str()));
        }
        if list.is_empty() {
            return Err("No cloud account is connected yet.".to_string());
        }
        list
    } else {
        let provider_enum = CloudProvider::parse(&normalized)?;
        let client_id = match provider_enum {
            CloudProvider::Google => google_client_id.as_str(),
            CloudProvider::Outlook => outlook_client_id.as_str(),
        };
        vec![(provider_enum, client_id)]
    };

    let mut total_schedules = 0usize;
    let mut total_mail = 0usize;

    for (provider_enum, client_id) in targets {
        let fresh_token = oauth::ensure_fresh_token(&data_dir, provider_enum, client_id).await?;
        let (sc, mc) =
            sync_single_provider(&data_dir, db.inner(), provider_enum, fresh_token).await?;
        total_schedules += sc;
        total_mail += mc;
    }

    Ok(CloudSyncResult {
        status: build_cloud_status(&data_dir),
        schedules_count: total_schedules,
        mail_count: total_mail,
    })
}

#[tauri::command]
pub fn disconnect_cloud_provider(
    app: AppHandle,
    db: State<'_, DbState>,
    provider: String,
) -> Result<CloudConnectionStatus, String> {
    let provider_enum = CloudProvider::parse(&provider)?;
    let data_dir = resolve_app_data_dir(&app)?;

    keyring::delete_token(&data_dir, provider_enum)?;
    {
        let mut conn = db.lock()?;
        queries::clear_provider_cache(&mut conn, provider_enum.as_str())?;
    }

    Ok(build_cloud_status(&data_dir))
}

#[tauri::command]
pub fn get_mail_cache(db: State<'_, DbState>) -> Result<Vec<MailPreview>, String> {
    let conn = db.lock()?;
    queries::list_mail_cache(&conn)
}
