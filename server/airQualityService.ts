import { computeInversionRisk, pm25ToUsAqi } from '../shared/engine.js';
import type {
  AirQualitySnapshot,
  HourlyAirQualityPoint,
  LocationInfo,
} from '../shared/types.js';
import { BoundedTtlCache } from './cache.js';
import { SERVER_CONFIG } from './config.js';
import { assertAllowedOutboundUrl } from './security.js';

export const PRESET_LOCATIONS: LocationInfo[] = [
  {
    name: 'New Delhi',
    country: 'India',
    admin1: 'Delhi NCR',
    latitude: 28.6139,
    longitude: 77.209,
    timezone: 'Asia/Kolkata',
  },
  {
    name: 'Lahore',
    country: 'Pakistan',
    admin1: 'Punjab',
    latitude: 31.5204,
    longitude: 74.3587,
    timezone: 'Asia/Karachi',
  },
  {
    name: 'Beijing',
    country: 'China',
    admin1: 'Beijing',
    latitude: 39.9042,
    longitude: 116.4074,
    timezone: 'Asia/Shanghai',
  },
  {
    name: 'Milan',
    country: 'Italy',
    admin1: 'Lombardy',
    latitude: 45.4642,
    longitude: 9.19,
    timezone: 'Europe/Rome',
  },
  {
    name: 'Salt Lake City',
    country: 'United States',
    admin1: 'Utah',
    latitude: 40.7608,
    longitude: -111.891,
    timezone: 'America/Denver',
  },
  {
    name: 'London',
    country: 'United Kingdom',
    admin1: 'Greater London',
    latitude: 51.5072,
    longitude: -0.1276,
    timezone: 'Europe/London',
  },
];

const geocodeCache = new BoundedTtlCache<LocationInfo[]>(
  SERVER_CONFIG.geocodeCacheTtlMs,
  SERVER_CONFIG.maxCacheEntries,
);

const airQualityCache = new BoundedTtlCache<AirQualitySnapshot>(
  SERVER_CONFIG.airQualityCacheTtlMs,
  SERVER_CONFIG.maxCacheEntries,
);

async function fetchJsonWithTimeout<T>(rawUrl: string): Promise<T> {
  const safeUrl = assertAllowedOutboundUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SERVER_CONFIG.upstreamTimeoutMs);

  try {
    const response = await fetch(safeUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface OpenMeteoGeocodeResponse {
  results?: Array<{
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

export async function searchLocations(query: string): Promise<LocationInfo[]> {
  const normalized = query.trim().toLowerCase();
  const cached = geocodeCache.get(normalized);
  if (cached) return cached;

  const presetMatches = PRESET_LOCATIONS.filter(
    (loc) =>
      loc.name.toLowerCase().includes(normalized) ||
      loc.country.toLowerCase().includes(normalized),
  );

  try {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', query.trim());
    url.searchParams.set('count', '6');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');

    const data = await fetchJsonWithTimeout<OpenMeteoGeocodeResponse>(url.toString());
    const remoteResults: LocationInfo[] = (data.results ?? []).map((item) => ({
      name: item.name,
      country: item.country || 'Unknown',
      admin1: item.admin1,
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || 'auto',
    }));

    const merged = remoteResults.length > 0 ? remoteResults : presetMatches;
    geocodeCache.set(normalized, merged);
    return merged;
  } catch {
    return presetMatches;
  }
}

/**
 * Generates a realistic 24-hour winter thermal-inversion diurnal curve for simulation or offline resilience.
 */
export function buildWinterSmogSimulation(location: LocationInfo): AirQualitySnapshot {
  const now = new Date();
  const startHour = now.getHours();
  const hourly: HourlyAirQualityPoint[] = [];

  for (let offset = 0; offset < 24; offset += 1) {
    const hour = (startHour + offset) % 24;
    const hourLabel = `${String(hour).padStart(2, '0')}:00`;
    // Diurnal winter smog curve: peaks at 07-09 and 20-23, dips 13-16 due to solar mixing
    const morningPeak = Math.exp(-((hour - 8) ** 2) / 10) * 115;
    const eveningPeak = Math.exp(-((hour - 21) ** 2) / 11) * 135;
    const middayDip = Math.exp(-((hour - 14) ** 2) / 8) * 55;
    const pm25 = Math.max(48, Math.round(108 + morningPeak + eveningPeak - middayDip));
    const pm10 = Math.round(pm25 * 1.55);
    const no2 = Math.round(38 + morningPeak * 0.42 + eveningPeak * 0.45);
    const tempC = Number((8 + Math.exp(-((hour - 14) ** 2) / 18) * 9).toFixed(1));
    const windKmh = Number(
      (3.2 + Math.exp(-((hour - 14) ** 2) / 16) * 7.5).toFixed(1),
    );
    const humidityPct = Math.round(86 - Math.exp(-((hour - 14) ** 2) / 18) * 32);
    const boundaryLayerM = Math.round(165 + Math.exp(-((hour - 14) ** 2) / 14) * 580);

    const pointTime = new Date(now.getTime() + offset * 3600_000).toISOString();
    hourly.push({
      time: pointTime,
      hourLabel,
      pm25,
      pm10,
      no2,
      usAqi: pm25ToUsAqi(pm25),
      tempC,
      windKmh,
      humidityPct,
      boundaryLayerM,
    });
  }

  const current = hourly[0];
  return {
    location,
    source: 'winter-smog-simulation',
    fetchedAt: now.toISOString(),
    current,
    hourly,
    inversionRisk: computeInversionRisk(current),
  };
}

interface OpenMeteoAirQualityResponse {
  hourly?: {
    time: string[];
    pm2_5: Array<number | null>;
    pm10: Array<number | null>;
    nitrogen_dioxide: Array<number | null>;
    us_aqi: Array<number | null>;
  };
}

interface OpenMeteoWeatherResponse {
  hourly?: {
    time: string[];
    temperature_2m: Array<number | null>;
    wind_speed_10m: Array<number | null>;
    relative_humidity_2m: Array<number | null>;
    boundary_layer_height: Array<number | null>;
  };
}

export async function getAirQualitySnapshot(
  location: LocationInfo,
  simulateSevereSmog = false,
): Promise<AirQualitySnapshot> {
  if (simulateSevereSmog) {
    return buildWinterSmogSimulation(location);
  }

  const cacheKey = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const cached = airQualityCache.get(cacheKey);
  if (cached) {
    return { ...cached, location };
  }

  try {
    const aqUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
    aqUrl.searchParams.set('latitude', String(location.latitude));
    aqUrl.searchParams.set('longitude', String(location.longitude));
    aqUrl.searchParams.set('hourly', 'pm2_5,pm10,nitrogen_dioxide,us_aqi');
    aqUrl.searchParams.set('timezone', location.timezone || 'auto');
    aqUrl.searchParams.set('forecast_days', '2');

    const wxUrl = new URL('https://api.open-meteo.com/v1/forecast');
    wxUrl.searchParams.set('latitude', String(location.latitude));
    wxUrl.searchParams.set('longitude', String(location.longitude));
    wxUrl.searchParams.set(
      'hourly',
      'temperature_2m,wind_speed_10m,relative_humidity_2m,boundary_layer_height',
    );
    wxUrl.searchParams.set('timezone', location.timezone || 'auto');
    wxUrl.searchParams.set('forecast_days', '2');

    const [aqData, wxData] = await Promise.all([
      fetchJsonWithTimeout<OpenMeteoAirQualityResponse>(aqUrl.toString()),
      fetchJsonWithTimeout<OpenMeteoWeatherResponse>(wxUrl.toString()),
    ]);

    const times = aqData.hourly?.time ?? [];
    if (times.length === 0) {
      throw new Error('Empty air quality hourly array');
    }

    const nowMs = Date.now();
    let startIdx = times.findIndex((t) => Date.parse(t) >= nowMs - 3600_000);
    if (startIdx < 0) startIdx = 0;

    const hourly: HourlyAirQualityPoint[] = [];
    for (let i = startIdx; i < Math.min(times.length, startIdx + 24); i += 1) {
      const pm25 = Math.max(1, Number((aqData.hourly?.pm2_5?.[i] ?? 25).toFixed(1)));
      const pm10 = Math.max(1, Number((aqData.hourly?.pm10?.[i] ?? pm25 * 1.4).toFixed(1)));
      const no2 = Math.max(0, Number((aqData.hourly?.nitrogen_dioxide?.[i] ?? 18).toFixed(1)));
      const usAqi = Math.round(aqData.hourly?.us_aqi?.[i] ?? pm25ToUsAqi(pm25));
      const tempC = Number((wxData.hourly?.temperature_2m?.[i] ?? 14).toFixed(1));
      const windKmh = Number((wxData.hourly?.wind_speed_10m?.[i] ?? 8).toFixed(1));
      const humidityPct = Math.round(wxData.hourly?.relative_humidity_2m?.[i] ?? 65);
      const boundaryLayerM = Math.round(wxData.hourly?.boundary_layer_height?.[i] ?? 450);

      const timeStr = times[i];
      const hourPart = timeStr.includes('T') ? timeStr.split('T')[1].slice(0, 5) : '12:00';
      hourly.push({
        time: timeStr,
        hourLabel: hourPart,
        pm25,
        pm10,
        no2,
        usAqi,
        tempC,
        windKmh,
        humidityPct,
        boundaryLayerM,
      });
    }

    const current = hourly[0];
    const snapshot: AirQualitySnapshot = {
      location,
      source: 'open-meteo-live',
      fetchedAt: new Date().toISOString(),
      current,
      hourly,
      inversionRisk: computeInversionRisk(current),
    };

    airQualityCache.set(cacheKey, snapshot);
    return snapshot;
  } catch {
    return buildWinterSmogSimulation(location);
  }
}
