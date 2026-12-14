import {
  backupPlume,
  HOURS_PER_YEAR,
  LITERS_PER_GALLON,
  outdoorLevelDba,
  RECEIVER_FLOOR_METERS,
  soundPowerDba,
} from "@/lib/impact";
import {
  coolingSystem,
  coolingMedian,
  COOLING_SCALE_LABELS,
  DATA_CENTER_PROFILES,
  GRID_WATER_L_PER_FACILITY_KWH,
  isDataCenterProfileId,
  PROFILE_COOLING_SCALE,
  PROFILE_DEFAULT_COOLING,
  type CoolingChoice,
  type DataCenterProfileId,
} from "@/lib/lbnl-simulator";
import { DEFAULT_DUQUESNE_FORECAST_YEAR, duquesneForecast } from "@/lib/duquesne-forecast";
import { DEFAULT_UTILITY_UPGRADE_COSTS, estimateUtilityUpgradeCosts, normalizeUtilityUpgradeCosts, type UtilityUpgradeCostInputs } from "@/lib/utility-upgrade-cost";
export type { CoolingChoice, DataCenterProfileId } from "@/lib/lbnl-simulator";

/** EIA Electric Power Annual, Pennsylvania residential price, 2025. */
export const PA_RESIDENTIAL_CENTS_PER_KWH = 19.29;

/** WHO community-noise guideline: outdoor serious annoyance, LAeq over 16 daytime/evening hours. */
export const WHO_OUTDOOR_ANNOYANCE_DBA = 55;

/** Pittsburgh Water stated average production. */
export const PWSA_GALLONS_PER_DAY = 65_000_000;

/**
 * Pittsburgh Water volumetric rates effective March 8, 2026, per 1,000 gallons:
 * water, PENNVEST water, wastewater conveyance, and PENNVEST sewer.
 */
export const PWSA_DOLLARS_PER_THOUSAND_GALLONS = 18.28 + 2.13 + 7.32 + 0.88;

export const SITE_HEADROOM_SCENARIOS = {
  unknown: "Unknown",
  study: "Enter a site headroom value",
  enough: "Assume enough for the full grid draw",
  partial: "Assume enough for half the grid draw",
  none: "Assume no spare capacity",
} as const;

type SiteHeadroomScenario = keyof typeof SITE_HEADROOM_SCENARIOS;

export type SimulatorInput = {
  profile: DataCenterProfileId;
  openYear?: number;
  /** Facility electricity, IT plus overhead, in MW while it is running. */
  facilityMegawatts: number;
  /** Percent of operating facility MW expected at the summer grid peak, before reductions. */
  peakLoadPercent?: number;
  /** Dependable on-site MW available to serve the facility during the same peak event. */
  dependableOnSiteMw?: number;
  /** Dependable reduction in facility consumption during the peak, excluding on-site supply. */
  dependableCurtailmentMw?: number;
  siteHeadroomScenario?: SiteHeadroomScenario;
  /** Spare MW at the site connection during the modeled peak, if supplied. */
  siteHeadroomMw?: number | null;
  upgradeCosts?: UtilityUpgradeCostInputs;
  pue: number;
  areaAcres: number;
  cooling: CoolingChoice;
  siteWueLPerKwh: number;
  hoursPerYear: number;
  runsAllNight: boolean;
  homesMeters: number;
  coolingCells: number;
  /** Share of facility MW covered by diesel backup. */
  backupFraction: number;
  releaseMeters: number;
};

type SimulatorConfiguration = SimulatorInput & Required<Pick<SimulatorInput,
  "openYear" | "peakLoadPercent" | "dependableOnSiteMw" | "dependableCurtailmentMw"
  | "siteHeadroomScenario" | "siteHeadroomMw" | "upgradeCosts"
>>;

export type SimulatorImpact = {
  /** Normalized inputs captured for this run's calculation and references. */
  configuration: SimulatorConfiguration;
  facilityMegawatts: number;
  itMegawatts: number;
  facilityEnergyKwh: number;
  itEnergyKwh: number;
  infrastructureEnergyKwh: number;
  infrastructureShare: number;
  directWaterLitersPerYear: number;
  indirectWaterLitersPerYear: number;
  totalWaterLitersPerYear: number;
  upsEfficiencyMin: number;
  upsEfficiencyMax: number;
  areaAcres: number;
  coolingLabel: string;
  gallonsPerDay: number;
  /** Operating tower noise at homes, without a night penalty; null means no tower source. */
  noiseLeqDba: number | null;
  noiseLdnDba: null;
  no2Micrograms: number;
  pm10Micrograms: number;
  plumeMeters: number;
  stacks: number;
  effectiveHeightMeters: number;
  averageMegawatts: number;
  electricityBaseline: ReturnType<typeof duquesneForecast>;
  peakGridLoad: {
    grossMw: number;
    curtailedMw: number;
    suppliedOnSiteMw: number;
    drawMw: number;
  };
  siteCapacity: { headroomMw: number | null; shortfallMw: number | null };
  utilityUpgradeCosts: ReturnType<typeof estimateUtilityUpgradeCosts>;
  /** Combined load at Duquesne Light's modeled summer peak. */
  summerPeakWithProjectMw: number;
  electricityShare: number;
  waterShare: number;
  /** Added residential price, in cents per kWh. */
  electricityCentsPerKwh: number;
  /** Added volumetric price, in dollars per 1,000 gallons. */
  waterDollarsPerThousandGallons: number;
  electricityAssumption: string;
  waterAssumption: string;
  areaNote: string;
  homesMeters: number;
  coolingCells: number;
};

function clamp(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return low;
  return Math.min(high, Math.max(low, value));
}

export function coolingLabel(config: SimulatorInput): string {
  const median = coolingMedian(config.profile, config.cooling);
  const matches = median && config.pue === median.pue && config.siteWueLPerKwh === median.wue;
  return `${coolingSystem(config.cooling).label}. Uses PUE ${config.pue.toFixed(2)} and site WUE ${config.siteWueLPerKwh.toFixed(2)} L/IT-kWh. ${matches ? `Approximate Figure 4.4 median readings for ${COOLING_SCALE_LABELS[PROFILE_COOLING_SCALE[config.profile]]}; not a site-specific prediction.` : "Custom PUE/WUE inputs; these are not the chart median pair."}`;
}

export const DEFAULT_SIMULATOR_INPUT: SimulatorConfiguration = {
  profile: "sps",
  openYear: DEFAULT_DUQUESNE_FORECAST_YEAR,
  facilityMegawatts: 25,
  peakLoadPercent: 100,
  dependableOnSiteMw: 0,
  dependableCurtailmentMw: 0,
  siteHeadroomScenario: "unknown",
  siteHeadroomMw: null,
  upgradeCosts: DEFAULT_UTILITY_UPGRADE_COSTS,
  pue: coolingMedian("sps", "water-cooled-chiller")!.pue,
  areaAcres: 15,
  cooling: "water-cooled-chiller",
  siteWueLPerKwh: coolingMedian("sps", "water-cooled-chiller")!.wue,
  hoursPerYear: HOURS_PER_YEAR,
  runsAllNight: true,
  homesMeters: 180,
  coolingCells: 10,
  backupFraction: 1,
  releaseMeters: 5,
};

/** Use the selected chart row, preserving unrelated design inputs. */
export function applyCoolingSystem(input: SimulatorInput, cooling: CoolingChoice): SimulatorInput {
  const median = coolingMedian(input.profile, cooling);
  if (!median) throw new RangeError("No Figure 4.4 median for this category and cooling system.");
  return { ...input, cooling, pue: median.pue, siteWueLPerKwh: median.wue };
}

/** Retain cooling if the new scale has a chart row; otherwise select its default. */
export function applyDataCenterProfile(input: SimulatorInput, profile: DataCenterProfileId): SimulatorInput {
  const cooling = coolingMedian(profile, input.cooling) ? input.cooling : PROFILE_DEFAULT_COOLING[profile];
  return applyCoolingSystem({ ...input, profile }, cooling);
}

function normalize(input: SimulatorInput): SimulatorConfiguration {
  const facilityMegawatts = clamp(input.facilityMegawatts, 0.5, 500);
  const peakLoadPercent = input.peakLoadPercent ?? DEFAULT_SIMULATOR_INPUT.peakLoadPercent;
  const pue = clamp(input.pue, 1, 3);
  const cooling = coolingSystem(input.cooling).id;
  const siteWueLPerKwh = clamp(input.siteWueLPerKwh, 0, 5);
  const { siteHeadroomMw, siteHeadroomScenario } = input;
  return {
    profile: isDataCenterProfileId(input.profile) ? input.profile : "sps",
    openYear: duquesneForecast(input.openYear).year,
    facilityMegawatts,
    peakLoadPercent: Number.isFinite(peakLoadPercent)
      ? clamp(peakLoadPercent, 0, 100)
      : DEFAULT_SIMULATOR_INPUT.peakLoadPercent,
    dependableOnSiteMw: clamp(input.dependableOnSiteMw ?? 0, 0, 500),
    dependableCurtailmentMw: clamp(input.dependableCurtailmentMw ?? 0, 0, 500),
    siteHeadroomScenario: siteHeadroomScenario && Object.hasOwn(SITE_HEADROOM_SCENARIOS, siteHeadroomScenario)
      ? siteHeadroomScenario
      : "unknown",
    siteHeadroomMw: typeof siteHeadroomMw === "number" && Number.isFinite(siteHeadroomMw) && siteHeadroomMw >= 0
      ? siteHeadroomMw
      : null,
    upgradeCosts: normalizeUtilityUpgradeCosts(input.upgradeCosts),
    pue,
    areaAcres: clamp(input.areaAcres, 0.5, 500),
    cooling,
    siteWueLPerKwh,
    hoursPerYear: clamp(input.hoursPerYear, 1, HOURS_PER_YEAR),
    runsAllNight: input.runsAllNight,
    homesMeters: clamp(input.homesMeters, 1, 5000),
    coolingCells: Math.round(clamp(input.coolingCells, 0, 400)),
    backupFraction: clamp(input.backupFraction, 0, 1),
    releaseMeters: clamp(input.releaseMeters, 2, 80),
  };
}

function getSiteHeadroomMw(config: SimulatorConfiguration, peakGridDrawMw: number): number | null {
  switch (config.siteHeadroomScenario) {
    case "study": return config.siteHeadroomMw;
    case "enough": return peakGridDrawMw;
    case "partial": return peakGridDrawMw / 2;
    case "none": return 0;
    case "unknown": return null;
  }
}

/** One estimate from the construction parameters. */
export function simulateDataCenter(input: SimulatorInput): SimulatorImpact {
  const config = normalize(input);
  const itMegawatts = config.facilityMegawatts / config.pue;
  const itKwh = itMegawatts * config.hoursPerYear * 1000;
  const facilityEnergyKwh = config.facilityMegawatts * config.hoursPerYear * 1000;
  const infrastructureEnergyKwh = facilityEnergyKwh - itKwh;
  const directWaterLitersPerYear = itKwh * config.siteWueLPerKwh;
  const indirectWaterLitersPerYear = facilityEnergyKwh * GRID_WATER_L_PER_FACILITY_KWH;
  const gallonsPerDay = directWaterLitersPerYear / LITERS_PER_GALLON / 365;
  const profile = DATA_CENTER_PROFILES[config.profile];
  const receiver = Math.max(config.homesMeters, RECEIVER_FLOOR_METERS);
  const backupMw = config.facilityMegawatts * config.backupFraction;
  const plume = backupPlume(backupMw, receiver, config.releaseMeters);
  const averageMegawatts = config.facilityMegawatts * (config.hoursPerYear / HOURS_PER_YEAR);
  const electricityBaseline = duquesneForecast(config.openYear);
  const grossPeakMw = config.facilityMegawatts * (config.peakLoadPercent / 100);
  const curtailedMw = Math.min(grossPeakMw, config.dependableCurtailmentMw);
  const remainingPeakMw = grossPeakMw - curtailedMw;
  const suppliedOnSiteMw = Math.min(remainingPeakMw, config.dependableOnSiteMw);
  const peakGridDrawMw = remainingPeakMw - suppliedOnSiteMw;
  const headroomMw = getSiteHeadroomMw(config, peakGridDrawMw);
  const shortfallMw = headroomMw === null
    ? (peakGridDrawMw === 0 ? 0 : null)
    : Math.max(0, peakGridDrawMw - headroomMw);
  const summerPeakWithProjectMw = electricityBaseline.peakMw + peakGridDrawMw;
  const electricityShare = averageMegawatts / electricityBaseline.peakMw;
  const waterShare = gallonsPerDay / PWSA_GALLONS_PER_DAY;
  const electricityCentsPerKwh = PA_RESIDENTIAL_CENTS_PER_KWH * electricityShare;
  const waterDollarsPerThousandGallons = PWSA_DOLLARS_PER_THOUSAND_GALLONS * waterShare;

  return {
    configuration: config,
    facilityMegawatts: config.facilityMegawatts,
    itMegawatts,
    facilityEnergyKwh,
    itEnergyKwh: itKwh,
    infrastructureEnergyKwh,
    infrastructureShare: infrastructureEnergyKwh / facilityEnergyKwh,
    directWaterLitersPerYear,
    indirectWaterLitersPerYear,
    totalWaterLitersPerYear: directWaterLitersPerYear + indirectWaterLitersPerYear,
    upsEfficiencyMin: profile.upsMin,
    upsEfficiencyMax: profile.upsMax,
    areaAcres: config.areaAcres,
    coolingLabel: coolingLabel(config),
    gallonsPerDay,
    noiseLeqDba: config.coolingCells > 0 ? outdoorLevelDba(soundPowerDba(config.coolingCells), receiver) : null,
    noiseLdnDba: null,
    no2Micrograms: plume.no2Micrograms,
    pm10Micrograms: plume.pm10Micrograms,
    plumeMeters: plume.plumeMeters,
    stacks: plume.stacks,
    effectiveHeightMeters: plume.effectiveHeightMeters,
    averageMegawatts,
    electricityBaseline,
    peakGridLoad: { grossMw: grossPeakMw, curtailedMw, suppliedOnSiteMw, drawMw: peakGridDrawMw },
    siteCapacity: { headroomMw, shortfallMw },
    utilityUpgradeCosts: estimateUtilityUpgradeCosts(config.upgradeCosts),
    summerPeakWithProjectMw,
    electricityShare,
    waterShare,
    electricityCentsPerKwh,
    waterDollarsPerThousandGallons,
    electricityAssumption:
      "Illustrative increment: annual-average facility load divided by the selected year's PJM summer peak, multiplied by the historical Pennsylvania price. This assumes a proportional price response.",
    waterAssumption:
      "Illustrative increment: annual-average cooling water ÷ Pittsburgh Water's average daily production × selected residential volumetric charges. The proportional price response is an app assumption, not a utility forecast.",
    areaNote: "Site area is the acreage entered for the yard and is not used in the other results.",
    homesMeters: config.homesMeters,
    coolingCells: config.coolingCells,
  };
}
