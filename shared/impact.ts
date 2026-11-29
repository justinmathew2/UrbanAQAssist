import { ENVIRONMENTAL_CONSTANTS, clamp, roundTo } from './constants.js';
import type {
  AirQualitySnapshot,
  DispersionWindows,
  HouseholdProfile,
  ImpactSummary,
  PurifierSizing,
  RoutineAction,
  SustainableAlternative,
  VentilationAdvice,
} from './types.js';

function isVulnerableHousehold(profile: HouseholdProfile): boolean {
  return profile.hasChildren || profile.hasElderly || profile.hasRespiratoryCondition;
}

function computeCommuteCo2Savings(profile: HouseholdProfile): number {
  if (profile.commuteMode === 'car_petrol') {
    return roundTo(profile.commuteKmRoundTrip * 0.144, 2);
  }
  if (profile.commuteMode === 'two_wheeler') {
    return roundTo(profile.commuteKmRoundTrip * 0.047, 2);
  }
  return 0;
}

function buildMorningCommuteRoutine(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  windows: DispersionWindows,
  isHighSmog: boolean,
  vulnerable: boolean,
): RoutineAction {
  const isMotorized =
    profile.commuteMode === 'car_petrol' || profile.commuteMode === 'two_wheeler';
  const carBadge = `-${roundTo(profile.commuteKmRoundTrip * 0.144, 1)} kg CO2e/day`;
  const isPetrolCar = profile.commuteMode === 'car_petrol';

  return {
    id: 'morning-commute-shift',
    timeWindow: windows.worstWindowLabel,
    period: 'Morning',
    title: isMotorized
      ? 'Replace solo vehicle commute with transit/carpool & fit N95'
      : 'Delay sensitive outdoor trips past morning thermal inversion',
    category: 'commute',
    rationale: `Morning rush overlaps with ${snapshot.inversionRisk.level.toLowerCase()} inversion trapping (${windows.worstWindowAvgPm25} ug/m3 avg).`,
    impactBadge: isPetrolCar ? carBadge : '-38% inhaled PM2.5',
    priority: isHighSmog || vulnerable ? 'critical' : 'recommended',
    pm25ReductionPct: profile.commuteMode === 'two_wheeler' ? 45 : 34,
    co2SavedKgPerDay: computeCommuteCo2Savings(profile),
  };
}

function buildEveningCookingRoutine(
  profile: HouseholdProfile,
  isHighSmog: boolean,
): RoutineAction {
  const isBiomass = profile.cookingFuel === 'biomass_wood';
  const isInduction = profile.cookingFuel === 'induction_electric';
  return {
    id: 'clean-cooking-venting',
    timeWindow: '18:00–20:00',
    period: 'Evening Peak',
    title: isBiomass
      ? 'Shift evening cooking to clean electric/LPG & cover pots'
      : 'Cook with lids on, low-smoke methods & active hood/fan exhaust',
    category: 'cooking_heating',
    rationale: isInduction
      ? 'Induction avoids NO2 and combustion soot inside a sealed winter home.'
      : 'Evening indoor cooking adds PM2.5 + NO2 right as outdoor winter smog spikes again.',
    impactBadge: isBiomass ? '-72% indoor soot' : '-28% indoor PM2.5',
    priority: !isInduction || isHighSmog ? 'critical' : 'optional',
    pm25ReductionPct: isBiomass ? 72 : 28,
    co2SavedKgPerDay: isBiomass ? 2.1 : 0.65,
  };
}

function buildCarAlternative(
  commuteKmRoundTrip: number,
  kmWeek: number,
  pm25: number,
): SustainableAlternative {
  const co2Saved = roundTo(
    kmWeek *
      (ENVIRONMENTAL_CONSTANTS.carCo2KgPerKm -
        ENVIRONMENTAL_CONSTANTS.publicTransitCo2KgPerKm),
    1,
  );
  const pmPrevented = roundTo(kmWeek * 0.045, 1);
  return {
    id: 'alt-commute-transit',
    domain: 'commute',
    currentHabit: `Solo petrol/diesel car (${commuteKmRoundTrip} km/day)`,
    alternative: 'Metro / electric bus 3+ days/wk or 3-person neighborhood carpool',
    feasibilityNote: 'Pair with an N95 mask on platform walks during morning inversion.',
    weeklyCo2SavedKg: co2Saved,
    weeklyPm25PreventedGrams: pmPrevented,
    weeklyLungDoseSavedUg: roundTo(pm25 * 2.1, 0),
    explanation: `Eliminates ${co2Saved} kg/wk tailpipe CO2e and ${pmPrevented} g/wk local tire/exhaust PM2.5 right along school & residential streets.`,
  };
}

function buildTwoWheelerAlternative(
  commuteKmRoundTrip: number,
  kmWeek: number,
  pm25: number,
): SustainableAlternative {
  const co2Saved = roundTo(
    kmWeek * (ENVIRONMENTAL_CONSTANTS.twoWheelerCo2KgPerKm - 0.035),
    1,
  );
  const pmPrevented = roundTo(kmWeek * 0.06, 1);
  return {
    id: 'alt-two-wheeler-ev',
    domain: 'commute',
    currentHabit: `Fuel two-wheeler (${commuteKmRoundTrip} km/day)`,
    alternative: 'Switch to public transit / e-scooter + sealed N95/FFP2 respirator',
    feasibilityNote:
      'Two-wheeler riders inhale 2–3x higher roadside PM2.5 & NO2 than enclosed transit.',
    weeklyCo2SavedKg: co2Saved,
    weeklyPm25PreventedGrams: pmPrevented,
    weeklyLungDoseSavedUg: roundTo(pm25 * 3.4, 0),
    explanation: `Cuts rider lung dose dramatically while removing ${pmPrevented} g/wk of high-NOx two-stroke/four-stroke urban emissions.`,
  };
}

function buildCommuteAlternative(
  profile: HouseholdProfile,
  pm25: number,
): SustainableAlternative {
  const kmWeek = Math.max(5, profile.commuteKmRoundTrip) * 5;
  if (profile.commuteMode === 'car_petrol') {
    return buildCarAlternative(profile.commuteKmRoundTrip, kmWeek, pm25);
  }
  if (profile.commuteMode === 'two_wheeler') {
    return buildTwoWheelerAlternative(profile.commuteKmRoundTrip, kmWeek, pm25);
  }
  return {
    id: 'alt-errand-consolidation',
    domain: 'commute',
    currentHabit: 'Daily short trips during peak smog hours',
    alternative:
      'Batch weekly errands into midday low-smog window + neighborhood shared delivery',
    feasibilityNote: 'Zero extra equipment needed; works for WFH & transit households.',
    weeklyCo2SavedKg: 4.8,
    weeklyPm25PreventedGrams: 1.4,
    weeklyLungDoseSavedUg: roundTo(pm25 * 1.4, 0),
    explanation:
      'Reduces cold-start vehicle trips in your neighborhood and avoids peak roadside PM2.5 inhalation.',
  };
}

function buildCookingAlternative(
  cookingFuel: HouseholdProfile['cookingFuel'],
): SustainableAlternative | null {
  if (cookingFuel === 'biomass_wood') {
    return {
      id: 'alt-clean-cooking',
      domain: 'cooking',
      currentHabit: 'Biomass / solid-fuel cooking indoors',
      alternative: 'Electric induction / clean LPG + pressure-cooker batch meals',
      feasibilityNote: 'Single induction burner reduces fuel cost per meal in most urban grids.',
      weeklyCo2SavedKg: 14.5,
      weeklyPm25PreventedGrams: 48.0,
      weeklyLungDoseSavedUg: 1450,
      explanation:
        'Stops dense indoor soot spikes that expose families to 4–10x WHO limits inside the kitchen.',
    };
  }
  if (cookingFuel === 'gas_lpg') {
    return {
      id: 'alt-induction-hybrid',
      domain: 'cooking',
      currentHabit: 'Open-flame gas/LPG for all boiling & simmering',
      alternative: 'Electric kettle + single induction plate for tea, rice & soups',
      feasibilityNote:
        'Low-cost hybrid swap eliminates ~60% of indoor NO2 & ultrafine gas flame aerosols.',
      weeklyCo2SavedKg: 4.6,
      weeklyPm25PreventedGrams: 3.2,
      weeklyLungDoseSavedUg: 320,
      explanation:
        'Keeps indoor NO2 and combustion moisture low when windows must remain sealed against winter smog.',
    };
  }
  return null;
}

/** Generates tailored daily routines aligned with hourly dispersion and household constraints. */
export function buildDailyRoutines(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  windows: DispersionWindows,
): RoutineAction[] {
  const isHighSmog =
    snapshot.current.pm25 >= ENVIRONMENTAL_CONSTANTS.highSmogPm25Threshold;
  const vulnerable = isVulnerableHousehold(profile);

  return [
    buildMorningCommuteRoutine(snapshot, profile, windows, isHighSmog, vulnerable),
    {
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
    },
    buildEveningCookingRoutine(profile, isHighSmog),
    {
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
    },
  ];
}

/** Generates sustainable alternatives tailored to commute, cooking, heating, and neighborhood habits. */
export function buildSustainableAlternatives(
  profile: HouseholdProfile,
  snapshot: AirQualitySnapshot,
): SustainableAlternative[] {
  const pm25 = snapshot.current.pm25;
  const alternatives: SustainableAlternative[] = [buildCommuteAlternative(profile, pm25)];
  const cookingAlt = buildCookingAlternative(profile.cookingFuel);
  if (cookingAlt) {
    alternatives.push(cookingAlt);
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
      explanation:
        'Eliminates neighborhood chimney smoke that worsens winter inversion smog for the whole block.',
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
    weeklyLungDoseSavedUg: roundTo(pm25 * 0.9, 0),
    explanation:
      'Open winter leaf burning produces 10x more PM2.5 per kg than car exhaust right inside residential alleys.',
  });

  return alternatives;
}

function computePersonalHealthMetrics(
  outdoorPm25: number,
  profile: HouseholdProfile,
  ventilation: VentilationAdvice,
  purifierSizing: PurifierSizing,
): ImpactSummary['personalHealth'] {
  const outdoorHoursBaseline = profile.commuteMode === 'wfh' ? 1.5 : 3.0;
  const baselineDailyDoseUg = roundTo(
    ((outdoorPm25 * outdoorHoursBaseline +
      ventilation.estimatedIndoorPm25 * (24 - outdoorHoursBaseline)) /
      24) *
      ENVIRONMENTAL_CONSTANTS.dailyBreathingRateM3,
    0,
  );

  const optimizedOutdoorHours = Math.max(0.8, outdoorHoursBaseline * 0.65);
  const outdoorMaskFactor =
    outdoorPm25 >= ENVIRONMENTAL_CONSTANTS.highSmogPm25Threshold ? 0.35 : 0.75;
  const optimizedIndoorPm =
    profile.budgetTier === 'zero_cost'
      ? ventilation.estimatedIndoorPm25 * 0.75
      : purifierSizing.projectedIndoorPm25WithFilter;
  const optimizedDailyDoseUg = roundTo(
    ((outdoorPm25 * outdoorMaskFactor * optimizedOutdoorHours +
      optimizedIndoorPm * (24 - optimizedOutdoorHours)) /
      24) *
      ENVIRONMENTAL_CONSTANTS.dailyBreathingRateM3,
    0,
  );

  const doseReductionUg = Math.max(0, roundTo(baselineDailyDoseUg - optimizedDailyDoseUg, 0));
  const doseReductionPct =
    baselineDailyDoseUg > 0 ? roundTo((doseReductionUg / baselineDailyDoseUg) * 100, 1) : 0;

  return {
    baselineDailyDoseUg,
    optimizedDailyDoseUg,
    doseReductionUg,
    doseReductionPct,
    equivalentCigarettesAvoidedPerWeek: roundTo(
      (doseReductionUg * 7) / ENVIRONMENTAL_CONSTANTS.cigaretteEquivalentDailyUg,
      1,
    ),
    safeOutdoorMinutes: Math.round(
      clamp(
        (4500 / Math.max(12, outdoorPm25)) *
          (isVulnerableHousehold(profile) ? 0.65 : 1.0),
        10,
        240,
      ),
    ),
  };
}

/** Computes direct personal lung-dose savings and neighborhood emission reductions. */
export function computeImpactSummary(
  snapshot: AirQualitySnapshot,
  profile: HouseholdProfile,
  ventilation: VentilationAdvice,
  purifierSizing: PurifierSizing,
  alternatives: SustainableAlternative[],
  communityFamilies = 250,
): ImpactSummary {
  const weeklyCo2SavedKg = roundTo(
    alternatives.reduce((sum, item) => sum + item.weeklyCo2SavedKg, 0),
    1,
  );
  const weeklyLocalPm25PreventedGrams = roundTo(
    alternatives.reduce((sum, item) => sum + item.weeklyPm25PreventedGrams, 0),
    1,
  );
  const scaledFamilies = clamp(Math.round(communityFamilies), 10, 50000);
  const communityWeeklyCo2 = roundTo(weeklyCo2SavedKg * scaledFamilies, 0);

  return {
    personalHealth: computePersonalHealthMetrics(
      snapshot.current.pm25,
      profile,
      ventilation,
      purifierSizing,
    ),
    emissions: {
      weeklyCo2SavedKg,
      annualCo2SavedKg: roundTo(weeklyCo2SavedKg * 52, 0),
      weeklyLocalPm25PreventedGrams,
      weeklyNoxPreventedGrams: roundTo(
        weeklyLocalPm25PreventedGrams * ENVIRONMENTAL_CONSTANTS.noxToPm25Ratio,
        1,
      ),
    },
    communityProjection: {
      familiesCount: scaledFamilies,
      weeklyCo2SavedKg: communityWeeklyCo2,
      weeklyPm25PreventedKg: roundTo((weeklyLocalPm25PreventedGrams * scaledFamilies) / 1000, 1),
      equivalentCarsOffRoad: roundTo(
        communityWeeklyCo2 / ENVIRONMENTAL_CONSTANTS.weeklyCarCo2EquivalentKg,
        1,
      ),
    },
  };
}
