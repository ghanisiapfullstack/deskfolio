use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::Duration;

const LRCLIB_ENDPOINT: &str = "https://lrclib.net/api/get";
const LYRICS_USER_AGENT: &str = "WallpaperDashboard/0.1.0";
const LYRICS_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_LYRICS_BODY_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncedLyricLine {
    pub time_sec: f64,
    pub text: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibResponse {
    synced_lyrics: Option<String>,
}

fn lyrics_http_client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();
    let cached = CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(LYRICS_TIMEOUT)
            .user_agent(LYRICS_USER_AGENT)
            .build()
            .map_err(|e| format!("Failed to initialize lyrics HTTP client: {e}"))
    });
    match cached {
        Ok(client) => Ok(client),
        Err(err) => Err(err.clone()),
    }
}

fn parse_lrc_timestamp(tag: &str) -> Option<f64> {
    let (mins_str, rest) = tag.split_once(':')?;
    if mins_str.is_empty() || !mins_str.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }

    let mins: u64 = mins_str.parse().ok()?;
    let (secs_str, frac_opt) = match rest.split_once('.') {
        Some((s, f)) => (s, Some(f)),
        None => (rest, None),
    };

    if secs_str.is_empty() || !secs_str.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let secs: u64 = secs_str.parse().ok()?;
    if secs >= 60 {
        return None;
    }

    let frac_sec = match frac_opt {
        Some(frac_str) => {
            if frac_str.is_empty()
                || frac_str.len() > 6
                || !frac_str.bytes().all(|b| b.is_ascii_digit())
            {
                return None;
            }
            let frac_val: u64 = frac_str.parse().ok()?;
            let divisor = 10_f64.powi(i32::try_from(frac_str.len()).ok()?);
            frac_val as f64 / divisor
        }
        None => 0.0,
    };

    let total = (mins as f64) * 60.0 + (secs as f64) + frac_sec;
    if total.is_finite() {
        Some(total)
    } else {
        None
    }
}

pub fn parse_lrc(raw: &str) -> Vec<SyncedLyricLine> {
    let mut lines = Vec::new();

    for raw_line in raw.lines() {
        let mut cursor = raw_line.trim_start_matches('\u{feff}').trim();
        if cursor.is_empty() {
            continue;
        }

        let mut timestamps = Vec::new();
        while let Some(after_open) = cursor.strip_prefix('[') {
            let Some(close_idx) = after_open.find(']') else {
                break;
            };
            let tag = &after_open[..close_idx];
            if let Some(time_sec) = parse_lrc_timestamp(tag) {
                timestamps.push(time_sec);
                cursor = after_open[close_idx + 1..].trim_start();
            } else {
                // Skip metadata tags like [ar:], [ti:], [offset:] cleanly.
                timestamps.clear();
                cursor = "";
                break;
            }
        }

        if timestamps.is_empty() {
            continue;
        }

        let text = cursor.trim();
        if text.is_empty() {
            continue;
        }

        for time_sec in timestamps {
            lines.push(SyncedLyricLine {
                time_sec,
                text: text.to_string(),
            });
        }
    }

    lines.sort_by(|a, b| a.time_sec.total_cmp(&b.time_sec));
    lines
}

pub async fn fetch_synced_lyrics(
    title: &str,
    artist: &str,
    duration_sec: f64,
) -> Result<Vec<SyncedLyricLine>, String> {
    let clean_title = title.trim();
    if clean_title.is_empty() {
        return Ok(Vec::new());
    }
    let clean_artist = artist.trim();

    let client = lyrics_http_client()?;
    let mut query: Vec<(&str, String)> = vec![
        ("track_name", clean_title.to_string()),
        ("artist_name", clean_artist.to_string()),
    ];
    if duration_sec.is_finite() && duration_sec > 0.0 {
        query.push(("duration", (duration_sec.round() as u64).to_string()));
    }

    let mut response = client
        .get(LRCLIB_ENDPOINT)
        .query(&query)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch synced lyrics: {e}"))?;

    let status = response.status();
    if status == StatusCode::NOT_FOUND
        || (status == StatusCode::BAD_REQUEST && clean_artist.is_empty())
    {
        return Ok(Vec::new());
    }
    if !status.is_success() {
        return Err(format!(
            "Lyrics provider returned HTTP {}.",
            status.as_u16()
        ));
    }

    if let Some(content_len) = response.content_length() {
        if content_len > MAX_LYRICS_BODY_BYTES as u64 {
            return Err("Lyrics response exceeded the 256 KB size limit.".to_string());
        }
    }

    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read lyrics response body: {e}"))?
    {
        if body.len().saturating_add(chunk.len()) > MAX_LYRICS_BODY_BYTES {
            return Err("Lyrics response exceeded the 256 KB size limit.".to_string());
        }
        body.extend_from_slice(&chunk);
    }

    let payload: LrcLibResponse = serde_json::from_slice(&body)
        .map_err(|e| format!("Failed to parse lyrics provider payload: {e}"))?;

    match payload.synced_lyrics {
        Some(raw_lrc) => Ok(parse_lrc(&raw_lrc)),
        None => Ok(Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_standard_and_millisecond_lrc_timestamps() {
        let raw = "\
[ar:M83]
[ti:Midnight City]
[offset:0]
[00:12.50] Waiting in a car
[00:16.125] Waiting for a ride in the dark
[01:02] The night city grows
[01:05.00]
";

        let parsed = parse_lrc(raw);
        assert_eq!(parsed.len(), 3);
        assert_eq!(parsed[0].text, "Waiting in a car");
        assert!((parsed[0].time_sec - 12.5).abs() < 1e-6);
        assert_eq!(parsed[1].text, "Waiting for a ride in the dark");
        assert!((parsed[1].time_sec - 16.125).abs() < 1e-6);
        assert_eq!(parsed[2].text, "The night city grows");
        assert!((parsed[2].time_sec - 62.0).abs() < 1e-6);
    }

    #[test]
    fn expands_multi_timestamp_lines_and_sorts_chronologically() {
        let raw = "\
[00:30.00][01:15.25] Chorus line
[00:10.00] Intro line
[00:45.50] Verse two
";

        let parsed = parse_lrc(raw);
        assert_eq!(parsed.len(), 4);
        assert_eq!(parsed[0].text, "Intro line");
        assert!((parsed[0].time_sec - 10.0).abs() < 1e-6);
        assert_eq!(parsed[1].text, "Chorus line");
        assert!((parsed[1].time_sec - 30.0).abs() < 1e-6);
        assert_eq!(parsed[2].text, "Verse two");
        assert!((parsed[2].time_sec - 45.5).abs() < 1e-6);
        assert_eq!(parsed[3].text, "Chorus line");
        assert!((parsed[3].time_sec - 75.25).abs() < 1e-6);
    }

    #[test]
    fn skips_empty_and_metadata_only_inputs() {
        assert!(parse_lrc("").is_empty());
        assert!(parse_lrc("   \n\n").is_empty());
        assert!(parse_lrc("[ar:Artist]\n[ti:Song]\n[al:Album]\n[00:10.00]   ").is_empty());
    }
}
