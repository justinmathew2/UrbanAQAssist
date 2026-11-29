import { describe, expect, it } from 'vitest';
import { BoundedTtlCache } from '../shared/cache.js';
import {
  DEFAULT_HOUSEHOLD_PROFILE,
  buildIndoorHacks,
  classifyAirQuality,
  computeInversionRisk,
  computePurifierSizing,
  computeVentilationAdvice,
  findDispersionWindows,
  generateAssistantPlan,
  pm25ToUsAqi,
} from '../shared/engine.js';
import { buildWinterSmogSimulation, PRESET_LOCATIONS } from '../server/airQualityService.js';

describe('UrbanAQ Decision & Impact Engine', () => {
  it('converts PM2.5 concentrations to expected US AQI tiers', () => {
    expect(pm25ToUsAqi(0)).toBe(0);
    expect(pm25ToUsAqi(12.0)).toBe(50);
    expect(pm25ToUsAqi(35.4)).toBe(100);
    expect(pm25ToUsAqi(150.4)).toBe(200);
    expect(pm25ToUsAqi(600)).toBe(500);
  });

  it('detects severe winter thermal inversion vs clean breezy dispersion', () => {
    const stagnantNight = computeInversionRisk({
      time: '2026-12-10T07:00',
      hourLabel: '07:00',
      pm25: 210,
      pm10: 320,
      no2: 88,
      usAqi: 260,
      tempC: 6,
      windKmh: 2.8,
      humidityPct: 88,
      boundaryLayerM: 140,
    });
    expect(stagnantNight.level).toBe('Severe');
    expect(stagnantNight.score).toBeGreaterThanOrEqual(72);

    const breezyAfternoon = computeInversionRisk({
      time: '2026-12-10T14:00',
      hourLabel: '14:00',
      pm25: 24,
      pm10: 40,
      no2: 18,
      usAqi: 76,
      tempC: 21,
      windKmh: 18,
      humidityPct: 45,
      boundaryLayerM: 1100,
    });
    expect(breezyAfternoon.level).toBe('Low');
    expect(breezyAfternoon.score).toBeLessThan(28);
  });

  it('applies stricter sensitivity multiplier for families with children or seniors', () => {
    const sensitive = classifyAirQuality(140, DEFAULT_HOUSEHOLD_PROFILE);
    const nonSensitive = classifyAirQuality(140, {
      ...DEFAULT_HOUSEHOLD_PROFILE,
      hasChildren: false,
      hasElderly: false,
      hasRespiratoryCondition: false,
    });
    expect(sensitive.vulnerableMultiplier).toBe(0.65);
    expect(nonSensitive.vulnerableMultiplier).toBe(1.0);
  });

  it('finds best dispersion window and recommends sealing windows during severe winter smog', () => {
    const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[0]);
    const windows = findDispersionWindows(snapshot.hourly);
    expect(windows.bestWindowAvgPm25).toBeLessThan(windows.worstWindowAvgPm25);

    const ventilation = computeVentilationAdvice(
      snapshot,
      DEFAULT_HOUSEHOLD_PROFILE,
      windows,
    );
    expect(ventilation.action).toBe('KEEP_SEALED');
    expect(ventilation.estimatedIndoorPm25).toBeLessThan(ventilation.outdoorPm25);
  });

  it('recommends cross-ventilation when outdoor air is clean and indoor cooking spikes occur', () => {
    const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[5]);
    snapshot.current = {
      ...snapshot.current,
      pm25: 14,
      usAqi: 55,
    };
    const windows = findDispersionWindows(snapshot.hourly);
    const advice = computeVentilationAdvice(
      snapshot,
      {
        ...DEFAULT_HOUSEHOLD_PROFILE,
        cookingFuel: 'biomass_wood',
        hasHepaPurifier: false,
      },
      windows,
    );
    expect(advice.action).toBe('CROSS_VENTILATE');
  });

  it('filters indoor air quality hacks by budget tier', () => {
    const sizing = computePurifierSizing(180, DEFAULT_HOUSEHOLD_PROFILE);
    const zeroCost = buildIndoorHacks(
      { ...DEFAULT_HOUSEHOLD_PROFILE, budgetTier: 'zero_cost' },
      sizing,
    );
    const moderate = buildIndoorHacks(
      { ...DEFAULT_HOUSEHOLD_PROFILE, budgetTier: 'moderate_upgrade' },
      sizing,
    );
    expect(zeroCost.every((h) => h.costTier === 'zero_cost')).toBe(true);
    expect(moderate.length).toBeGreaterThan(zeroCost.length);
  });

  it('quantifies direct health dose reduction and scales community impact linearly', () => {
    const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[0]);
    const plan100 = generateAssistantPlan(snapshot, DEFAULT_HOUSEHOLD_PROFILE, 100);
    const plan500 = generateAssistantPlan(snapshot, DEFAULT_HOUSEHOLD_PROFILE, 500);

    expect(plan100.impact.personalHealth.doseReductionUg).toBeGreaterThan(0);
    expect(plan100.impact.personalHealth.doseReductionPct).toBeGreaterThan(20);
    expect(plan100.impact.emissions.weeklyCo2SavedKg).toBeGreaterThan(0);
    expect(plan500.impact.communityProjection.weeklyCo2SavedKg).toBeCloseTo(
      plan100.impact.communityProjection.weeklyCo2SavedKg * 5,
      -1,
    );
  });

  it('triggers BRIEF_PURGE for indoor smoke spikes under moderate outdoor smog and adapts alternatives', () => {
    const snapshot = buildWinterSmogSimulation(PRESET_LOCATIONS[3]);
    snapshot.current = { ...snapshot.current, pm25: 55, usAqi: 149 };
    const plan = generateAssistantPlan(snapshot, {
      ...DEFAULT_HOUSEHOLD_PROFILE,
      commuteMode: 'two_wheeler',
      cookingFuel: 'biomass_wood',
      heatingSource: 'wood_coal_stove',
      hasHepaPurifier: false,
    });
    expect(plan.ventilation.action).toBe('BRIEF_PURGE');
    expect(plan.alternatives.some((a) => a.domain === 'heating')).toBe(true);
    expect(plan.alternatives.some((a) => a.domain === 'cooking')).toBe(true);
  });

  it('evicts oldest entry when BoundedTtlCache exceeds capacity', () => {
    const cache = new BoundedTtlCache<number>(60_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1); // refreshes 'a', so 'b' is oldest
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });
});

