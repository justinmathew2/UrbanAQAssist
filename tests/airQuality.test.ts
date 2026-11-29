import { describe, expect, it } from 'vitest';
import {
  PRESET_LOCATIONS,
  buildWinterSmogSimulation,
  fetchOpenMeteoSnapshot,
  searchOpenMeteoLocations,
} from '../shared/airQuality.js';

describe('Open-Meteo Telemetry & Geocoding Helpers', () => {
  it('maps live Open-Meteo air quality and weather arrays into a 24-hour snapshot', async () => {
    const nowIso = new Date().toISOString().slice(0, 13);
    const times = Array.from({ length: 48 }, (_, idx) => {
      const d = new Date(Date.now() - 6 * 3600_000 + idx * 3600_000);
      return `${d.toISOString().slice(0, 13)}:00`;
    });

    const mockFetch = async <T>(url: string): Promise<T> => {
      if (url.includes('air-quality')) {
        return {
          hourly: {
            time: times,
            pm2_5: times.map((_, i) => 95 + i),
            pm10: times.map(() => 140),
            nitrogen_dioxide: times.map(() => 42),
            us_aqi: times.map(() => 172),
          },
        } as T;
      }
      return {
        hourly: {
          time: times,
          temperature_2m: times.map(() => 7.5),
          wind_speed_10m: times.map(() => 3.5),
          relative_humidity_2m: times.map(() => 82),
          boundary_layer_height: times.map(() => 180),
        },
      } as T;
    };

    const snapshot = await fetchOpenMeteoSnapshot(PRESET_LOCATIONS[0], mockFetch);
    expect(snapshot.source).toBe('open-meteo-live');
    expect(snapshot.hourly.length).toBeGreaterThanOrEqual(23);
    expect(snapshot.current.time).toContain(nowIso.slice(0, 10));
    expect(snapshot.inversionRisk.level).toBe('Severe');
  });

  it('throws when Open-Meteo returns empty hourly arrays', async () => {
    const emptyFetch = async <T>(): Promise<T> => ({ hourly: { time: [] } }) as T;
    await expect(fetchOpenMeteoSnapshot(PRESET_LOCATIONS[0], emptyFetch)).rejects.toThrow(
      'Empty air quality hourly array',
    );
  });

  it('searches remote geocoding API and falls back to presets on error', async () => {
    const okFetch = async <T>(): Promise<T> =>
      ({
        results: [
          {
            name: 'Chicago',
            country: 'United States',
            admin1: 'Illinois',
            latitude: 41.8781,
            longitude: -87.6298,
            timezone: 'America/Chicago',
          },
        ],
      }) as T;

    const remote = await searchOpenMeteoLocations('Chicago', okFetch);
    expect(remote[0].name).toBe('Chicago');

    const failingFetch = async <T>(): Promise<T> => {
      throw new Error('Network down');
    };
    const fallback = await searchOpenMeteoLocations('Delhi', failingFetch);
    expect(fallback.some((loc) => loc.name === 'New Delhi')).toBe(true);
  });

  it('generates a complete 24-hour winter smog simulation curve', () => {
    const sim = buildWinterSmogSimulation(PRESET_LOCATIONS[1]);
    expect(sim.source).toBe('winter-smog-simulation');
    expect(sim.hourly).toHaveLength(24);
    expect(sim.current.pm25).toBeGreaterThanOrEqual(48);
  });
});
