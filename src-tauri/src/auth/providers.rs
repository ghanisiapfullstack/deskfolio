use crate::auth::{cloud_http_client, read_bounded_body, StoredOAuthToken};
use crate::db::queries::{ExternalScheduleInput, MailPreview};
use chrono::{DateTime, Duration, Local, LocalResult, NaiveDate, NaiveTime, TimeZone, Utc};
use serde::Deserialize;

const GOOGLE_CALENDAR_EVENTS_URL: &str =
    "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const GOOGLE_GMAIL_PROFILE_URL: &str = "https://gmail.googleapis.com/gmail/v1/users/me/profile";
const GOOGLE_GMAIL_MESSAGES_URL: &str = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

const GRAPH_ME_URL: &str = "https://graph.microsoft.com/v1.0/me";
const GRAPH_CALENDAR_VIEW_URL: &str = "https://graph.microsoft.com/v1.0/me/calendarView";
const GRAPH_INBOX_MESSAGES_URL: &str =
    "https://graph.microsoft.com/v1.0/me/mailFolders/Inbox/messages";

const MAX_API_BODY_BYTES: usize = 1024 * 1024;
const MAX_INBOX_MESSAGES: usize = 8;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleCalendarResponse {
    summary: Option<String>,
    #[serde(default)]
    items: Vec<GoogleCalendarEvent>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleCalendarEvent {
    id: Option<String>,
    summary: Option<String>,
    status: Option<String>,
    start: Option<GoogleEventTime>,
    end: Option<GoogleEventTime>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GoogleEventTime {
    date_time: Option<String>,
    date: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GmailProfileResponse {
    email_address: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GmailListResponse {
    #[serde(default)]
    messages: Vec<GmailMessageRef>,
}

#[derive(Debug, Deserialize)]
struct GmailMessageRef {
    id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GmailMessageMetadata {
    id: Option<String>,
    snippet: Option<String>,
    internal_date: Option<String>,
    #[serde(default)]
    label_ids: Vec<String>,
    payload: Option<GmailMessagePayload>,
}

#[derive(Debug, Deserialize)]
struct GmailMessagePayload {
    #[serde(default)]
    headers: Vec<GmailHeader>,
}

#[derive(Debug, Deserialize)]
struct GmailHeader {
    name: String,
    value: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphMeResponse {
    mail: Option<String>,
    user_principal_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GraphCalendarResponse {
    #[serde(default)]
    value: Vec<GraphCalendarEvent>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphCalendarEvent {
    id: Option<String>,
    subject: Option<String>,
    is_all_day: Option<bool>,
    is_cancelled: Option<bool>,
    start: Option<GraphDateTime>,
    end: Option<GraphDateTime>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphDateTime {
    date_time: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GraphMessagesResponse {
    #[serde(default)]
    value: Vec<GraphMessage>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphMessage {
    id: Option<String>,
    subject: Option<String>,
    body_preview: Option<String>,
    from: Option<GraphRecipient>,
    received_date_time: Option<String>,
    is_read: Option<bool>,
    web_link: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct GraphRecipient {
    email_address: Option<GraphEmailAddress>,
}

#[derive(Debug, Deserialize)]
struct GraphEmailAddress {
    name: Option<String>,
    address: Option<String>,
}

pub fn sanitize_plain_text(raw: &str, max_chars: usize) -> String {
    let mut out = String::new();
    let mut prev_space = true;
    for ch in raw.chars() {
        let mapped = match ch {
            '\r' | '\n' | '\t' => Some(' '),
            c if c.is_control() => None,
            c => Some(c),
        };
        if let Some(c) = mapped {
            if c.is_whitespace() {
                if !prev_space {
                    out.push(' ');
                    prev_space = true;
                }
            } else {
                out.push(c);
                prev_space = false;
            }
        }
    }
    out.trim().chars().take(max_chars).collect()
}

pub fn sanitize_https_link(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty()
        || !trimmed.starts_with("https://")
        || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
    {
        return None;
    }
    let after_scheme = &trimmed[8..];
    let host = after_scheme
        .split(['/', '?', '#'])
        .next()
        .unwrap_or_default();
    if host.is_empty() || host.starts_with('.') {
        return None;
    }
    Some(trimmed.chars().take(512).collect())
}

pub fn extract_hhmm_from_iso(iso: &str) -> String {
    let trimmed = iso.trim();
    if trimmed.is_empty() {
        return String::new();
    }

    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return dt.with_timezone(&Local).format("%H:%M").to_string();
    }

    // Handle date-only all-day values like "2026-12-21"
    if trimmed.len() == 10 && !trimmed.contains('T') {
        let bytes = trimmed.as_bytes();
        if bytes[4] == b'-' && bytes[7] == b'-' {
            return "00:00".to_string();
        }
    }

    // Handle naive ISO timestamps like "2026-12-21T14:30:00.0000000"
    if let Some((_, time_part)) = trimmed.split_once('T') {
        if time_part.len() >= 5 {
            let candidate = &time_part[..5];
            let bytes = candidate.as_bytes();
            if bytes[0].is_ascii_digit()
                && bytes[1].is_ascii_digit()
                && bytes[2] == b':'
                && bytes[3].is_ascii_digit()
                && bytes[4].is_ascii_digit()
            {
                return candidate.to_string();
            }
        }
    }

    String::new()
}

fn extract_hhmm_from_graph_utc(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.ends_with('Z') || trimmed.contains('+') {
        return extract_hhmm_from_iso(trimmed);
    }
    // Graph returns naive UTC datetimes when Prefer: outlook.timezone="UTC" is sent.
    let with_z = format!("{trimmed}Z");
    if let Ok(dt) = DateTime::parse_from_rfc3339(&with_z) {
        return dt.with_timezone(&Local).format("%H:%M").to_string();
    }
    extract_hhmm_from_iso(trimmed)
}

pub fn extract_date_ymd_from_iso(iso: &str) -> String {
    let trimmed = iso.trim();
    if trimmed.is_empty() {
        return String::new();
    }

    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return dt.with_timezone(&Local).format("%Y-%m-%d").to_string();
    }

    if trimmed.len() >= 10
        && trimmed.is_char_boundary(10)
        && NaiveDate::parse_from_str(&trimmed[..10], "%Y-%m-%d").is_ok()
    {
        return trimmed[..10].to_string();
    }

    String::new()
}

fn extract_date_ymd_from_graph_utc(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.ends_with('Z') || trimmed.contains('+') {
        return extract_date_ymd_from_iso(trimmed);
    }
    // Graph returns naive UTC datetimes when Prefer: outlook.timezone="UTC" is sent.
    let with_z = format!("{trimmed}Z");
    if let Ok(dt) = DateTime::parse_from_rfc3339(&with_z) {
        return dt.with_timezone(&Local).format("%Y-%m-%d").to_string();
    }
    extract_date_ymd_from_iso(trimmed)
}

fn format_received_timestamp(dt: DateTime<Local>) -> String {
    let today = Local::now().date_naive();
    if dt.date_naive() == today {
        dt.format("%H:%M").to_string()
    } else {
        dt.format("%b %d").to_string()
    }
}

fn format_received_iso(iso: Option<&str>) -> String {
    let Some(raw) = iso else {
        return String::new();
    };
    let trimmed = raw.trim();
    if let Ok(dt) = DateTime::parse_from_rfc3339(trimmed) {
        return format_received_timestamp(dt.with_timezone(&Local));
    }
    sanitize_plain_text(trimmed, 32)
}

fn format_received_epoch_ms(raw_ms: Option<&str>, fallback_date: Option<&str>) -> String {
    if let Some(ms_str) = raw_ms {
        if let Ok(ms) = ms_str.trim().parse::<i64>() {
            if let Some(utc_dt) = DateTime::<Utc>::from_timestamp_millis(ms) {
                return format_received_timestamp(utc_dt.with_timezone(&Local));
            }
        }
    }
    sanitize_plain_text(fallback_date.unwrap_or_default(), 32)
}

fn clean_sender_header(raw_from: &str) -> String {
    let cleaned = sanitize_plain_text(raw_from, 160);
    if let Some((display_part, _addr_part)) = cleaned.split_once('<') {
        let trimmed = display_part.trim().trim_matches('"').trim();
        if !trimmed.is_empty() {
            return trimmed.chars().take(120).collect();
        }
    }
    cleaned
        .trim_matches(|c| c == '<' || c == '>' || c == '"')
        .chars()
        .take(120)
        .collect()
}

fn calendar_window_rfc3339_bounds() -> (String, String) {
    let today = Local::now().date_naive();
    let start_day = today - Duration::days(7);
    let end_day = today + Duration::days(38);
    let start_naive = NaiveTime::from_hms_opt(0, 0, 0).map(|t| start_day.and_time(t));
    let end_naive = NaiveTime::from_hms_opt(23, 59, 59).map(|t| end_day.and_time(t));

    let start_dt = start_naive
        .and_then(|ndt| match Local.from_local_datetime(&ndt) {
            LocalResult::Single(dt) => Some(dt),
            LocalResult::Ambiguous(earliest, _) => Some(earliest),
            LocalResult::None => None,
        })
        .unwrap_or_else(Local::now);

    let end_dt = end_naive
        .and_then(|ndt| match Local.from_local_datetime(&ndt) {
            LocalResult::Single(dt) => Some(dt),
            LocalResult::Ambiguous(_, latest) => Some(latest),
            LocalResult::None => None,
        })
        .unwrap_or_else(Local::now);

    (start_dt.to_rfc3339(), end_dt.to_rfc3339())
}

async fn get_authorized_json<T: for<'de> Deserialize<'de>>(
    url: &str,
    access_token: &str,
    query: &[(&str, String)],
    extra_header: Option<(&str, &str)>,
    context: &str,
) -> Result<T, String> {
    let client = cloud_http_client()?;
    let mut req = client.get(url).bearer_auth(access_token);
    if !query.is_empty() {
        req = req.query(query);
    }
    if let Some((header_name, header_val)) = extra_header {
        req = req.header(header_name, header_val);
    }

    let response = req
        .send()
        .await
        .map_err(|e| format!("Failed to fetch {context}: {e}"))?;
    let status = response.status();
    if status.as_u16() == 401 || status.as_u16() == 403 {
        return Err(format!(
            "Authorization rejected while fetching {context} (HTTP {}). Please reconnect your account.",
            status.as_u16()
        ));
    }
    if !status.is_success() {
        return Err(format!(
            "Remote service returned HTTP {} while fetching {context}.",
            status.as_u16()
        ));
    }

    let body = read_bounded_body(response, MAX_API_BODY_BYTES).await?;
    serde_json::from_slice::<T>(&body)
        .map_err(|e| format!("Failed to parse {context} payload: {e}"))
}

pub async fn sync_google(
    token: &StoredOAuthToken,
) -> Result<(Option<String>, Vec<ExternalScheduleInput>, Vec<MailPreview>), String> {
    let (time_min, time_max) = calendar_window_rfc3339_bounds();
    let cal_query = vec![
        ("timeMin", time_min),
        ("timeMax", time_max),
        ("singleEvents", "true".to_string()),
        ("orderBy", "startTime".to_string()),
        ("maxResults", "100".to_string()),
    ];

    let cal_resp: GoogleCalendarResponse = get_authorized_json(
        GOOGLE_CALENDAR_EVENTS_URL,
        &token.access_token,
        &cal_query,
        None,
        "Google Calendar events",
    )
    .await?;

    let mut account_email = cal_resp
        .summary
        .filter(|s| s.contains('@'))
        .map(|s| sanitize_plain_text(&s, 120))
        .filter(|s| !s.is_empty());

    let mut schedules = Vec::new();
    for event in cal_resp.items {
        if event
            .status
            .as_deref()
            .is_some_and(|s| s.eq_ignore_ascii_case("cancelled"))
        {
            continue;
        }
        let title = sanitize_plain_text(event.summary.as_deref().unwrap_or("Untitled Event"), 200);
        let is_all_day = event
            .start
            .as_ref()
            .is_some_and(|t| t.date_time.is_none() && t.date.is_some());
        let start_raw = event
            .start
            .as_ref()
            .and_then(|t| t.date_time.as_deref().or(t.date.as_deref()))
            .unwrap_or_default();
        let event_date = extract_date_ymd_from_iso(start_raw);
        if event_date.is_empty() {
            continue;
        }
        let start_time = if is_all_day {
            "All day".to_string()
        } else {
            extract_hhmm_from_iso(start_raw)
        };
        if start_time.is_empty() {
            continue;
        }

        let end_time = if is_all_day {
            None
        } else {
            event
                .end
                .as_ref()
                .and_then(|t| t.date_time.as_deref())
                .map(extract_hhmm_from_iso)
                .filter(|s| !s.is_empty())
        };

        let ext_id = event
            .id
            .as_deref()
            .map(|id| sanitize_plain_text(id, 140))
            .unwrap_or_default();

        schedules.push(ExternalScheduleInput {
            external_id: ext_id,
            title,
            event_date,
            start_time,
            end_time,
        });
    }

    let mut mails = Vec::new();
    if token.include_mail {
        if let Ok(profile) = get_authorized_json::<GmailProfileResponse>(
            GOOGLE_GMAIL_PROFILE_URL,
            &token.access_token,
            &[],
            None,
            "Gmail profile",
        )
        .await
        {
            if let Some(email) = profile
                .email_address
                .map(|e| sanitize_plain_text(&e, 120))
                .filter(|e| !e.is_empty())
            {
                account_email = Some(email);
            }
        }

        let list_query = vec![
            ("labelIds", "INBOX".to_string()),
            ("maxResults", MAX_INBOX_MESSAGES.to_string()),
        ];
        let list_resp: GmailListResponse = get_authorized_json(
            GOOGLE_GMAIL_MESSAGES_URL,
            &token.access_token,
            &list_query,
            None,
            "Gmail inbox list",
        )
        .await?;

        let meta_query = vec![
            ("format", "metadata".to_string()),
            ("metadataHeaders", "From".to_string()),
            ("metadataHeaders", "Subject".to_string()),
            ("metadataHeaders", "Date".to_string()),
        ];

        for msg_ref in list_resp.messages.into_iter().take(MAX_INBOX_MESSAGES) {
            let safe_id: String = msg_ref
                .id
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
                .take(100)
                .collect();
            if safe_id.is_empty() {
                continue;
            }
            let detail_url = format!("{GOOGLE_GMAIL_MESSAGES_URL}/{safe_id}");
            let Ok(meta) = get_authorized_json::<GmailMessageMetadata>(
                &detail_url,
                &token.access_token,
                &meta_query,
                None,
                "Gmail message metadata",
            )
            .await
            else {
                continue;
            };

            let mut sender_raw = String::new();
            let mut subject_raw = String::new();
            let mut date_raw = String::new();

            if let Some(payload) = meta.payload {
                for header in payload.headers {
                    if header.name.eq_ignore_ascii_case("from") {
                        sender_raw = header.value;
                    } else if header.name.eq_ignore_ascii_case("subject") {
                        subject_raw = header.value;
                    } else if header.name.eq_ignore_ascii_case("date") {
                        date_raw = header.value;
                    }
                }
            }

            let sender = {
                let cleaned = clean_sender_header(&sender_raw);
                if cleaned.is_empty() {
                    "Unknown Sender".to_string()
                } else {
                    cleaned
                }
            };
            let subject = {
                let cleaned = sanitize_plain_text(&subject_raw, 200);
                if cleaned.is_empty() {
                    "(No subject)".to_string()
                } else {
                    cleaned
                }
            };
            let snippet = sanitize_plain_text(meta.snippet.as_deref().unwrap_or_default(), 280);
            let received_at =
                format_received_epoch_ms(meta.internal_date.as_deref(), Some(&date_raw));
            let is_unread = meta.label_ids.iter().any(|lbl| lbl == "UNREAD");
            let msg_id = meta.id.unwrap_or(safe_id.clone());
            let web_link = sanitize_https_link(Some(&format!(
                "https://mail.google.com/mail/u/0/#inbox/{safe_id}"
            )));

            mails.push(MailPreview {
                id: format!("google:{msg_id}"),
                provider: "google".to_string(),
                sender,
                subject,
                snippet,
                received_at,
                is_unread,
                web_link,
            });
        }
    }

    Ok((account_email, schedules, mails))
}

pub async fn sync_outlook(
    token: &StoredOAuthToken,
) -> Result<(Option<String>, Vec<ExternalScheduleInput>, Vec<MailPreview>), String> {
    let me_query = vec![("$select", "mail,userPrincipalName".to_string())];
    let me_resp: GraphMeResponse = get_authorized_json(
        GRAPH_ME_URL,
        &token.access_token,
        &me_query,
        None,
        "Microsoft account profile",
    )
    .await?;

    let account_email = me_resp
        .mail
        .or(me_resp.user_principal_name)
        .map(|s| sanitize_plain_text(&s, 120))
        .filter(|s| !s.is_empty());

    let (start_dt, end_dt) = calendar_window_rfc3339_bounds();
    let cal_query = vec![
        ("startDateTime", start_dt),
        ("endDateTime", end_dt),
        ("$top", "100".to_string()),
        ("$orderby", "start/dateTime".to_string()),
        (
            "$select",
            "id,subject,isAllDay,isCancelled,start,end".to_string(),
        ),
    ];

    let cal_resp: GraphCalendarResponse = get_authorized_json(
        GRAPH_CALENDAR_VIEW_URL,
        &token.access_token,
        &cal_query,
        Some(("Prefer", "outlook.timezone=\"UTC\"")),
        "Outlook calendar events",
    )
    .await?;

    let mut schedules = Vec::new();
    for event in cal_resp.value {
        if event.is_cancelled.unwrap_or(false) {
            continue;
        }
        let title = sanitize_plain_text(event.subject.as_deref().unwrap_or("Untitled Event"), 200);
        let is_all_day = event.is_all_day.unwrap_or(false);
        let start_raw = event
            .start
            .as_ref()
            .and_then(|s| s.date_time.as_deref())
            .map(str::trim)
            .unwrap_or_default();
        let event_date = if is_all_day {
            if start_raw.len() >= 10
                && start_raw.is_char_boundary(10)
                && NaiveDate::parse_from_str(&start_raw[..10], "%Y-%m-%d").is_ok()
            {
                start_raw[..10].to_string()
            } else {
                extract_date_ymd_from_graph_utc(start_raw)
            }
        } else {
            extract_date_ymd_from_graph_utc(start_raw)
        };
        if event_date.is_empty() {
            continue;
        }
        let start_time = if is_all_day {
            "All day".to_string()
        } else {
            extract_hhmm_from_graph_utc(start_raw)
        };
        if start_time.is_empty() {
            continue;
        }
        let end_time = if is_all_day {
            None
        } else {
            event
                .end
                .as_ref()
                .and_then(|e| e.date_time.as_deref())
                .map(extract_hhmm_from_graph_utc)
                .filter(|s| !s.is_empty())
        };

        let ext_id = event
            .id
            .as_deref()
            .map(|id| sanitize_plain_text(id, 140))
            .unwrap_or_default();

        schedules.push(ExternalScheduleInput {
            external_id: ext_id,
            title,
            event_date,
            start_time,
            end_time,
        });
    }

    let mut mails = Vec::new();
    if token.include_mail {
        let mail_query = vec![
            ("$top", MAX_INBOX_MESSAGES.to_string()),
            ("$orderby", "receivedDateTime desc".to_string()),
            (
                "$select",
                "id,subject,bodyPreview,from,receivedDateTime,isRead,webLink".to_string(),
            ),
        ];
        let mail_resp: GraphMessagesResponse = get_authorized_json(
            GRAPH_INBOX_MESSAGES_URL,
            &token.access_token,
            &mail_query,
            None,
            "Outlook inbox messages",
        )
        .await?;

        for msg in mail_resp.value.into_iter().take(MAX_INBOX_MESSAGES) {
            let sender = msg
                .from
                .and_then(|r| r.email_address)
                .and_then(|ea| ea.name.filter(|n| !n.trim().is_empty()).or(ea.address))
                .map(|s| sanitize_plain_text(&s, 120))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Unknown Sender".to_string());

            let subject = {
                let s = sanitize_plain_text(msg.subject.as_deref().unwrap_or_default(), 200);
                if s.is_empty() {
                    "(No subject)".to_string()
                } else {
                    s
                }
            };
            let snippet = sanitize_plain_text(msg.body_preview.as_deref().unwrap_or_default(), 280);
            let received_at = format_received_iso(msg.received_date_time.as_deref());
            let is_unread = !msg.is_read.unwrap_or(false);
            let web_link = sanitize_https_link(msg.web_link.as_deref());
            let raw_id = sanitize_plain_text(msg.id.as_deref().unwrap_or_default(), 100);

            mails.push(MailPreview {
                id: format!("outlook:{raw_id}"),
                provider: "outlook".to_string(),
                sender,
                subject,
                snippet,
                received_at,
                is_unread,
                web_link,
            });
        }
    }

    Ok((account_email, schedules, mails))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_hhmm_handles_rfc3339_naive_date_only_and_invalid() {
        // RFC3339 parses and returns HH:MM format in local timezone
        let parsed_rfc = extract_hhmm_from_iso("2026-12-21T09:30:00+00:00");
        assert_eq!(parsed_rfc.len(), 5);
        assert_eq!(&parsed_rfc[2..3], ":");

        // Naive ISO datetime keeps exact HH:MM
        assert_eq!(
            extract_hhmm_from_iso("2026-12-21T14:45:00.0000000"),
            "14:45"
        );

        // All-day date maps cleanly to 00:00
        assert_eq!(extract_hhmm_from_iso("2026-12-21"), "00:00");

        // Blank or invalid returns empty string
        assert_eq!(extract_hhmm_from_iso(""), "");
        assert_eq!(extract_hhmm_from_iso("not-a-timestamp"), "");
    }

    #[test]
    fn sanitizes_plain_text_sender_and_https_links() {
        assert_eq!(
            sanitize_plain_text("  Hello\r\n\tWorld\x07!  ", 50),
            "Hello World!"
        );
        assert_eq!(
            clean_sender_header("\"Dr. Nadia Hartono\" <nadia@example.edu>"),
            "Dr. Nadia Hartono"
        );
        assert_eq!(
            clean_sender_header("<alerts@example.com>"),
            "alerts@example.com"
        );

        assert_eq!(
            sanitize_https_link(Some("https://outlook.live.com/mail/0/id/abc")),
            Some("https://outlook.live.com/mail/0/id/abc".to_string())
        );
        assert_eq!(
            sanitize_https_link(Some("http://insecure.example.com")),
            None
        );
        assert_eq!(sanitize_https_link(Some("javascript:alert(1)")), None);
        assert_eq!(sanitize_https_link(Some("https://")), None);
    }

    #[test]
    fn extract_date_ymd_handles_rfc3339_date_only_naive_and_invalid() {
        let parsed_rfc = extract_date_ymd_from_iso("2026-12-21T12:00:00+00:00");
        assert_eq!(parsed_rfc.len(), 10);
        assert!(NaiveDate::parse_from_str(&parsed_rfc, "%Y-%m-%d").is_ok());

        assert_eq!(extract_date_ymd_from_iso("2026-12-21"), "2026-12-21");
        assert_eq!(
            extract_date_ymd_from_iso("  2026-07-04T14:30:00.0000000  "),
            "2026-07-04"
        );
        assert_eq!(extract_date_ymd_from_iso(""), "");
        assert_eq!(extract_date_ymd_from_iso("2026-02-30"), "");
        assert_eq!(extract_date_ymd_from_iso("not-a-date"), "");
    }
}
