import type {
  AirQualitySnapshot,
  AqiClassification,
  AssistantPlan,
  DispersionWindows,
  HourlyAirQualityPoint,
  HouseholdProfile,
  ImpactSummary,
  IndoorHack,
  InversionRisk,
  PurifierSizing,
  RoutineAction,
  SustainableAlternative,
  VentilationAdvice,
} from './types.js';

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

const INFILTRATION_FACTOR: Record<HouseholdProfile['housingSeal'], number> = {
  drafty: 0.74,
  standard: 0.52,
  well_sealed: 0.34,
};

const COOKING_INDOOR_SPIKE_UGM3: Record<HouseholdProfile['cookingFuel'], number> = {
  biomass_wood: 58,
  gas_lpg: 18,
  induction_electric: 4,
};

const HEATING_INDOOR_SPIKE_UGM3: Record<HouseholdProfile['heatingSource'], number> = {
  none: 0,
  electric_heat_pump: 0,
  space_heater_resistive: 2,
  gas_radiator: 10,
  wood_coal_stove: 42,
};

function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Converts PM2.5 concentration (ug/m3) into approximate US EPA AQI when an upstream value is missing.
 */
export function pm25ToUsAqi(pm25: number): number {
  const c = Math.max(0, pm25);
  const breakpoints: Array<[number, number, number, number]> = [
    [0, 12.0, 0, 50],
    [12.1, 35.4, 51, 100],
    [35.5, 55.4, 101, 150],
    [55.5, 150.4, 151, 200],
    [150.5, 250.4, 201, 300],
    [250.5, 500.4, 301, 500],
  ];
  for (const [cLow, cHigh, iLow, iHigh] of breakpoints) {
    if (c <= cHigh) {
      return Math.round(((iHigh - iLow) / (cHigh - cLow)) * (c - cLow) + iLow);
    }
  }
  return 500;
}

/**
 * Evaluates winter thermal-inversion trapping risk from wind, boundary layer height, temperature, and humidity.
 */
export function computeInversionRisk(point: HourlyAirQualityPoint): InversionRisk {
  let score = 0;
  const drivers: string[] = [];

  if (point.windKmh < 5) {
    score += 35;
    drivers.push(`calm winds (${roundTo(point.windKmh, 1)} km/h)`);
  } else if (point.windKmh < 10) {
    score += 22;
    drivers.push(`light winds (${roundTo(point.windKmh, 1)} km/h)`);
  } else if (point.windKmh < 15) {
    score += 10;
  }

  if (point.boundaryLayerM < 250) {
    score += 35;
    drivers.push(`shallow mixing lid (${Math.round(point.boundaryLayerM)} m)`);
  } else if (point.boundaryLayerM < 450) {
    score += 20;
    drivers.push(`compressed boundary layer (${Math.round(point.boundaryLayerM)} m)`);
  } else if (point.boundaryLayerM < 700) {
    score += 8;
  }

  if (point.tempC <= 10) {
    score += 18;
    drivers.push(`cold surface air (${roundTo(point.tempC, 1)}°C)`);
  } else if (point.tempC <= 16) {
    score += 10;
  }

  if (point.humidityPct >= 75) {
    score += 12;
    drivers.push(`high moisture trapping (${Math.round(point.humidityPct)}%)`);
  } else if (point.humidityPct >= 60) {
    score += 6;
  }

  const clampedScore = clamp(score, 0, 100);
  const level: InversionRisk['level'] =
    clampedScore >= 72
      ? 'Severe'
      : clampedScore >= 50
        ? 'High'
        : clampedScore >= 28
          ? 'Moderate'
          : 'Low';

  const reason =
    drivers.length > 0
      ? `Pollutants are trapped near street level due to ${drivers.join(', ')}.`
      : 'Atmospheric mixing and wind speed allow healthy pollutant dispersion.';

  return { level, score: clampedScore, reason };
}

/**
 * Classifies AQI severity with color-blind-safe labels and household vulnerability adjustments.
 */
export function classifyAirQuality(
  usAqi: number,
  profile: HouseholdProfile,
): AqiClassification {
  const isSensitiveHousehold =
    profile.hasChildren || profile.hasElderly || profile.hasRespiratoryCondition;
  const vulnerableMultiplier = isSensitiveHousehold ? 0.65 : 1.0;

  if (usAqi <= 50) {
    return {
      tier: 'good',
      label: 'Good',
      accessibleTag: '[Level 1 - Safe]',
      guidance: isSensitiveHousehold
        ? 'Air is clean for children and seniors. Ideal for outdoor walks and brief window ventilation.'
        : 'Clean urban air. Normal outdoor activities and cross-ventilation are safe.',
      vulnerableMultiplier,
    };
  }
  if (usAqi <= 100) {
    return {
      tier: 'moderate',
      label: 'Moderate',
      accessibleTag: '[Level 2 - Caution]',
      guidance: isSensitiveHousehold
        ? 'Keep strenuous outdoor play brief for children/seniors and prefer midday dispersion hours.'
        : 'Acceptable for most people; monitor traffic-corridor exposure during rush hours.',
      vulnerableMultiplier,
    };
  }
  if (usAqi <= 150) {
    return {
      tier: 'sensitive',
      label: 'Unhealthy for Sensitive Groups',
      accessibleTag: '[Level 3 - Sensitive Alert]',
      guidance: isSensitiveHousehold
        ? 'Shift school walks and senior errands to midday peak dispersion; run indoor HEPA/DIY filtration.'
        : 'Reduce prolonged vigorous outdoor exertion near busy roads.',
      vulnerableMultiplier,
    };
  }
  if (usAqi <= 200) {
    return {
      tier: 'unhealthy',
      label: 'Unhealthy',
      accessibleTag: '[Level 4 - Unhealthy]',
      guidance:
        'Keep windows sealed, run indoor air filtration continuously, and wear a snug N95/FFP2 mask outdoors.',
      vulnerableMultiplier,
    };
  }
  if (usAqi <= 300) {
    return {
      tier: 'very_unhealthy',
      label: 'Very Unhealthy Winter Smog',
      accessibleTag: '[Level 5 - Severe Smog]',
      guidance:
        'Avoid non-essential outdoor trips. Create one sealed clean-air room for children, seniors, and sleeping.',
      vulnerableMultiplier,
    };
  }
  return {
    tier: 'hazardous',
    label: 'Hazardous Emergency',
    accessibleTag: '[Level 6 - Hazardous]',
    guidance:
      'Emergency smog conditions. Stay indoors with filtration on high, seal drafts, and eliminate all indoor combustion.',
    vulnerableMultiplier,
  };
}

/**
 * Finds the best 3-hour dispersion window and worst smog-trap window over the next 24 hours.
 */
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

/**
 * Estimates baseline indoor PM2.5 and issues a context-aware ventilation decision.
 */
export function computeVentilationAdvice(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  windows: DispersionWindows,
): VentilationAdvice {
  const outdoorPm25 = snapshot.current.pm25;
  const infiltration = INFILTRATION_FACTOR[profile.housingSeal];
  const indoorSource =
    COOKING_INDOOR_SPIKE_UGM3[profile.cookingFuel] +
    HEATING_INDOOR_SPIKE_UGM3[profile.heatingSource];
  const purifierFactor = profile.hasHepaPurifier ? 0.42 : 1.0;

  const estimatedIndoorPm25 = roundTo(
    (outdoorPm25 * infiltration + indoorSource) * purifierFactor,
    1,
  );

  if (outdoorPm25 <= 30 && estimatedIndoorPm25 >= outdoorPm25 + 3) {
    return {
      action: 'CROSS_VENTILATE',
      headline: 'Open Opposite Windows for 20 Minutes',
      explanation: `Outdoor air (${roundTo(outdoorPm25, 0)} ug/m3) is cleaner than your indoor estimate (${estimatedIndoorPm25} ug/m3) from indoor cooking/heating buildup.`,
      estimatedIndoorPm25,
      outdoorPm25: roundTo(outdoorPm25, 1),
      safeWindowHours: windows.bestWindowLabel,
    };
  }

  if (estimatedIndoorPm25 > outdoorPm25 + 10 && outdoorPm25 <= 80) {
    return {
      action: 'BRIEF_PURGE',
      headline: 'Run 10-Minute Kitchen Exhaust & Brief Purge',
      explanation: `Indoor combustion sources push estimated indoor PM2.5 (${estimatedIndoorPm25} ug/m3) above outdoor levels. Purge briefly right after cooking, then close up.`,
      estimatedIndoorPm25,
      outdoorPm25: roundTo(outdoorPm25, 1),
      safeWindowHours: windows.bestWindowLabel,
    };
  }

  return {
    action: 'KEEP_SEALED',
    headline: 'Keep Windows Sealed & Filter Indoors',
    explanation: `Outdoor winter smog (${roundTo(outdoorPm25, 0)} ug/m3) is much worse than filtered indoor air (${estimatedIndoorPm25} ug/m3). Wait for the ${windows.bestWindowLabel} dispersion window (${windows.bestWindowAvgPm25} ug/m3) if airing out is essential.`,
    estimatedIndoorPm25,
    outdoorPm25: roundTo(outdoorPm25, 1),
    safeWindowHours: windows.bestWindowLabel,
  };
}

/**
 * Calculates required Clean Air Delivery Rate (CADR) and DIY Corsi-Rosenthal filter impact.
 */
export function computePurifierSizing(
  outdoorPm25: number,
  profile: HouseholdProfile,
): PurifierSizing {
  const ceilingHeightM = 2.7;
  const roomVolumeM3 = roundTo(profile.roomAreaSqm * ceilingHeightM, 1);
  const targetAch = outdoorPm25 > 100 ? 5 : 4;
  const recommendedCadrM3h = Math.round(roomVolumeM3 * targetAch);
  const estimatedTimeToHalfPm25Min = Math.round((Math.LN2 / targetAch) * 60);
  const diyCorsiRosenthalCostUsd = profile.roomAreaSqm > 40 ? 45 : 32;

  const currentIndoor =
    outdoorPm25 * INFILTRATION_FACTOR[profile.housingSeal] +
    COOKING_INDOOR_SPIKE_UGM3[profile.cookingFuel] * 0.6;
  const projectedIndoorPm25WithFilter = roundTo(Math.max(4, currentIndoor * 0.32), 1);

  return {
    roomVolumeM3,
    recommendedCadrM3h,
    targetAch,
    estimatedTimeToHalfPm25Min,
    diyCorsiRosenthalCostUsd,
    projectedIndoorPm25WithFilter,
  };
}

/**
 * Generates tailored daily routines aligned with hourly dispersion and household constraints.
 */
export function buildDailyRoutines(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  windows: DispersionWindows,
): RoutineAction[] {
  const pm25 = snapshot.current.pm25;
  const isHighSmog = pm25 >= 55;
  const vulnerable =
    profile.hasChildren || profile.hasElderly || profile.hasRespiratoryCondition;

  const routines: RoutineAction[] = [];

  routines.push({
    id: 'morning-commute-shift',
    timeWindow: windows.worstWindowLabel,
    period: 'Morning',
    title:
      profile.commuteMode === 'car_petrol' || profile.commuteMode === 'two_wheeler'
        ? 'Replace solo vehicle commute with transit/carpool & fit N95'
        : 'Delay sensitive outdoor trips past morning thermal inversion',
    category: 'commute',
    rationale: `Morning rush overlaps with ${snapshot.inversionRisk.level.toLowerCase()} inversion trapping (${windows.worstWindowAvgPm25} ug/m3 avg).`,
    impactBadge:
      profile.commuteMode === 'car_petrol'
        ? `-${roundTo(profile.commuteKmRoundTrip * 0.144, 1)} kg CO2e/day`
        : '-38% inhaled PM2.5',
    priority: isHighSmog || vulnerable ? 'critical' : 'recommended',
    pm25ReductionPct: profile.commuteMode === 'two_wheeler' ? 45 : 34,
    co2SavedKgPerDay:
      profile.commuteMode === 'car_petrol'
        ? roundTo(profile.commuteKmRoundTrip * 0.144, 2)
        : profile.commuteMode === 'two_wheeler'
          ? roundTo(profile.commuteKmRoundTrip * 0.047, 2)
          : 0,
  });

  routines.push({
    id: 'midday-dispersion-window',
    timeWindow: windows.bestWindowLabel,
    period: 'Midday Window',
    title: vulnerable
      ? 'Schedule children/senior outdoor walks & school-run errands here'
      : 'Use peak atmospheric mixing window for errands & exercise',
    category: 'outdoor',
    rationale: `Solar heating lifts the mixing lid, dropping PM2.5 to ~${windows.bestWindowAvgPm25} ug/m3 during ${windows.bestWindowLabel}.`,
    impactBadge: '-44% lung dose vs morning',
    priority: 'recommended',
    pm25ReductionPct: 44,
    co2SavedKgPerDay: 0.3,
  });

  routines.push({
    id: 'clean-cooking-venting',
    timeWindow: '18:00–20:00',
    period: 'Evening Peak',
    title:
      profile.cookingFuel === 'biomass_wood'
        ? 'Shift evening cooking to clean electric/LPG & cover pots'
        : 'Cook with lids on, low-smoke methods & active hood/fan exhaust',
    category: 'cooking_heating',
    rationale:
      profile.cookingFuel === 'induction_electric'
        ? 'Induction avoids NO2 and combustion soot inside a sealed winter home.'
        : 'Evening indoor cooking adds PM2.5 + NO2 right as outdoor winter smog spikes again.',
    impactBadge:
      profile.cookingFuel === 'biomass_wood' ? '-72% indoor soot' : '-28% indoor PM2.5',
    priority: profile.cookingFuel !== 'induction_electric' || isHighSmog ? 'critical' : 'optional',
    pm25ReductionPct: profile.cookingFuel === 'biomass_wood' ? 72 : 28,
    co2SavedKgPerDay: profile.cookingFuel === 'biomass_wood' ? 2.1 : 0.65,
  });

  routines.push({
    id: 'overnight-clean-room',
    timeWindow: '21:30–06:30',
    period: 'Overnight',
    title: profile.hasHepaPurifier
      ? 'Run bedroom HEPA on medium-quiet + seal window/door gaps'
      : 'Create 1 sealed sleeping sanctuary with damp-towel draft blocks',
    category: 'indoor',
    rationale:
      'Overnight boundary-layer collapse traps winter smog for 8+ hours while your family breathes steadily during sleep.',
    impactBadge: '-52% sleep PM2.5 dose',
    priority: isHighSmog || vulnerable ? 'critical' : 'recommended',
    pm25ReductionPct: 52,
    co2SavedKgPerDay: 0,
  });

  return routines;
}

/**
 * Returns budget-matched indoor air quality hacks ranked by impact.
 */
export function buildIndoorHacks(
  profile: HouseholdProfile,
  sizing: PurifierSizing,
): IndoorHack[] {
  const allHacks: IndoorHack[] = [
    {
      id: 'wet-mop-not-sweep',
      title: 'Wet-Mop Floors Instead of Dry Sweeping',
      costTier: 'zero_cost',
      setupMinutes: 10,
      expectedPm25DropPct: 18,
      whyItWorks:
        'Dry brooms and unsealed vacuums re-suspend settled heavy-metal and soot particles into breathing height for hours.',
      steps: [
        'Use a damp microfiber mop or wet cloth every evening during severe smog.',
        'Wipe window sills and shoe racks near the entrance where coarse PM10 settles.',
      ],
    },
    {
      id: 'door-window-draft-seal',
      title: 'Damp-Towel & Foam Weather-Strip Door Seals',
      costTier: 'zero_cost',
      setupMinutes: 15,
      expectedPm25DropPct: profile.housingSeal === 'drafty' ? 32 : 20,
      whyItWorks:
        'Cutting uncontrolled air infiltration during evening temperature inversions prevents outdoor PM2.5 from equalizing indoors.',
      steps: [
        'Place rolled damp towels along bottom gaps of exterior doors after 18:00.',
        'Prioritize sealing the room where children or seniors sleep.',
      ],
    },
    {
      id: 'kitchen-capture-protocol',
      title: 'Lid-On Cooking + Cross-Draft Capture',
      costTier: 'zero_cost',
      setupMinutes: 5,
      expectedPm25DropPct: 24,
      whyItWorks:
        'Covering pans reduces cooking aerosol release and shortens burner runtime, cutting both indoor PM2.5 and NO2.',
      steps: [
        'Run kitchen exhaust fan 5 minutes before lighting the stove and 10 minutes after.',
        'Avoid high-temperature pan frying during severe smog advisories; favor steaming or pressure cooking.',
      ],
    },
    {
      id: 'diy-corsi-rosenthal',
      title: `DIY Box-Fan MERV-13 Air Purifier (${sizing.recommendedCadrM3h} m3/h target)`,
      costTier: 'low_cost',
      setupMinutes: 25,
      expectedPm25DropPct: 62,
      whyItWorks: `A standard box fan sealed to MERV-13 furnace filters delivers HEPA-class particle capture (~$${sizing.diyCorsiRosenthalCostUsd}) and halves PM2.5 in ~${sizing.estimatedTimeToHalfPm25Min} min.`,
      steps: [
        'Tape a 20x20 MERV-13 filter tightly to the intake side of a box fan (arrows pointing toward fan).',
        'Run continuously on medium speed in your closed living/sleeping room.',
        'Replace filter every 2–3 winter months when grey with soot.',
      ],
    },
    {
      id: 'hepa-clean-air-zone',
      title: 'Dedicated True-HEPA Clean-Air Bedroom Setup',
      costTier: 'moderate_upgrade',
      setupMinutes: 20,
      expectedPm25DropPct: 68,
      whyItWorks:
        'Sizing a True-HEPA unit for 5 air changes/hour drops indoor PM2.5 to WHO-safe ranges even when outdoor AQI exceeds 250.',
      steps: [
        `Select a unit rated for at least ${sizing.recommendedCadrM3h} m3/h CADR with zero-ozone ionizer disabled.`,
        'Place 30 cm away from walls and run 24/7 on auto/medium during winter smog months.',
      ],
    },
  ];

  const tierRank: Record<HouseholdProfile['budgetTier'], number> = {
    zero_cost: 0,
    low_cost: 1,
    moderate_upgrade: 2,
  };
  const maxRank = tierRank[profile.budgetTier];

  return allHacks.filter((hack) => tierRank[hack.costTier] <= maxRank);
}

/**
 * Generates tailored sustainable alternatives and explains their direct health + emission impact.
 */
export function buildSustainableAlternatives(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): SustainableAlternative[] {
  const alternatives: SustainableAlternative[] = [];
  const kmWeek = Math.max(5, profile.commuteKmRoundTrip) * 5;

  if (profile.commuteMode === 'car_petrol') {
    const co2Saved = roundTo(kmWeek * (0.192 - 0.048), 1);
    const pmPrevented = roundTo(kmWeek * 0.045, 1);
    alternatives.push({
      id: 'alt-commute-transit',
      domain: 'commute',
      currentHabit: `Solo petrol/diesel car (${profile.commuteKmRoundTrip} km/day)`,
      alternative: 'Metro / electric bus 3+ days/wk or 3-person neighborhood carpool',
      feasibilityNote: 'Pair with an N95 mask on platform walks during morning inversion.',
      weeklyCo2SavedKg: co2Saved,
      weeklyPm25PreventedGrams: pmPrevented,
      weeklyLungDoseSavedUg: roundTo(snapshot.current.pm25 * 2.1, 0),
      explanation: `Eliminates ${co2Saved} kg/wk tailpipe CO2e and ${pmPrevented} g/wk local tire/exhaust PM2.5 right along school & residential streets.`,
    });
  } else if (profile.commuteMode === 'two_wheeler') {
    const co2Saved = roundTo(kmWeek * (0.095 - 0.035), 1);
    const pmPrevented = roundTo(kmWeek * 0.06, 1);
    alternatives.push({
      id: 'alt-two-wheeler-ev',
      domain: 'commute',
      currentHabit: `Fuel two-wheeler (${profile.commuteKmRoundTrip} km/day)`,
      alternative: 'Switch to public transit / e-scooter + sealed N95/FFP2 respirator',
      feasibilityNote: 'Two-wheeler riders inhale 2–3x higher roadside PM2.5 & NO2 than enclosed transit.',
      weeklyCo2SavedKg: co2Saved,
      weeklyPm25PreventedGrams: pmPrevented,
      weeklyLungDoseSavedUg: roundTo(snapshot.current.pm25 * 3.4, 0),
      explanation: `Cuts rider lung dose dramatically while removing ${pmPrevented} g/wk of high-NOx two-stroke/four-stroke urban emissions.`,
    });
  } else {
    alternatives.push({
      id: 'alt-errand-consolidation',
      domain: 'commute',
      currentHabit: 'Daily short trips during peak smog hours',
      alternative: 'Batch weekly errands into midday low-smog window + neighborhood shared delivery',
      feasibilityNote: 'Zero extra equipment needed; works for WFH & transit households.',
      weeklyCo2SavedKg: 4.8,
      weeklyPm25PreventedGrams: 1.4,
      weeklyLungDoseSavedUg: roundTo(snapshot.current.pm25 * 1.4, 0),
      explanation: 'Reduces cold-start vehicle trips in your neighborhood and avoids peak roadside PM2.5 inhalation.',
    });
  }

  if (profile.cookingFuel === 'biomass_wood') {
    alternatives.push({
      id: 'alt-clean-cooking',
      domain: 'cooking',
      currentHabit: 'Biomass / solid-fuel cooking indoors',
      alternative: 'Electric induction / clean LPG + pressure-cooker batch meals',
      feasibilityNote: 'Single induction burner reduces fuel cost per meal in most urban grids.',
      weeklyCo2SavedKg: 14.5,
      weeklyPm25PreventedGrams: 48.0,
      weeklyLungDoseSavedUg: 1450,
      explanation: 'Stops dense indoor soot spikes that expose families to 4–10x WHO limits inside the kitchen.',
    });
  } else if (profile.cookingFuel === 'gas_lpg') {
    alternatives.push({
      id: 'alt-induction-hybrid',
      domain: 'cooking',
      currentHabit: 'Open-flame gas/LPG for all boiling & simmering',
      alternative: 'Electric kettle + single induction plate for tea, rice & soups',
      feasibilityNote: 'Low-cost hybrid swap eliminates ~60% of indoor NO2 & ultrafine gas flame aerosols.',
      weeklyCo2SavedKg: 4.6,
      weeklyPm25PreventedGrams: 3.2,
      weeklyLungDoseSavedUg: 320,
      explanation: 'Keeps indoor NO2 and combustion moisture low when windows must remain sealed against winter smog.',
    });
  }

  if (profile.heatingSource === 'wood_coal_stove' || profile.heatingSource === 'gas_radiator') {
    alternatives.push({
      id: 'alt-clean-heating',
      domain: 'heating',
      currentHabit:
        profile.heatingSource === 'wood_coal_stove'
          ? 'Wood / coal space heating'
          : 'Unvented gas heating',
      alternative: 'Targeted infrared/heat-pump warmth + thermal curtains & layered clothing',
      feasibilityNote: 'Heat only occupied bedrooms at night rather than the full home.',
      weeklyCo2SavedKg: 18.2,
      weeklyPm25PreventedGrams: 62.0,
      weeklyLungDoseSavedUg: 980,
      explanation: 'Eliminates neighborhood chimney smoke that worsens winter inversion smog for the whole block.',
    });
  }

  alternatives.push({
    id: 'alt-zero-leaf-burning',
    domain: 'community',
    currentHabit: 'Dry leaf / garden waste burning or diesel backup idling',
    alternative: 'Apartment leaf-composting bin + idle-free school drop-off pledge',
    feasibilityNote: 'High-leverage community action with zero household cost.',
    weeklyCo2SavedKg: 6.4,
    weeklyPm25PreventedGrams: 26.5,
    weeklyLungDoseSavedUg: roundTo(snapshot.current.pm25 * 0.9, 0),
    explanation: 'Open winter leaf burning produces 10x more PM2.5 per kg than car exhaust right inside residential alleys.',
  });

  return alternatives;
}

/**
 * Computes direct personal lung-dose savings and neighborhood emission reductions.
 */
export function computeImpactSummary(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  ventilation: VentilationAdvice,
  purifierSizing: PurifierSizing,
  alternatives: SustainableAlternative[],
  communityFamilies = 250,
): ImpactSummary {
  const breathingRateM3Day = 14.5;
  const outdoorHoursBaseline = profile.commuteMode === 'wfh' ? 1.5 : 3.0;
  const indoorHoursBaseline = 24 - outdoorHoursBaseline;

  const baselineDailyDoseUg = roundTo(
    ((snapshot.current.pm25 * outdoorHoursBaseline +
      ventilation.estimatedIndoorPm25 * indoorHoursBaseline) /
      24) *
      breathingRateM3Day,
    0,
  );

  const optimizedOutdoorHours = Math.max(0.8, outdoorHoursBaseline * 0.65);
  const outdoorMaskFactor = snapshot.current.pm25 >= 55 ? 0.35 : 0.75;
  const optimizedOutdoorPm = snapshot.current.pm25 * outdoorMaskFactor;
  const optimizedIndoorPm =
    profile.budgetTier === 'zero_cost'
      ? ventilation.estimatedIndoorPm25 * 0.75
      : purifierSizing.projectedIndoorPm25WithFilter;

  const optimizedDailyDoseUg = roundTo(
    ((optimizedOutdoorPm * optimizedOutdoorHours +
      optimizedIndoorPm * (24 - optimizedOutdoorHours)) /
      24) *
      breathingRateM3Day,
    0,
  );

  const doseReductionUg = Math.max(0, roundTo(baselineDailyDoseUg - optimizedDailyDoseUg, 0));
  const doseReductionPct =
    baselineDailyDoseUg > 0
      ? roundTo((doseReductionUg / baselineDailyDoseUg) * 100, 1)
      : 0;

  // Berkeley Earth approximation: ~319 ug inhaled PM2.5/day ~ 1 cigarette/day
  const equivalentCigarettesAvoidedPerWeek = roundTo((doseReductionUg * 7) / 319, 1);

  const sensitivityMultiplier =
    profile.hasChildren || profile.hasElderly || profile.hasRespiratoryCondition ? 0.65 : 1.0;
  const safeOutdoorMinutes = Math.round(
    clamp((4500 / Math.max(12, snapshot.current.pm25)) * sensitivityMultiplier, 10, 240),
  );

  const weeklyCo2SavedKg = roundTo(
    alternatives.reduce((sum, item) => sum + item.weeklyCo2SavedKg, 0),
    1,
  );
  const weeklyLocalPm25PreventedGrams = roundTo(
    alternatives.reduce((sum, item) => sum + item.weeklyPm25PreventedGrams, 0),
    1,
  );
  const weeklyNoxPreventedGrams = roundTo(weeklyLocalPm25PreventedGrams * 1.85, 1);

  const scaledFamilies = clamp(Math.round(communityFamilies), 10, 50000);
  const communityWeeklyCo2 = roundTo(weeklyCo2SavedKg * scaledFamilies, 0);
  const communityWeeklyPmKg = roundTo((weeklyLocalPm25PreventedGrams * scaledFamilies) / 1000, 1);
  // Typical passenger vehicle emits ~88 kg CO2e/week
  const equivalentCarsOffRoad = roundTo(communityWeeklyCo2 / 88, 1);

  return {
    personalHealth: {
      baselineDailyDoseUg,
      optimizedDailyDoseUg,
      doseReductionUg,
      doseReductionPct,
      equivalentCigarettesAvoidedPerWeek,
      safeOutdoorMinutes,
    },
    emissions: {
      weeklyCo2SavedKg,
      annualCo2SavedKg: roundTo(weeklyCo2SavedKg * 52, 0),
      weeklyLocalPm25PreventedGrams,
      weeklyNoxPreventedGrams,
    },
    communityProjection: {
      familiesCount: scaledFamilies,
      weeklyCo2SavedKg: communityWeeklyCo2,
      weeklyPm25PreventedKg: communityWeeklyPmKg,
      equivalentCarsOffRoad,
    },
  };
}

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

