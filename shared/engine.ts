import {
  classifyAirQuality,
  computeInversionRisk,
  findDispersionWindows,
  pm25ToUsAqi,
} from './aqi.js';
import { DEFAULT_HOUSEHOLD_PROFILE } from './constants.js';
import {
  buildIndoorHacks,
  computePurifierSizing,
  computeVentilationAdvice,
} from './iaq.js';
import {
  buildDailyRoutines,
  buildSustainableAlternatives,
  computeImpactSummary,
} from './impact.js';
import type { AirQualitySnapshot, AssistantPlan, HouseholdProfile } from './types.js';

export {
  DEFAULT_HOUSEHOLD_PROFILE,
  buildDailyRoutines,
  buildIndoorHacks,
  buildSustainableAlternatives,
  classifyAirQuality,
  computeImpactSummary,
  computeInversionRisk,
  computePurifierSizing,
  computeVentilationAdvice,
  findDispersionWindows,
  pm25ToUsAqi,
};

/**
 * Generates the complete, context-aware AssistantPlan from live air quality + household profile.
 */
export function generateAssistantPlan(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  communityFamilies = 250,
): AssistantPlan {
  const classification = classifyAirQuality(snapshot.current.usAqi, profile);
  const windows = findDispersionWindows(snapshot.hourly);
  const ventilation = computeVentilationAdvice(snapshot, profile, windows);
  const purifierSizing = computePurifierSizing(snapshot.current.pm25, profile);
  const routines = buildDailyRoutines(snapshot, profile, windows);
  const indoorHacks = buildIndoorHacks(profile, purifierSizing);
  const alternatives = buildSustainableAlternatives(profile, snapshot);
  const impact = computeImpactSummary(
    snapshot,
    profile,
    ventilation,
    purifierSizing,
    alternatives,
    communityFamilies,
  );

  return {
    snapshot,
    classification,
    windows,
    routines,
    ventilation,
    purifierSizing,
    indoorHacks,
    alternatives,
    impact,
  };
}
