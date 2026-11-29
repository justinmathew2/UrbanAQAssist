export type SeverityTier =
  | 'good'
  | 'moderate'
  | 'sensitive'
  | 'unhealthy'
  | 'very_unhealthy'
  | 'hazardous';

export type InversionLevel = 'Low' | 'Moderate' | 'High' | 'Severe';

export type CommuteMode =
  | 'car_petrol'
  | 'two_wheeler'
  | 'public_transit'
  | 'walk_cycle'
  | 'wfh';

export type CookingFuel = 'gas_lpg' | 'biomass_wood' | 'induction_electric';

export type HeatingSource =
  | 'none'
  | 'electric_heat_pump'
  | 'space_heater_resistive'
  | 'wood_coal_stove'
  | 'gas_radiator';

export type HousingSeal = 'drafty' | 'standard' | 'well_sealed';

export type BudgetTier = 'zero_cost' | 'low_cost' | 'moderate_upgrade';

export interface LocationInfo {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface HourlyAirQualityPoint {
  time: string;
  hourLabel: string;
  pm25: number;
  pm10: number;
  no2: number;
  usAqi: number;
  tempC: number;
  windKmh: number;
  humidityPct: number;
  boundaryLayerM: number;
}

export interface InversionRisk {
  level: InversionLevel;
  score: number;
  reason: string;
}

export interface AirQualitySnapshot {
  location: LocationInfo;
  source: 'open-meteo-live' | 'winter-smog-simulation';
  fetchedAt: string;
  current: HourlyAirQualityPoint;
  hourly: HourlyAirQualityPoint[];
  inversionRisk: InversionRisk;
}

export interface HouseholdProfile {
  householdSize: number;
  hasChildren: boolean;
  hasElderly: boolean;
  hasRespiratoryCondition: boolean;
  commuteMode: CommuteMode;
  commuteKmRoundTrip: number;
  cookingFuel: CookingFuel;
  heatingSource: HeatingSource;
  housingSeal: HousingSeal;
  roomAreaSqm: number;
  hasHepaPurifier: boolean;
  budgetTier: BudgetTier;
}

export interface AqiClassification {
  tier: SeverityTier;
  label: string;
  accessibleTag: string;
  guidance: string;
  vulnerableMultiplier: number;
}

export interface RoutineAction {
  id: string;
  timeWindow: string;
  period: 'Morning' | 'Midday Window' | 'Evening Peak' | 'Overnight';
  title: string;
  category: 'commute' | 'outdoor' | 'indoor' | 'cooking_heating';
  rationale: string;
  impactBadge: string;
  priority: 'critical' | 'recommended' | 'optional';
  pm25ReductionPct: number;
  co2SavedKgPerDay: number;
}

export interface VentilationAdvice {
  action: 'KEEP_SEALED' | 'BRIEF_PURGE' | 'CROSS_VENTILATE';
  headline: string;
  explanation: string;
  estimatedIndoorPm25: number;
  outdoorPm25: number;
  safeWindowHours: string;
}

export interface PurifierSizing {
  roomVolumeM3: number;
  recommendedCadrM3h: number;
  targetAch: number;
  estimatedTimeToHalfPm25Min: number;
  diyCorsiRosenthalCostUsd: number;
  projectedIndoorPm25WithFilter: number;
}

export interface IndoorHack {
  id: string;
  title: string;
  costTier: BudgetTier;
  setupMinutes: number;
  expectedPm25DropPct: number;
  whyItWorks: string;
  steps: string[];
}

export interface SustainableAlternative {
  id: string;
  domain: 'commute' | 'cooking' | 'heating' | 'community';
  currentHabit: string;
  alternative: string;
  feasibilityNote: string;
  weeklyCo2SavedKg: number;
  weeklyPm25PreventedGrams: number;
  weeklyLungDoseSavedUg: number;
  explanation: string;
}

export interface ImpactSummary {
  personalHealth: {
    baselineDailyDoseUg: number;
    optimizedDailyDoseUg: number;
    doseReductionUg: number;
    doseReductionPct: number;
    equivalentCigarettesAvoidedPerWeek: number;
    safeOutdoorMinutes: number;
  };
  emissions: {
    weeklyCo2SavedKg: number;
    annualCo2SavedKg: number;
    weeklyLocalPm25PreventedGrams: number;
    weeklyNoxPreventedGrams: number;
  };
  communityProjection: {
    familiesCount: number;
    weeklyCo2SavedKg: number;
    weeklyPm25PreventedKg: number;
    equivalentCarsOffRoad: number;
  };
}

export interface DispersionWindows {
  bestWindowLabel: string;
  bestWindowAvgPm25: number;
  worstWindowLabel: string;
  worstWindowAvgPm25: number;
}

export interface AssistantPlan {
  snapshot: AirQualitySnapshot;
  classification: AqiClassification;
  windows: DispersionWindows;
  routines: RoutineAction[];
  ventilation: VentilationAdvice;
  purifierSizing: PurifierSizing;
  indoorHacks: IndoorHack[];
  alternatives: SustainableAlternative[];
  impact: ImpactSummary;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotResponse {
  answer: string;
  provider: 'gemini' | 'deterministic-grounded';
  model: string;
  highlights: string[];
  directImpactNote: string;
}

