import {
  PRESET_LOCATIONS,
  buildWinterSmogSimulation,
  fetchOpenMeteoSnapshot,
  searchOpenMeteoLocations,
} from '../shared/airQuality.js';
import type { AirQualitySnapshot, LocationInfo } from '../shared/types.js';
import { BoundedTtlCache } from './cache.js';
import { SERVER_CONFIG } from './config.js';
import { assertAllowedOutboundUrl } from './security.js';

export { PRESET_LOCATIONS, buildWinterSmogSimulation };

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

export async function searchLocations(query: string): Promise<LocationInfo[]> {
  const normalized = query.trim().toLowerCase();
  const cached = geocodeCache.get(normalized);
  if (cached) return cached;

  const results = await searchOpenMeteoLocations(query, fetchJsonWithTimeout);
  geocodeCache.set(normalized, results);
  return results;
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
    const snapshot = await fetchOpenMeteoSnapshot(location, fetchJsonWithTimeout);
    airQualityCache.set(cacheKey, snapshot);
    return snapshot;
  } catch {
    return buildWinterSmogSimulation(location);
  }
}
