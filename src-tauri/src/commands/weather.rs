use reqwest::Client;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::State;

const GEOCODING_ENDPOINT: &str = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_ENDPOINT: &str = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY_ENDPOINT: &str = "https://air-quality-api.open-meteo.com/v1/air-quality";
const WEATHER_USER_AGENT: &str = "wallpaper-dashboard/0.1";
const WEATHER_TIMEOUT: Duration = Duration::from_secs(6);
const MAX_WEATHER_BODY_BYTES: usize = 64 * 1024;
const WEATHER_CACHE_TTL: Duration = Duration::from_secs(30 * 60);
const MAX_LOCATION_CHARS: usize = 60;
const DEFAULT_WEATHER_LOCATION: &str = "Jakarta";
const JAKARTA_FALLBACK_LAT: f64 = -6.2088;
const JAKARTA_FALLBACK_LON: f64 = 106.8456;

#[derive(Debug, Clone)]
struct CachedWeather {
    query_key: String,
    fetched_at: Instant,
    summary: WeatherSummaryDto,
}

pub struct WeatherCacheState(Mutex<Option<CachedWeather>>);

impl WeatherCacheState {
    pub fn new() -> Self {
        Self(Mutex::new(None))
    }
}

impl Default for WeatherCacheState {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherSummaryDto {
    pub temp_c: i32,
    pub condition: String,
    pub aqi: i32,
    pub aqi_label: String,
    pub location: String,
}

#[derive(Debug, Deserialize)]
struct GeocodingResponse {
    results: Option<Vec<GeocodingResult>>,
}

#[derive(Debug, Deserialize)]
struct GeocodingResult {
    name: String,
    latitude: f64,
    longitude: f64,
}

#[derive(Debug, Deserialize)]
struct ForecastResponse {
    current: Option<ForecastCurrent>,
}

#[derive(Debug, Deserialize)]
struct ForecastCurrent {
    temperature_2m: Option<f64>,
    weather_code: Option<i32>,
}

#[derive(Debug, Deserialize)]
struct AirQualityResponse {
    current: Option<AirQualityCurrent>,
}

#[derive(Debug, Deserialize)]
struct AirQualityCurrent {
    us_aqi: Option<f64>,
}

pub fn sanitize_location(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_LOCATION_CHARS)
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        DEFAULT_WEATHER_LOCATION.to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn map_wmo_condition(code: i32) -> &'static str {
    match code {
        0 => "Clear",
        1 | 2 => "Partly Cloudy",
        3 => "Overcast",
        45 | 48 => "Fog",
        51 | 53 | 55 | 56 | 57 => "Drizzle",
        61 | 63 | 65 | 66 | 67 => "Rain",
        71 | 73 | 75 | 77 => "Snow",
        80..=82 => "Showers",
        85 | 86 => "Snow Showers",
        95 | 96 | 99 => "Thunderstorm",
        _ => "Cloudy",
    }
}

pub fn map_us_aqi_label(aqi: i32) -> &'static str {
    match aqi {
        ..=50 => "Good",
        51..=100 => "Moderate",
        101..=150 => "Sensitive",
        151..=200 => "Unhealthy",
        _ => "Hazardous",
    }
}

fn weather_http_client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Result<Client, String>> = OnceLock::new();
    let cached = CLIENT.get_or_init(|| {
        Client::builder()
            .timeout(WEATHER_TIMEOUT)
            .user_agent(WEATHER_USER_AGENT)
            .build()
            .map_err(|e| format!("Failed to initialize weather HTTP client: {e}"))
    });
    match cached {
        Ok(client) => Ok(client),
        Err(err) => Err(err.clone()),
    }
}

async fn fetch_json_bounded<T: DeserializeOwned>(
    client: &Client,
    url: &str,
    query: &[(&str, &str)],
) -> Result<T, String> {
    let mut response = client
        .get(url)
        .query(query)
        .send()
        .await
        .map_err(|e| format!("Weather request failed: {e}"))?;

    let status = response.status();
    if !status.is_success() {
        return Err(format!(
            "Weather provider returned HTTP {}.",
            status.as_u16()
        ));
    }

    if let Some(content_len) = response.content_length() {
        if content_len > MAX_WEATHER_BODY_BYTES as u64 {
            return Err("Weather response exceeded the 64 KB size limit.".to_string());
        }
    }

    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read weather response body: {e}"))?
    {
        if body.len().saturating_add(chunk.len()) > MAX_WEATHER_BODY_BYTES {
            return Err("Weather response exceeded the 64 KB size limit.".to_string());
        }
        body.extend_from_slice(&chunk);
    }

    serde_json::from_slice(&body)
        .map_err(|e| format!("Failed to parse weather provider payload: {e}"))
}

async fn resolve_coordinates(
    client: &Client,
    clean_query: &str,
) -> Result<(f64, f64, String), String> {
    let query = [
        ("name", clean_query),
        ("count", "1"),
        ("language", "en"),
        ("format", "json"),
    ];
    let geo: GeocodingResponse = fetch_json_bounded(client, GEOCODING_ENDPOINT, &query).await?;

    if let Some(first) = geo.results.and_then(|mut list| {
        if list.is_empty() {
            None
        } else {
            Some(list.remove(0))
        }
    }) {
        if first.latitude.is_finite() && first.longitude.is_finite() {
            let resolved_name = sanitize_location(&first.name);
            return Ok((first.latitude, first.longitude, resolved_name));
        }
    }

    if clean_query.eq_ignore_ascii_case(DEFAULT_WEATHER_LOCATION) {
        return Ok((
            JAKARTA_FALLBACK_LAT,
            JAKARTA_FALLBACK_LON,
            DEFAULT_WEATHER_LOCATION.to_string(),
        ));
    }

    Err("City not found. Try another city name in Theme Studio.".to_string())
}

#[tauri::command]
pub async fn get_weather_summary(
    state: State<'_, WeatherCacheState>,
    location: Option<String>,
    force_refresh: Option<bool>,
) -> Result<WeatherSummaryDto, String> {
    let clean_query = sanitize_location(location.as_deref().unwrap_or(DEFAULT_WEATHER_LOCATION));
    let query_key = clean_query.to_lowercase();

    if !force_refresh.unwrap_or(false) {
        let guard = match state.0.lock() {
            Ok(g) => g,
            Err(poisoned) => poisoned.into_inner(),
        };
        if let Some(cached) = guard.as_ref() {
            if cached.query_key == query_key && cached.fetched_at.elapsed() < WEATHER_CACHE_TTL {
                return Ok(cached.summary.clone());
            }
        }
    }

    let client = weather_http_client()?;
    let (lat, lon, resolved_name) = resolve_coordinates(client, &clean_query).await?;

    let lat_str = format!("{lat:.4}");
    let lon_str = format!("{lon:.4}");

    let forecast_query = [
        ("latitude", lat_str.as_str()),
        ("longitude", lon_str.as_str()),
        ("current", "temperature_2m,weather_code"),
        ("timezone", "auto"),
    ];
    let forecast: ForecastResponse =
        fetch_json_bounded(client, FORECAST_ENDPOINT, &forecast_query).await?;

    let current = forecast
        .current
        .ok_or_else(|| "Weather provider returned an incomplete forecast.".to_string())?;
    let temp_raw = current
        .temperature_2m
        .filter(|v| v.is_finite())
        .ok_or_else(|| "Weather provider did not include current temperature.".to_string())?;
    let temp_c = temp_raw.round() as i32;
    let condition = map_wmo_condition(current.weather_code.unwrap_or(-1)).to_string();

    let aqi_query = [
        ("latitude", lat_str.as_str()),
        ("longitude", lon_str.as_str()),
        ("current", "us_aqi"),
    ];
    let (aqi, aqi_label) =
        match fetch_json_bounded::<AirQualityResponse>(client, AIR_QUALITY_ENDPOINT, &aqi_query)
            .await
        {
            Ok(payload) => match payload
                .current
                .and_then(|c| c.us_aqi)
                .filter(|v| v.is_finite() && *v >= 0.0)
            {
                Some(val) => {
                    let rounded = val.round() as i32;
                    (rounded, map_us_aqi_label(rounded).to_string())
                }
                None => (0, "N/A".to_string()),
            },
            Err(_) => (0, "N/A".to_string()),
        };

    let summary = WeatherSummaryDto {
        temp_c,
        condition,
        aqi,
        aqi_label,
        location: resolved_name,
    };

    let mut guard = match state.0.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };
    *guard = Some(CachedWeather {
        query_key,
        fetched_at: Instant::now(),
        summary: summary.clone(),
    });

    Ok(summary)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_location_trims_strips_control_chars_caps_length_and_falls_back() {
        assert_eq!(sanitize_location("   "), "Jakarta");
        assert_eq!(sanitize_location("\n\t\r\x07"), "Jakarta");
        assert_eq!(sanitize_location("  Bandung\x07\n  "), "Bandung");

        let long_city = format!("  {}  ", "a".repeat(80));
        let cleaned = sanitize_location(&long_city);
        assert_eq!(cleaned.chars().count(), 60);
        assert_eq!(cleaned, "a".repeat(60));
    }

    #[test]
    fn map_wmo_condition_maps_known_codes_and_fallback() {
        assert_eq!(map_wmo_condition(0), "Clear");
        assert_eq!(map_wmo_condition(1), "Partly Cloudy");
        assert_eq!(map_wmo_condition(2), "Partly Cloudy");
        assert_eq!(map_wmo_condition(3), "Overcast");
        assert_eq!(map_wmo_condition(45), "Fog");
        assert_eq!(map_wmo_condition(48), "Fog");
        assert_eq!(map_wmo_condition(51), "Drizzle");
        assert_eq!(map_wmo_condition(57), "Drizzle");
        assert_eq!(map_wmo_condition(61), "Rain");
        assert_eq!(map_wmo_condition(67), "Rain");
        assert_eq!(map_wmo_condition(71), "Snow");
        assert_eq!(map_wmo_condition(77), "Snow");
        assert_eq!(map_wmo_condition(80), "Showers");
        assert_eq!(map_wmo_condition(82), "Showers");
        assert_eq!(map_wmo_condition(85), "Snow Showers");
        assert_eq!(map_wmo_condition(86), "Snow Showers");
        assert_eq!(map_wmo_condition(95), "Thunderstorm");
        assert_eq!(map_wmo_condition(99), "Thunderstorm");
        assert_eq!(map_wmo_condition(-1), "Cloudy");
        assert_eq!(map_wmo_condition(42), "Cloudy");
    }

    #[test]
    fn map_us_aqi_label_maps_all_thresholds() {
        assert_eq!(map_us_aqi_label(0), "Good");
        assert_eq!(map_us_aqi_label(50), "Good");
        assert_eq!(map_us_aqi_label(51), "Moderate");
        assert_eq!(map_us_aqi_label(100), "Moderate");
        assert_eq!(map_us_aqi_label(101), "Sensitive");
        assert_eq!(map_us_aqi_label(150), "Sensitive");
        assert_eq!(map_us_aqi_label(151), "Unhealthy");
        assert_eq!(map_us_aqi_label(200), "Unhealthy");
        assert_eq!(map_us_aqi_label(201), "Hazardous");
        assert_eq!(map_us_aqi_label(350), "Hazardous");
    }
}
