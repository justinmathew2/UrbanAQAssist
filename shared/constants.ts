import type {
  CookingFuel,
  HeatingSource,
  HouseholdProfile,
  HousingSeal,
} from './types.js';

/** Default urban family profile used on initial load and resets. */
export const DEFAULT_HOUSEHOLD_PROFILE: HouseholdProfile = {
  householdSize: 4,
  hasChildren: true,
  hasElderly: true,
  hasRespiratoryCondition: false,
  commuteMode: 'car_petrol',
  commuteKmRoundTrip: 18,
  cookingFuel: 'gas_lpg',
  heatingSource: 'space_heater_resistive',
  housingSeal: 'standard',
  roomAreaSqm: 28,
  hasHepaPurifier: false,
  budgetTier: 'low_cost',
};

/** Steady-state outdoor-to-indoor PM2.5 infiltration ratios by housing seal quality. */
export const INFILTRATION_FACTOR: Record<HousingSeal, number> = {
  drafty: 0.74,
  standard: 0.52,
  well_sealed: 0.34,
};

/** Average indoor PM2.5 increment (ug/m3) contributed during cooking episodes. */
export const COOKING_INDOOR_SPIKE_UGM3: Record<CookingFuel, number> = {
  biomass_wood: 58,
  gas_lpg: 18,
  induction_electric: 4,
};

/** Average indoor PM2.5 increment (ug/m3) contributed by heating equipment. */
export const HEATING_INDOOR_SPIKE_UGM3: Record<HeatingSource, number> = {
  none: 0,
  electric_heat_pump: 0,
  space_heater_resistive: 2,
  gas_radiator: 10,
  wood_coal_stove: 42,
};

/** Physical, health, and emission calculation constants with units. */
export const ENVIRONMENTAL_CONSTANTS = {
  /** Average adult/mixed household inhalation rate (m3/day). */
  dailyBreathingRateM3: 14.5,
  /** Berkeley Earth rule of thumb: ~319 ug inhaled PM2.5/day ~ 1 cigarette/day. */
  cigaretteEquivalentDailyUg: 319,
  /** Assumed urban apartment ceiling height (meters). */
  standardCeilingHeightM: 2.7,
  /** Indoor HEPA purifier steady-state particulate attenuation multiplier. */
  hepaAttenuationFactor: 0.42,
  /** Target indoor air changes per hour (ACH) during high vs moderate smog. */
  targetAchHighSmog: 5,
  targetAchModerateSmog: 4,
  /** PM2.5 threshold (ug/m3) above which high-smog protocols activate. */
  highSmogPm25Threshold: 55,
  /** Typical urban passenger car CO2e emission factor (kg CO2e/km). */
  carCo2KgPerKm: 0.192,
  /** Typical fuel two-wheeler CO2e emission factor (kg CO2e/km). */
  twoWheelerCo2KgPerKm: 0.095,
  /** Urban metro/bus per-passenger CO2e emission factor (kg CO2e/km). */
  publicTransitCo2KgPerKm: 0.048,
  /** Typical weekly passenger car emissions for equivalent-cars metric (kg CO2e/wk). */
  weeklyCarCo2EquivalentKg: 88,
  /** Average NOx-to-PM2.5 urban combustion prevention ratio. */
  noxToPm25Ratio: 1.85,
} as const;

/** Numeric utility helpers shared across domain modules. */
export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Clamps a numeric value inclusively between min and max. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

