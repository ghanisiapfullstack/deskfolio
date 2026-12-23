use crate::auth::keyring;
use crate::auth::{cloud_http_client, read_bounded_body, CloudProvider, StoredOAuthToken};
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use chrono::Utc;
use rand::rngs::OsRng;
use rand::RngCore;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::io::{ErrorKind, Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const GOOGLE_AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const OUTLOOK_AUTH_URL: &str = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
const OUTLOOK_TOKEN_URL: &str = "https://login.microsoftonline.com/common/oauth2/v2.0/token";

const LOOPBACK_TIMEOUT: Duration = Duration::from_secs(180);
const LOOPBACK_READ_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_CALLBACK_REQ_BYTES: usize = 16 * 1024;
const MAX_TOKEN_BODY_BYTES: usize = 256 * 1024;
const TOKEN_REFRESH_LEAD_SECS: i64 = 60;

const CALLBACK_SUCCESS_HTML: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Sign-in Complete</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f4f0;color:#1d1d1b}main{max-width:420px;padding:32px;border-radius:16px;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#555;margin:0}</style></head><body><main><h1>Account connected</h1><p>You can close this browser tab and return to Wallpaper Dashboard.</p></main></body></html>";
const CALLBACK_ERROR_HTML: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>Sign-in Cancelled</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f5f4f0;color:#1d1d1b}main{max-width:420px;padding:32px;border-radius:16px;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#555;margin:0}</style></head><body><main><h1>Sign-in did not complete</h1><p>You can close this tab and try again from Wallpaper Dashboard settings.</p></main></body></html>";

#[derive(Debug, Deserialize)]
struct OAuthTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct OAuthErrorResponse {
    error: Option<String>,
    error_description: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
enum CallbackOutcome {
    Code(String),
    Ignore,
}

pub fn generate_pkce_pair() -> (String, String) {
    let mut verifier_bytes = [0u8; 48];
    OsRng.fill_bytes(&mut verifier_bytes);
    let verifier = URL_SAFE_NO_PAD.encode(verifier_bytes);
    let digest = Sha256::digest(verifier.as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(digest);
    (verifier, challenge)
}

pub fn generate_state_nonce() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let mut hex = String::with_capacity(64);
    for byte in bytes {
        use std::fmt::Write as _;
        let _ = write!(hex, "{byte:02x}");
    }
    hex
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff: u8 = 0;
    for (left, right) in a.iter().zip(b.iter()) {
        diff |= left ^ right;
    }
    diff == 0
}

pub fn has_builtin_client_id(provider: CloudProvider) -> bool {
    let env_val = match provider {
        CloudProvider::Google => option_env!("GOOGLE_OAUTH_CLIENT_ID"),
        CloudProvider::Outlook => option_env!("OUTLOOK_OAUTH_CLIENT_ID"),
    };
    env_val.is_some_and(|raw| !raw.trim().is_empty())
}

pub fn resolve_client_id(provider: CloudProvider, provided: &str) -> Result<String, String> {
    let cleaned: String = provided
        .chars()
        .filter(|c| !c.is_whitespace() && !c.is_control())
        .take(160)
        .collect();
    if !cleaned.is_empty() {
        return Ok(cleaned);
    }

    let env_fallback = match provider {
        CloudProvider::Google => option_env!("GOOGLE_OAUTH_CLIENT_ID"),
        CloudProvider::Outlook => option_env!("OUTLOOK_OAUTH_CLIENT_ID"),
    };
    if let Some(raw) = env_fallback {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return Ok(trimmed.to_string());
        }
    }

    match provider {
        CloudProvider::Google => Err(
            "Google OAuth Client ID is not configured. Open Settings -> Integrations and paste your Google Desktop OAuth Client ID first."
                .to_string(),
        ),
        CloudProvider::Outlook => Err(
            "Microsoft Outlook Client ID is not configured. Open Settings -> Integrations and paste your Microsoft Entra Application (Client) ID first."
                .to_string(),
        ),
    }
}

fn provider_scopes(provider: CloudProvider, include_mail: bool) -> &'static str {
    match (provider, include_mail) {
        (CloudProvider::Google, true) => {
            "https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/gmail.readonly"
        }
        (CloudProvider::Google, false) => "https://www.googleapis.com/auth/calendar.readonly",
        (CloudProvider::Outlook, true) => "offline_access User.Read Calendars.Read Mail.Read",
        (CloudProvider::Outlook, false) => "offline_access User.Read Calendars.Read",
    }
}

fn build_authorization_url(
    provider: CloudProvider,
    client_id: &str,
    redirect_uri: &str,
    code_challenge: &str,
    state: &str,
    include_mail: bool,
) -> Result<String, String> {
    let base = match provider {
        CloudProvider::Google => GOOGLE_AUTH_URL,
        CloudProvider::Outlook => OUTLOOK_AUTH_URL,
    };
    let mut url = Url::parse(base)
        .map_err(|e| format!("Failed to construct OAuth authorization URL: {e}"))?;

    let scope = provider_scopes(provider, include_mail);
    {
        let mut pairs = url.query_pairs_mut();
        pairs.append_pair("client_id", client_id);
        pairs.append_pair("redirect_uri", redirect_uri);
        pairs.append_pair("response_type", "code");
        pairs.append_pair("scope", scope);
        pairs.append_pair("state", state);
        pairs.append_pair("code_challenge", code_challenge);
        pairs.append_pair("code_challenge_method", "S256");

        match provider {
            CloudProvider::Google => {
                pairs.append_pair("access_type", "offline");
                pairs.append_pair("prompt", "consent");
            }
            CloudProvider::Outlook => {
                pairs.append_pair("response_mode", "query");
                pairs.append_pair("prompt", "select_account");
            }
        }
    }

    Ok(url.into())
}

fn parse_loopback_request(
    request_text: &str,
    expected_state: &str,
) -> Result<CallbackOutcome, String> {
    let Some(first_line) = request_text.lines().next() else {
        return Ok(CallbackOutcome::Ignore);
    };
    if first_line.trim().is_empty() {
        return Ok(CallbackOutcome::Ignore);
    }
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or_default();
    let target = parts.next().unwrap_or_default();

    if method != "GET" {
        return Ok(CallbackOutcome::Ignore);
    }

    let parsed = Url::parse(&format!("http://127.0.0.1{target}"))
        .map_err(|_| "Received a malformed OAuth callback URL.".to_string())?;
    if parsed.path() != "/callback" {
        return Ok(CallbackOutcome::Ignore);
    }

    let mut code: Option<String> = None;
    let mut state: Option<String> = None;
    let mut oauth_error: Option<String> = None;

    for (key, value) in parsed.query_pairs() {
        match key.as_ref() {
            "code" => code = Some(value.into_owned()),
            "state" => state = Some(value.into_owned()),
            "error" => oauth_error = Some(value.into_owned()),
            _ => {}
        }
    }

    if let Some(err_code) = oauth_error {
        let safe_err: String = err_code
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .take(64)
            .collect();
        return Err(format!(
            "Account sign-in was cancelled or rejected ({safe_err})."
        ));
    }

    let received_state = state.ok_or_else(|| {
        "OAuth callback was missing the state verification parameter.".to_string()
    })?;
    if !constant_time_eq(received_state.as_bytes(), expected_state.as_bytes()) {
        return Err(
            "OAuth state verification failed. Please retry connecting your account.".to_string(),
        );
    }

    let auth_code = code
        .filter(|c| !c.trim().is_empty())
        .ok_or_else(|| "OAuth callback did not include an authorization code.".to_string())?;

    Ok(CallbackOutcome::Code(auth_code))
}

fn write_http_response(stream: &mut std::net::TcpStream, status_line: &str, body: &str) {
    let response = format!(
        "HTTP/1.1 {status_line}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn wait_for_oauth_callback(
    listener: TcpListener,
    expected_state: String,
) -> Result<String, String> {
    listener
        .set_nonblocking(true)
        .map_err(|e| format!("Failed to configure OAuth callback listener: {e}"))?;

    let deadline = Instant::now() + LOOPBACK_TIMEOUT;

    loop {
        match listener.accept() {
            Ok((mut stream, _addr)) => {
                let _ = stream.set_nonblocking(false);
                let _ = stream.set_read_timeout(Some(LOOPBACK_READ_TIMEOUT));
                let _ = stream.set_write_timeout(Some(LOOPBACK_READ_TIMEOUT));

                let mut buf = [0u8; 4096];
                let mut raw = Vec::new();
                loop {
                    match stream.read(&mut buf) {
                        Ok(0) => break,
                        Ok(n) => {
                            let allowed = MAX_CALLBACK_REQ_BYTES.saturating_sub(raw.len());
                            if allowed == 0 {
                                break;
                            }
                            raw.extend_from_slice(&buf[..n.min(allowed)]);
                            if raw.windows(4).any(|w| w == b"\r\n\r\n")
                                || raw.len() >= MAX_CALLBACK_REQ_BYTES
                            {
                                break;
                            }
                        }
                        Err(err)
                            if err.kind() == ErrorKind::WouldBlock
                                || err.kind() == ErrorKind::TimedOut =>
                        {
                            break;
                        }
                        Err(_) => break,
                    }
                }

                let request_text = String::from_utf8_lossy(&raw);
                match parse_loopback_request(&request_text, &expected_state) {
                    Ok(CallbackOutcome::Ignore) => {
                        write_http_response(&mut stream, "404 Not Found", "Not found");
                    }
                    Ok(CallbackOutcome::Code(code)) => {
                        write_http_response(&mut stream, "200 OK", CALLBACK_SUCCESS_HTML);
                        return Ok(code);
                    }
                    Err(err_msg) => {
                        write_http_response(&mut stream, "400 Bad Request", CALLBACK_ERROR_HTML);
                        return Err(err_msg);
                    }
                }
            }
            Err(err) if err.kind() == ErrorKind::WouldBlock => {
                if Instant::now() >= deadline {
                    return Err(
                        "Sign-in timed out after 3 minutes. Please try connecting again."
                            .to_string(),
                    );
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(err) => {
                return Err(format!("OAuth callback listener failed: {err}"));
            }
        }
    }
}

async fn post_token_request(
    provider: CloudProvider,
    form_params: Vec<(&str, String)>,
) -> Result<OAuthTokenResponse, String> {
    let token_url = match provider {
        CloudProvider::Google => GOOGLE_TOKEN_URL,
        CloudProvider::Outlook => OUTLOOK_TOKEN_URL,
    };
    let client = cloud_http_client()?;
    let response = client
        .post(token_url)
        .form(&form_params)
        .send()
        .await
        .map_err(|e| {
            format!(
                "Failed to contact {} sign-in server: {e}",
                provider.display_name()
            )
        })?;

    let status = response.status();
    let body = read_bounded_body(response, MAX_TOKEN_BODY_BYTES).await?;

    if !status.is_success() {
        if let Ok(err_payload) = serde_json::from_slice::<OAuthErrorResponse>(&body) {
            let reason = err_payload
                .error_description
                .or(err_payload.error)
                .unwrap_or_else(|| format!("HTTP {}", status.as_u16()));
            let clean_reason: String = reason
                .chars()
                .filter(|c| !c.is_control())
                .take(180)
                .collect();
            return Err(format!(
                "{} sign-in failed: {clean_reason}",
                provider.display_name()
            ));
        }
        return Err(format!(
            "{} token endpoint returned HTTP {}.",
            provider.display_name(),
            status.as_u16()
        ));
    }

    serde_json::from_slice::<OAuthTokenResponse>(&body).map_err(|e| {
        format!(
            "Failed to parse {} token response: {e}",
            provider.display_name()
        )
    })
}

pub async fn run_oauth_pkce_flow(
    app: &AppHandle,
    provider: CloudProvider,
    client_id: &str,
    include_mail: bool,
) -> Result<StoredOAuthToken, String> {
    let resolved_client_id = resolve_client_id(provider, client_id)?;
    let (code_verifier, code_challenge) = generate_pkce_pair();
    let state = generate_state_nonce();

    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to start local OAuth callback listener: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to resolve local OAuth callback port: {e}"))?
        .port();
    let redirect_uri = format!("http://127.0.0.1:{port}/callback");

    let auth_url = build_authorization_url(
        provider,
        &resolved_client_id,
        &redirect_uri,
        &code_challenge,
        &state,
        include_mail,
    )?;

    app.opener()
        .open_url(&auth_url, None::<&str>)
        .map_err(|e| format!("Failed to open browser for sign-in: {e}"))?;

    let expected_state = state.clone();
    let auth_code = tauri::async_runtime::spawn_blocking(move || {
        wait_for_oauth_callback(listener, expected_state)
    })
    .await
    .map_err(|e| format!("OAuth callback task failed unexpectedly: {e}"))??;

    let mut form_params = vec![
        ("grant_type", "authorization_code".to_string()),
        ("client_id", resolved_client_id),
        ("code", auth_code),
        ("redirect_uri", redirect_uri),
        ("code_verifier", code_verifier),
    ];

    match provider {
        CloudProvider::Google => {
            if let Some(secret) = option_env!("GOOGLE_OAUTH_CLIENT_SECRET") {
                let trimmed = secret.trim();
                if !trimmed.is_empty() {
                    form_params.push(("client_secret", trimmed.to_string()));
                }
            }
        }
        CloudProvider::Outlook => {
            form_params.push(("scope", provider_scopes(provider, include_mail).to_string()));
        }
    }

    let exchanged = post_token_request(provider, form_params).await?;
    let expires_in = exchanged.expires_in.unwrap_or(3600).max(60);

    Ok(StoredOAuthToken {
        access_token: exchanged.access_token,
        refresh_token: exchanged.refresh_token,
        expires_at_epoch: Utc::now().timestamp() + expires_in,
        account_email: None,
        include_mail,
        last_synced_at: None,
    })
}

pub async fn ensure_fresh_token(
    app_data_dir: &Path,
    provider: CloudProvider,
    client_id: &str,
) -> Result<StoredOAuthToken, String> {
    let mut token = keyring::load_token(app_data_dir, provider)?
        .ok_or_else(|| format!("{} account is not connected.", provider.display_name()))?;

    let now = Utc::now().timestamp();
    if now + TOKEN_REFRESH_LEAD_SECS < token.expires_at_epoch {
        return Ok(token);
    }

    let refresh_token = token.refresh_token.clone().ok_or_else(|| {
        format!(
            "{} session expired. Please reconnect your account in Settings.",
            provider.display_name()
        )
    })?;

    let resolved_client_id = resolve_client_id(provider, client_id)?;
    let mut form_params = vec![
        ("grant_type", "refresh_token".to_string()),
        ("client_id", resolved_client_id),
        ("refresh_token", refresh_token),
    ];

    match provider {
        CloudProvider::Google => {
            if let Some(secret) = option_env!("GOOGLE_OAUTH_CLIENT_SECRET") {
                let trimmed = secret.trim();
                if !trimmed.is_empty() {
                    form_params.push(("client_secret", trimmed.to_string()));
                }
            }
        }
        CloudProvider::Outlook => {
            form_params.push((
                "scope",
                provider_scopes(provider, token.include_mail).to_string(),
            ));
        }
    }

    let refreshed = post_token_request(provider, form_params).await?;
    let expires_in = refreshed.expires_in.unwrap_or(3600).max(60);
    token.access_token = refreshed.access_token;
    if refreshed.refresh_token.is_some() {
        token.refresh_token = refreshed.refresh_token;
    }
    token.expires_at_epoch = Utc::now().timestamp() + expires_in;

    keyring::save_token(app_data_dir, provider, &token)?;
    Ok(token)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_pair_is_valid_s256_and_high_entropy() {
        let (verifier, challenge) = generate_pkce_pair();
        assert!((43..=128).contains(&verifier.len()));
        assert_eq!(challenge.len(), 43);
        assert!(!verifier.contains('='));
        assert!(!challenge.contains('='));

        let expected_digest = Sha256::digest(verifier.as_bytes());
        assert_eq!(challenge, URL_SAFE_NO_PAD.encode(expected_digest));

        let (verifier2, _) = generate_pkce_pair();
        assert_ne!(verifier, verifier2);
    }

    #[test]
    fn state_nonce_is_64_lowercase_hex_chars_and_unique() {
        let state_a = generate_state_nonce();
        let state_b = generate_state_nonce();
        assert_eq!(state_a.len(), 64);
        assert!(state_a
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)));
        assert_ne!(state_a, state_b);
    }

    #[test]
    fn callback_parser_validates_state_and_handles_errors() -> Result<(), String> {
        let expected_state = "0123456789abcdef0123456789abcdef";

        // Valid callback extracts code
        let req = format!(
            "GET /callback?code=auth_code_123&state={expected_state} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"
        );
        assert_eq!(
            parse_loopback_request(&req, expected_state)?,
            CallbackOutcome::Code("auth_code_123".to_string())
        );

        // Empty speculative TCP preconnects are ignored safely
        assert_eq!(
            parse_loopback_request("", expected_state)?,
            CallbackOutcome::Ignore
        );

        // Favicon request is ignored so listener stays open for real callback
        let favicon = "GET /favicon.ico HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert_eq!(
            parse_loopback_request(favicon, expected_state)?,
            CallbackOutcome::Ignore
        );

        // Mismatched state is rejected (CSRF protection)
        let bad_state = "GET /callback?code=auth_code_123&state=wrong_state HTTP/1.1\r\n\r\n";
        assert!(parse_loopback_request(bad_state, expected_state).is_err());

        // Provider error param is rejected cleanly
        let denied = "GET /callback?error=access_denied HTTP/1.1\r\n\r\n";
        assert!(parse_loopback_request(denied, expected_state).is_err());

        Ok(())
    }
}
