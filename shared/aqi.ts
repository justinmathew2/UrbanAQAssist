import { clamp, roundTo } from './constants.js';
import type {
  AqiClassification,
  DispersionWindows,
  HourlyAirQualityPoint,
  HouseholdProfile,
  InversionRisk,
  SeverityTier,
} from './types.js';

const AQI_BREAKPOINTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 12.0, 0, 50],
  [12.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 150.4, 151, 200],
  [150.5, 250.4, 201, 300],
  [250.5, 500.4, 301, 500],
];

interface TierRule {
  maxAqi: number;
  tier: SeverityTier;
  label: string;
  accessibleTag: string;
  sensitiveGuidance: string;
  generalGuidance: string;
}

const AQI_TIER_RULES: ReadonlyArray<TierRule> = [
  {
    maxAqi: 50,
    tier: 'good',
    label: 'Good',
    accessibleTag: '[Level 1 - Safe]',
    sensitiveGuidance:
      'Air is clean for children and seniors. Ideal for outdoor walks and brief window ventilation.',
    generalGuidance: 'Clean urban air. Normal outdoor activities and cross-ventilation are safe.',
  },
  {
    maxAqi: 100,
    tier: 'moderate',
    label: 'Moderate',
    accessibleTag: '[Level 2 - Caution]',
    sensitiveGuidance:
      'Keep strenuous outdoor play brief for children/seniors and prefer midday dispersion hours.',
    generalGuidance:
      'Acceptable for most people; monitor traffic-corridor exposure during rush hours.',
  },
  {
    maxAqi: 150,
    tier: 'sensitive',
    label: 'Unhealthy for Sensitive Groups',
    accessibleTag: '[Level 3 - Sensitive Alert]',
    sensitiveGuidance:
      'Shift school walks and senior errands to midday peak dispersion; run indoor HEPA/DIY filtration.',
    generalGuidance: 'Reduce prolonged vigorous outdoor exertion near busy roads.',
  },
  {
    maxAqi: 200,
    tier: 'unhealthy',
    label: 'Unhealthy',
    accessibleTag: '[Level 4 - Unhealthy]',
    sensitiveGuidance:
      'Keep windows sealed, run indoor air filtration continuously, and wear a snug N95/FFP2 mask outdoors.',
    generalGuidance:
      'Keep windows sealed, run indoor air filtration continuously, and wear a snug N95/FFP2 mask outdoors.',
  },
  {
    maxAqi: 300,
    tier: 'very_unhealthy',
    label: 'Very Unhealthy Winter Smog',
    accessibleTag: '[Level 5 - Severe Smog]',
    sensitiveGuidance:
      'Avoid non-essential outdoor trips. Create one sealed clean-air room for children, seniors, and sleeping.',
    generalGuidance:
      'Avoid non-essential outdoor trips. Create one sealed clean-air room for children, seniors, and sleeping.',
  },
  {
    maxAqi: Number.POSITIVE_INFINITY,
    tier: 'hazardous',
    label: 'Hazardous Emergency',
    accessibleTag: '[Level 6 - Hazardous]',
    sensitiveGuidance:
      'Emergency smog conditions. Stay indoors with filtration on high, seal drafts, and eliminate all indoor combustion.',
    generalGuidance:
      'Emergency smog conditions. Stay indoors with filtration on high, seal drafts, and eliminate all indoor combustion.',
  },
];

interface InversionFactorRule {
  maxThreshold: number;
  points: number;
  label?: string;
}

function scoreThreshold(
  value: number,
  rules: ReadonlyArray<InversionFactorRule>,
): { points: number; label?: string } {
  for (const rule of rules) {
    if (value <= rule.maxThreshold) {
      return { points: rule.points, label: rule.label };
    }
  }
  return { points: 0 };
}

function resolveInversionLevel(score: number): InversionRisk['level'] {
  if (score >= 72) return 'Severe';
  if (score >= 50) return 'High';
  if (score >= 28) return 'Moderate';
  return 'Low';
}

/** Converts PM2.5 concentration (ug/m3) into US EPA AQI. */
export function pm25ToUsAqi(pm25: number): number {
  const c = Math.max(0, pm25);
  for (const [cLow, cHigh, iLow, iHigh] of AQI_BREAKPOINTS) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

/** Evaluates winter thermal-inversion trapping risk from meteorology and boundary layer height. */
export function computeInversionRisk(point: HourlyAirQualityPoint): InversionRisk {
  const factors = [
    scoreThreshold(point.windKmh, [
      { maxThreshold: 4.99, points: 35, label: `calm winds (${roundTo(point.windKmh, 1)} km/h)` },
      { maxThreshold: 9.99, points: 22, label: `light winds (${roundTo(point.windKmh, 1)} km/h)` },
      { maxThreshold: 14.99, points: 10 },
    ]),
    scoreThreshold(point.boundaryLayerM, [
      { maxThreshold: 249.99, points: 35, label: `shallow mixing lid (${Math.round(point.boundaryLayerM)} m)` },
      { maxThreshold: 449.99, points: 20, label: `compressed boundary layer (${Math.round(point.boundaryLayerM)} m)` },
      { maxThreshold: 699.99, points: 8 },
    ]),
    scoreThreshold(point.tempC, [
      { maxThreshold: 10, points: 18, label: `cold surface air (${roundTo(point.tempC, 1)}°C)` },
      { maxThreshold: 16, points: 10 },
    ]),
    scoreThreshold(-point.humidityPct, [
      { maxThreshold: -75, points: 12, label: `high moisture trapping (${Math.round(point.humidityPct)}%)` },
      { maxThreshold: -60, points: 6 },
    ]),
  ];

  const total = factors.reduce((sum, f) => sum + f.points, 0);
  const drivers = factors.map((f) => f.label).filter((v): v is string => Boolean(v));
  const score = clamp(total, 0, 100);
  const reason =
    drivers.length > 0
      ? `Pollutants are trapped near street level due to ${drivers.join(', ')}.`
      : 'Atmospheric mixing and wind speed allow healthy pollutant dispersion.';

  return { level: resolveInversionLevel(score), score, reason };
}

/** Classifies AQI severity using a uniform rule table and household sensitivity multiplier. */
export function classifyAirQuality(
  usAqi: number,
  profile: HouseholdProfile,
): AqiClassification {
  const isSensitiveHousehold =
    profile.hasChildren || profile.hasElderly || profile.hasRespiratoryCondition;
  const vulnerableMultiplier = isSensitiveHousehold ? 0.65 : 1.0;

  const matched = AQI_TIER_RULES.find((rule) => usAqi <= rule.maxAqi) ?? AQI_TIER_RULES[5];
  return {
    tier: matched.tier,
    label: matched.label,
    accessibleTag: matched.accessibleTag,
    guidance: isSensitiveHousehold ? matched.sensitiveGuidance : matched.generalGuidance,
    vulnerableMultiplier,
  };
}

/** Slides a 3-hour window across the 24-hour forecast to locate best and worst PM2.5 intervals. */
export function findDispersionWindows(hourly: HourlyAirQualityPoint[]): DispersionWindows {
  if (hourly.length < 3) {
    const single = hourly[0];
    return {
      bestWindowLabel: single ? single.hourLabel : '13:00–15:00',
      bestWindowAvgPm25: single ? roundTo(single.pm25, 1) : 35,
      worstWindowLabel: single ? single.hourLabel : '07:00–09:00',
      worstWindowAvgPm25: single ? roundTo(single.pm25, 1) : 95,
    };
  }

  let bestStart = 0;
  let bestAvg = Number.POSITIVE_INFINITY;
  let worstStart = 0;
  let worstAvg = Number.NEGATIVE_INFINITY;

  for (let i = 0; i <= hourly.length - 3; i += 1) {
    const avg = (hourly[i].pm25 + hourly[i + 1].pm25 + hourly[i + 2].pm25) / 3;
    if (avg < bestAvg) {
      bestAvg = avg;
      bestStart = i;
    }
    if (avg > worstAvg) {
      worstAvg = avg;
      worstStart = i;
    }
  }

  return {
    bestWindowLabel: `${hourly[bestStart].hourLabel}–${hourly[bestStart + 2].hourLabel}`,
    bestWindowAvgPm25: roundTo(bestAvg, 1),
    worstWindowLabel: `${hourly[worstStart].hourLabel}–${hourly[worstStart + 2].hourLabel}`,
    worstWindowAvgPm25: roundTo(worstAvg, 1),
  };
}
