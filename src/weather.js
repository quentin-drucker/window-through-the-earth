const FIELDS = 'temperature_2m,weather_code,cloud_cover,precipitation,rain,snowfall,wind_speed_10m,is_day';
const KEEP = 15 * 60e3;
const cache = new Map();

const half = (deg) => Math.round(deg * 2) / 2;
const clamp = (n) => Math.min(1, Math.max(0, n));

// Codes are WMO weather codes, https://open-meteo.com/en/docs
const LABELS = { 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  56: 'Freezing drizzle', 57: 'Freezing drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Light showers', 81: 'Showers', 82: 'Heavy showers',
  85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };

export function label(weather, isDay = weather.isDay) {
  if (weather.code === 0) return isDay ? 'Sunny' : 'Clear';
  if (weather.code === 1) return isDay ? 'Mostly sunny' : 'Mostly clear';
  return LABELS[weather.code] ?? 'Cloudy';
}

// Besides the agreed fields the result carries `code` and `isDay`, which label() needs. wind is in km/h.
export async function weatherAt(lat, lon, signal) {
  // Half a degree is about 55 km, so the request cannot give away where the visitor lives.
  const at = `latitude=${half(lat)}&longitude=${half(lon)}`;
  const known = cache.get(at);
  if (known && Date.now() - known.time < KEEP) return known.weather;
  const limit = new AbortController();
  const stop = () => limit.abort();
  const timer = setTimeout(stop, 8000);
  signal?.addEventListener('abort', stop);
  try {
    if (signal?.aborted) return null;
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${at}&current=${FIELDS}`, { signal: limit.signal });
    if (!res.ok) return null;
    const c = (await res.json()).current;
    if (!Number.isFinite(c.temperature_2m) || !Number.isFinite(c.weather_code)) return null;
    const code = c.weather_code;
    const snowy = (code >= 71 && code <= 77) || code === 85 || code === 86;
    const snowCm = c.snowfall ?? 0;
    const wet = code >= 51 && !snowy;
    const weather = {
      tempC: c.temperature_2m, cloud: clamp((c.cloud_cover ?? 0) / 100), wind: c.wind_speed_10m ?? 0, fog: code === 45 || code === 48,
      // Amounts are per 15 minutes; 2 mm of rain or 1 cm of snow is already heavy. The code alone still means a little.
      rain: clamp(Math.max(((c.precipitation ?? 0) - snowCm / 0.7) / 2, wet ? 0.2 : 0)), snow: clamp(Math.max(snowCm, snowy ? 0.2 : 0)),
      code, isDay: c.is_day === 1,
    };
    weather.label = label(weather);
    cache.set(at, { time: Date.now(), weather });
    return weather;
  } catch {
    return null; // offline, blocked, timed out, aborted or malformed: the toy simply shows no weather
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
