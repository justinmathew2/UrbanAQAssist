import { computeInversionRisk, pm25ToUsAqi } from './aqi.js';
import type {
  AirQualitySnapshot,
  HourlyAirQualityPoint,
  LocationInfo,
} from './types.js';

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

export type JsonFetcher = <T>(url: string) => Promise<T>;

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

function buildSimulatedHourPoint(now: Date, offset: number): HourlyAirQualityPoint {
  const hour = (now.getHours() + offset) % 24;
  const hourLabel = `${String(hour).padStart(2, '0')}:00`;
  const morningPeak = Math.exp(-((hour - 8) ** 2) / 10) * 115;
  const eveningPeak = Math.exp(-((hour - 21) ** 2) / 11) * 135;
  const middayDip = Math.exp(-((hour - 14) ** 2) / 8) * 55;
  const pm25 = Math.max(48, Math.round(108 + morningPeak + eveningPeak - middayDip));

  return {
    time: new Date(now.getTime() + offset * 3600_000).toISOString(),
    hourLabel,
    pm25,
    pm10: Math.round(pm25 * 1.55),
    no2: Math.round(38 + morningPeak * 0.42 + eveningPeak * 0.45),
    usAqi: pm25ToUsAqi(pm25),
    tempC: Number((8 + Math.exp(-((hour - 14) ** 2) / 18) * 9).toFixed(1)),
    windKmh: Number((3.2 + Math.exp(-((hour - 14) ** 2) / 16) * 7.5).toFixed(1)),
    humidityPct: Math.round(86 - Math.exp(-((hour - 14) ** 2) / 18) * 32),
    boundaryLayerM: Math.round(165 + Math.exp(-((hour - 14) ** 2) / 14) * 580),
  };
}

/** Generates a realistic 24-hour winter thermal-inversion diurnal curve. */
export function buildWinterSmogSimulation(location: LocationInfo): AirQualitySnapshot {
  const now = new Date();
  const hourly = Array.from({ length: 24 }, (_, offset) => buildSimulatedHourPoint(now, offset));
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

/** Searches matching urban locations via Open-Meteo geocoding with preset fallback. */
export async function searchOpenMeteoLocations(
  query: string,
  fetchJson: JsonFetcher,
): Promise<LocationInfo[]> {
  const normalized = query.trim().toLowerCase();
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

    const data = await fetchJson<OpenMeteoGeocodeResponse>(url.toString());
    const remoteResults: LocationInfo[] = (data.results ?? []).map((item) => ({
      name: item.name,
      country: item.country || 'Unknown',
      admin1: item.admin1,
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || 'auto',
    }));

    return remoteResults.length > 0 ? remoteResults : presetMatches;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'geocode request failed';
    console.warn(`[airQuality] Using preset match fallback for "${query}": ${reason}`);
    return presetMatches;
  }
}

function readHourlyValue(
  series: Array<number | null> | undefined,
  idx: number,
  fallback: number,
): number {
  const value = series?.[idx];
  return value === null || value === undefined ? fallback : value;
}

function mapHourlyPoint(
  timeStr: string,
  idx: number,
  aqData: OpenMeteoAirQualityResponse,
  wxData: OpenMeteoWeatherResponse,
): HourlyAirQualityPoint {
  const pm25 = Math.max(1, Number(readHourlyValue(aqData.hourly?.pm2_5, idx, 25).toFixed(1)));
  const pm10 = Math.max(
    1,
    Number(readHourlyValue(aqData.hourly?.pm10, idx, pm25 * 1.4).toFixed(1)),
  );
  const no2 = Math.max(
    0,
    Number(readHourlyValue(aqData.hourly?.nitrogen_dioxide, idx, 18).toFixed(1)),
  );
  const usAqi = Math.round(readHourlyValue(aqData.hourly?.us_aqi, idx, pm25ToUsAqi(pm25)));

  return {
    time: timeStr,
    hourLabel: timeStr.includes('T') ? timeStr.split('T')[1].slice(0, 5) : '12:00',
    pm25,
    pm10,
    no2,
    usAqi,
    tempC: Number(readHourlyValue(wxData.hourly?.temperature_2m, idx, 14).toFixed(1)),
    windKmh: Number(readHourlyValue(wxData.hourly?.wind_speed_10m, idx, 8).toFixed(1)),
    humidityPct: Math.round(readHourlyValue(wxData.hourly?.relative_humidity_2m, idx, 65)),
    boundaryLayerM: Math.round(readHourlyValue(wxData.hourly?.boundary_layer_height, idx, 450)),
  };
}

/** Fetches live hourly air quality and meteorology telemetry from Open-Meteo. */
export async function fetchOpenMeteoSnapshot(
  location: LocationInfo,
  fetchJson: JsonFetcher,
): Promise<AirQualitySnapshot> {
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
    fetchJson<OpenMeteoAirQualityResponse>(aqUrl.toString()),
    fetchJson<OpenMeteoWeatherResponse>(wxUrl.toString()),
  ]);

  const times = aqData.hourly?.time ?? [];
  if (times.length === 0) {
    throw new Error('Empty air quality hourly array');
  }

  const nowMs = Date.now();
  const foundIdx = times.findIndex((t) => Date.parse(t) >= nowMs - 3600_000);
  const startIdx = foundIdx < 0 ? 0 : foundIdx;
  const hourly = times
    .slice(startIdx, startIdx + 24)
    .map((t, offset) => mapHourlyPoint(t, startIdx + offset, aqData, wxData));

  const current = hourly[0];
  return {
    location,
    source: 'open-meteo-live',
    fetchedAt: new Date().toISOString(),
    current,
    hourly,
    inversionRisk: computeInversionRisk(current),
  };
}
