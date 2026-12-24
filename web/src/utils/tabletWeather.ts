export interface TabletWeatherData {
  city: string;
  temperatureC: number;
  condition: string;
  aqi: number | null;
  fetchedAt: number;
}

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: "Clear",
  1: "Mostly Clear",
  2: "Partly Cloudy",
  3: "Overcast",
  45: "Foggy",
  48: "Rime Fog",
  51: "Light Drizzle",
  53: "Drizzle",
  55: "Heavy Drizzle",
  61: "Light Rain",
  63: "Rain",
  65: "Heavy Rain",
  71: "Light Snow",
  73: "Snow",
  75: "Heavy Snow",
  80: "Rain Showers",
  81: "Showers",
  82: "Heavy Showers",
  95: "Thunderstorm",
  96: "Storm",
  99: "Severe Storm",
};

const cache = new Map<string, TabletWeatherData>();
const CACHE_TTL_MS = 30 * 60 * 1000;

export async function fetchTabletWeather(
  rawCity: string
): Promise<TabletWeatherData | null> {
  const city = rawCity.trim() || "Jakarta";
  const key = city.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.fetchedAt < CACHE_TTL_MS) {
    return hit;
  }

  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        city
      )}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) return null;
    const geoJson = (await geoRes.json()) as {
      results?: Array<{ name: string; latitude: number; longitude: number }>;
    };
    const place = geoJson.results?.[0];
    if (!place) return null;

    const [forecastRes, aqiRes] = await Promise.all([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code&timezone=auto`
      ),
      fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.latitude}&longitude=${place.longitude}&current=us_aqi&timezone=auto`
      ).catch(() => null),
    ]);

    if (!forecastRes.ok) return null;
    const forecastJson = (await forecastRes.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = forecastJson.current?.temperature_2m;
    if (typeof temp !== "number") return null;

    const code = forecastJson.current?.weather_code ?? 0;
    let aqi: number | null = null;
    if (aqiRes && aqiRes.ok) {
      const aqiJson = (await aqiRes.json()) as {
        current?: { us_aqi?: number };
      };
      if (typeof aqiJson.current?.us_aqi === "number") {
        aqi = Math.round(aqiJson.current.us_aqi);
      }
    }

    const result: TabletWeatherData = {
      city: place.name,
      temperatureC: Math.round(temp),
      condition: WEATHER_CODE_LABELS[code] ?? "Fair",
      aqi,
      fetchedAt: Date.now(),
    };
    cache.set(key, result);
    return result;
  } catch {
    return null;
  }
}
