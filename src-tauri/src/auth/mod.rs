pub mod keyring;
pub mod oauth;
pub mod providers;

use reqwest::{Client, Response};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::sync::OnceLock;
use std::time::Duration;

const CLOUD_HTTP_TIMEOUT: Duration = Duration::from_secs(15);
const CLOUD_USER_AGENT: &str = "WallpaperDashboard/0.1.0";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloudProvider {
    Google,
    Outlook,
}

impl CloudProvider {
    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "google" => Ok(Self::Google),
            "outlook" => Ok(Self::Outlook),
            other => Err(format!("Unsupported cloud provider '{other}'.")),
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Outlook => "outlook",
        }
    }

    pub fn display_name(&self) -> &'static str {
        match self {
            Self::Google => "Google",
            Self::Outlook => "Microsoft Outlook",
        }
    }
}

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StoredOAuthToken {
    pub access_token: String,
    pub refresh_token: Option<String>,
    pub expires_at_epoch: i64,
    pub account_email: Option<String>,
    pub include_mail: bool,
    pub last_synced_at: Option<String>,
}

impl fmt::Debug for StoredOAuthToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("StoredOAuthToken")
            .field("access_token", &"[REDACTED]")
            .field(
                "refresh_token",
                &self.refresh_token.as_ref().map(|_| "[REDACTED]"),
            )
            .field("expires_at_epoch", &self.expires_at_epoch)
            .field("account_email", &self.account_email)
            .field("include_mail", &self.include_mail)
            .field("last_synced_at", &self.last_synced_at)
            .finish()
    }
}

pub(crate) fn cloud_http_client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();
    let cached = CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(CLOUD_HTTP_TIMEOUT)
            .user_agent(CLOUD_USER_AGENT)
            .build()
            .map_err(|e| format!("Failed to initialize cloud HTTP client: {e}"))
    });
    match cached {
        Ok(client) => Ok(client),
        Err(err) => Err(err.clone()),
    }
}

pub(crate) async fn read_bounded_body(
    mut response: Response,
    max_bytes: usize,
) -> Result<Vec<u8>, String> {
    if let Some(content_len) = response.content_length() {
        if content_len > max_bytes as u64 {
            return Err(format!(
                "Remote response exceeded the {} KB size limit.",
                max_bytes / 1024
            ));
        }
    }

    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read remote response body: {e}"))?
    {
        if body.len().saturating_add(chunk.len()) > max_bytes {
            return Err(format!(
                "Remote response exceeded the {} KB size limit.",
                max_bytes / 1024
            ));
        }
        body.extend_from_slice(&chunk);
    }

    Ok(body)
}
