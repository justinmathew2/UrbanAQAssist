import {
  COOKING_INDOOR_SPIKE_UGM3,
  ENVIRONMENTAL_CONSTANTS,
  HEATING_INDOOR_SPIKE_UGM3,
  INFILTRATION_FACTOR,
  roundTo,
} from './constants.js';
import type {
  AirQualitySnapshot,
  BudgetTier,
  DispersionWindows,
  HouseholdProfile,
  IndoorHack,
  PurifierSizing,
  VentilationAdvice,
} from './types.js';

const BUDGET_TIER_RANK: Record<BudgetTier, number> = {
  zero_cost: 0,
  low_cost: 1,
  moderate_upgrade: 2,
};

const ZERO_COST_HACKS: ReadonlyArray<IndoorHack> = [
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
];

/** Estimates indoor PM2.5 and issues a context-aware ventilation decision. */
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
  const purifierFactor = profile.hasHepaPurifier
    ? ENVIRONMENTAL_CONSTANTS.hepaAttenuationFactor
    : 1.0;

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

/** Calculates required Clean Air Delivery Rate (CADR) and DIY Corsi-Rosenthal filter impact. */
export function computePurifierSizing(
  outdoorPm25: number,
  profile: HouseholdProfile,
): PurifierSizing {
  const roomVolumeM3 = roundTo(
    profile.roomAreaSqm * ENVIRONMENTAL_CONSTANTS.standardCeilingHeightM,
    1,
  );
  const targetAch =
    outdoorPm25 > 100
      ? ENVIRONMENTAL_CONSTANTS.targetAchHighSmog
      : ENVIRONMENTAL_CONSTANTS.targetAchModerateSmog;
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

/** Returns budget-matched indoor air quality hacks tailored to housing seal and room size. */
export function buildIndoorHacks(
  profile: HouseholdProfile,
  sizing: PurifierSizing,
): IndoorHack[] {
  const draftSealHack: IndoorHack = {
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
  };

  const paidHacks: IndoorHack[] = [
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

  const maxRank = BUDGET_TIER_RANK[profile.budgetTier];
  return [ZERO_COST_HACKS[0], draftSealHack, ZERO_COST_HACKS[1], ...paidHacks].filter(
    (hack) => BUDGET_TIER_RANK[hack.costTier] <= maxRank,
  );
}
