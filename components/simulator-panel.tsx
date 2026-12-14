"use client";

import { useState, type ReactNode } from "react";
import { SimulatorMethodology, SimulatorNoiseProcess, SimulatorNoiseReferences, SimulatorParameterGuide } from "@/components/simulator-methodology";
import type { SimulatorMethodId } from "@/lib/simulator-methodology";
import { DUQUESNE_FORECAST_TABLES_URL, DUQUESNE_SUMMER_FORECAST } from "@/lib/duquesne-forecast";
import { DEFAULT_UTILITY_UPGRADE_COSTS, type UtilityUpgradeCostInputs } from "@/lib/utility-upgrade-cost";
import { NO2_1H_UG_PER_M3 } from "@/lib/impact";
import {
  applyDataCenterProfile,
  applyCoolingSystem,
  DEFAULT_SIMULATOR_INPUT,
  PA_RESIDENTIAL_CENTS_PER_KWH,
  SITE_HEADROOM_SCENARIOS,
  WHO_OUTDOOR_ANNOYANCE_DBA,
  PWSA_DOLLARS_PER_THOUSAND_GALLONS,
  simulateDataCenter,
  type CoolingChoice,
  type SimulatorImpact,
  type SimulatorInput,
} from "@/lib/simulator";
import { Button } from "@/components/ui/button";
import { coolingMedian, coolingMedians, coolingSystem, COOLING_SCALE_LABELS, DATA_CENTER_PROFILES, GRID_WATER_L_PER_FACILITY_KWH, LBNL_REPORT_URL, PROFILE_COOLING_SCALE, type DataCenterProfileId } from "@/lib/lbnl-simulator";

function centsPerKwh(value: number): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}¢ / kWh`;
}

function megawatts(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} MW`;
}

function dollarsPerYear(value: number): string {
  return `${value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })} / year`;
}

function dollarsPerThousandGallons(value: number): string {
  const dollars = value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });
  return `${dollars} / 1,000 gal`;
}

export function SimulatorPanel() {
  const [draft, setDraft] = useState<SimulatorInput>(DEFAULT_SIMULATOR_INPUT);
  const [impact, setImpact] = useState<SimulatorImpact | null>(null);

  function update(patch: Partial<SimulatorInput>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function chooseProfile(profile: DataCenterProfileId) {
    setDraft((current) => applyDataCenterProfile(current, profile));
  }

  const reference = DATA_CENTER_PROFILES[draft.profile];
  const median = coolingMedian(draft.profile, draft.cooling)!;
  const coolingOptions = coolingMedians(draft.profile);
  const scaleLabel = COOLING_SCALE_LABELS[PROFILE_COOLING_SCALE[draft.profile]];
  const customEfficiencies = draft.pue !== median.pue || draft.siteWueLPerKwh !== median.wue;
  const resultsOutdated = impact !== null && JSON.stringify(draft) !== JSON.stringify(impact.configuration);

  const facilityMw = Number.isFinite(draft.facilityMegawatts) ? draft.facilityMegawatts : 0;
  const itMw = draft.pue > 0 ? facilityMw / draft.pue : 0;

  return (
    <div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
      <div className="space-y-4 px-4 py-4">
        <header>
          <h2 className="text-xl font-medium text-foreground">Data center simulator</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Set the design inputs for a hypothetical data center, then click Run estimate.
          </p>
        </header>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Data center categories">
          {(Object.entries(DATA_CENTER_PROFILES) as [DataCenterProfileId, (typeof DATA_CENTER_PROFILES)[DataCenterProfileId]][]).map(([id, profile]) => (
            <button
              key={id}
              type="button"
              aria-pressed={draft.profile === id}
              className={`border px-3 py-2 text-sm font-medium ${draft.profile === id ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-muted"}`}
              onClick={() => chooseProfile(id)}
            >
              {profile.label}
            </button>
          ))}
        </div>
        <section className="space-y-2 border border-border px-3 py-3 text-sm leading-6">
          <h3 className="font-medium text-foreground">{reference.label}: cooling reference</h3>
          <p className="text-foreground">{coolingSystem(draft.cooling).label}</p>
          <p className="text-foreground">Chart medians: PUE ≈ {median.pue.toFixed(2)} · Site WUE ≈ {median.wue.toFixed(2)} L/IT-kWh</p>
          <p className="text-muted-foreground">Approximate readings of the median lines in Figure 4.4, rounded to 0.01. These modeled references span locations and operating assumptions; they are not local measurements. Changing the cooling system loads its PUE and WUE together.</p>
          <p className="text-muted-foreground">Chart group: {scaleLabel}. SMB maps to Small; SPs to Midsize; Hyperscale and AI-centered to Large-scale. The chart has no separate AI group. Profiles do not set facility MW.</p>
          <a href={`${LBNL_REPORT_URL}#page=46`} className="text-primary underline" target="_blank" rel="noreferrer">Figure 4.4, p. 46</a>
          {customEfficiencies ? <div>
            <p className="text-foreground">Custom PUE/WUE entered for this design.</p>
            <button type="button" className="text-primary underline" onClick={() => setDraft((current) => applyCoolingSystem(current, current.cooling))}>Restore cooling medians</button>
          </div> : null}
          <details>
            <summary className="cursor-pointer text-primary">View {scaleLabel} cooling medians</summary>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-sm leading-6">
                <caption className="sr-only">Approximate Figure 4.4 median readings for {scaleLabel}</caption>
                <thead><tr className="border-b border-border"><th scope="col" className="py-2 pr-3">Cooling system</th><th scope="col" className="py-2 pr-3">PUE</th><th scope="col" className="py-2">Site WUE (L/IT-kWh)</th></tr></thead>
                <tbody>{coolingOptions.map((row) => <tr key={row.cooling} className="border-b border-border align-top"><th scope="row" className="py-2 pr-3 font-normal">{coolingSystem(row.cooling).label}</th><td className="whitespace-nowrap py-2 pr-3">≈ {row.pue.toFixed(2)}</td><td className="whitespace-nowrap py-2">≈ {row.wue.toFixed(2)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </section>
        <SimulatorParameterGuide />
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setImpact(simulateDataCenter(draft));
            document.getElementById("simulator-results")?.scrollIntoView({ block: "start" });
          }}
        >
          <fieldset className="space-y-3 border border-border px-3 py-3 text-sm">
            <legend className="px-1 font-medium text-foreground">Duquesne Light grid forecast</legend>
            <label className="block space-y-1">
              <span className="block">Expected opening year</span>
              <select
                className="h-8 w-full border border-border bg-black px-2 text-foreground"
                value={draft.openYear ?? DEFAULT_SIMULATOR_INPUT.openYear}
                onChange={(event) => update({ openYear: Number(event.target.value) })}
              >
                {DUQUESNE_SUMMER_FORECAST.map(({ year }) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <a href={DUQUESNE_FORECAST_TABLES_URL} target="_blank" rel="noreferrer" className="text-primary underline">PJM 2026 forecast tables</a>
          </fieldset>
          <Field
            label="Electricity usage"
            component="Utility service"
            hint={`${itMw.toFixed(1)} MW of that is the servers, at a PUE of ${draft.pue.toFixed(2)}.`}
          >
            <NumberControl
              label="Facility megawatts"
              value={draft.facilityMegawatts}
              min={0.5}
              max={500}
              step="any"
              suffix="MW"
              onChange={(facilityMegawatts) => update({ facilityMegawatts })}
            />
          </Field>
          <fieldset className="space-y-3 border border-border px-3 py-3 text-sm">
            <legend className="px-1 font-medium text-foreground">Grid peak-hour electricity draw</legend>
            <label className="block space-y-1">
              <span className="block font-medium">Facility load during the grid peak</span>
              <NumberControl
                label="Facility load during the grid peak"
                value={draft.peakLoadPercent ?? DEFAULT_SIMULATOR_INPUT.peakLoadPercent}
                min={0}
                max={100}
                step="any"
                suffix="%"
                onChange={(peakLoadPercent) => update({ peakLoadPercent })}
              />
              <span className="block text-xs leading-5 text-muted-foreground">Share of operating facility MW before curtailment or on-site power. Use 100% if you lack a peak-hour schedule.</span>
            </label>
            <label className="block space-y-1">
              <span className="block font-medium">Dependable curtailment</span>
              <NumberControl
                label="Dependable curtailment"
                value={draft.dependableCurtailmentMw ?? DEFAULT_SIMULATOR_INPUT.dependableCurtailmentMw}
                min={0}
                max={500}
                step="any"
                suffix="MW"
                onChange={(dependableCurtailmentMw) => update({ dependableCurtailmentMw })}
              />
              <span className="block text-xs leading-5 text-muted-foreground">Load the facility can reliably pause or shift for the full peak event. Count switching to on-site power in the next field.</span>
            </label>
            <label className="block space-y-1">
              <span className="block font-medium">Dependable on-site power</span>
              <NumberControl
                label="Dependable on-site power"
                value={draft.dependableOnSiteMw ?? DEFAULT_SIMULATOR_INPUT.dependableOnSiteMw}
                min={0}
                max={500}
                step="any"
                suffix="MW"
                onChange={(dependableOnSiteMw) => update({ dependableOnSiteMw })}
              />
              <span className="block text-xs leading-5 text-muted-foreground">Power the utility could count on to serve the facility for the full event. Leave either reduction at 0 MW if unverified.</span>
            </label>
          </fieldset>
          <fieldset className="space-y-3 border border-border px-3 py-3 text-sm">
            <legend className="px-1 font-medium text-foreground">Site connection capacity</legend>
            <label className="block space-y-1">
              <span className="block font-medium">Spare capacity at the connection point</span>
              <select
                className="h-8 w-full border border-border bg-black px-2 text-foreground"
                value={draft.siteHeadroomScenario ?? DEFAULT_SIMULATOR_INPUT.siteHeadroomScenario}
                onChange={(event) => update({ siteHeadroomScenario: event.target.value as keyof typeof SITE_HEADROOM_SCENARIOS })}
              >
                {Object.entries(SITE_HEADROOM_SCENARIOS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {draft.siteHeadroomScenario === "study" && (
              <label className="block space-y-1">
                <span className="block font-medium">Available site headroom (MW)</span>
                <input
                  className="h-8 w-full border border-border bg-black px-2 text-foreground"
                  type="number"
                  min={0}
                  step="any"
                  value={draft.siteHeadroomMw ?? ""}
                  onChange={(event) => {
                    const value = event.currentTarget.valueAsNumber;
                    update({ siteHeadroomMw: Number.isFinite(value) ? value : null });
                  }}
                />
                <span className="block text-xs leading-5 text-muted-foreground">Use spare MW the connection can deliver during the summer peak in the selected year. A utility study is the preferred source.</span>
              </label>
            )}
            <p className="text-xs leading-5 text-muted-foreground">Use an assumption to test a hypothetical site. The Duquesne Light forecast measures demand across the zone. Site headroom is the extra power the connection can deliver.</p>
          </fieldset>
          <UtilityUpgradeCostFields
            inputs={draft.upgradeCosts ?? DEFAULT_UTILITY_UPGRADE_COSTS}
            onChange={(patch) => setDraft((current) => ({
              ...current,
              upgradeCosts: { ...(current.upgradeCosts ?? DEFAULT_UTILITY_UPGRADE_COSTS), ...patch },
            }))}
          />
          <Field
            label="Power usage effectiveness"
            component="Electrical plant"
            hint="PUE = facility electricity / IT electricity. Starts from the selected cooling system's approximate Figure 4.4 median; you can enter a design-specific value. UPS losses are already included. At fixed facility MW, PUE changes the IT/overhead split, not total electricity."
          >
            <NumberControl
              label="PUE"
              value={draft.pue}
              min={1}
              max={3}
              step="any"
              onChange={(pue) => update({ pue })}
            />
          </Field>
          <Field
            label="UPS efficiency (fixed)"
            component="Uninterruptible power supply"
            hint="Table 4.3 reports a range, not a single efficiency. This reference is already represented in PUE and is not multiplied into energy again."
          >
            <output aria-label="UPS efficiency" className="block border border-border bg-muted px-2 py-2 text-base text-foreground">{reference.upsMin}–{reference.upsMax}%</output>
            <a className="mt-2 block text-sm text-primary underline" href={`${LBNL_REPORT_URL}#page=43`} target="_blank" rel="noreferrer">Table 4.3, p. 43</a>
          </Field>
          <Field label="Site area" component="Building and yard">
            <NumberControl
              label="Acres"
              value={draft.areaAcres}
              min={0.5}
              max={500}
              step={0.5}
              suffix="acres"
              onChange={(areaAcres) => update({ areaAcres })}
            />
          </Field>
          <Field
            label="Cooling system"
            component="Cooling plant"
            hint={`Shows the ${coolingOptions.length} configurations plotted for ${scaleLabel} in Figure 4.4. Selecting a system replaces both PUE and WUE with its approximate medians, including any custom edits.`}
          >
            <select
              className="h-8 w-full border border-border bg-black px-2 text-sm text-foreground"
              value={draft.cooling}
              aria-label="Cooling system"
              onChange={(event) => setDraft((current) => applyCoolingSystem(current, event.target.value as CoolingChoice))}
            >
              {coolingOptions.map((row) => <option key={row.cooling} value={row.cooling}>{coolingSystem(row.cooling).label}</option>)}
            </select>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{coolingSystem(draft.cooling).note}</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Only charted combinations are offered. Category changes retain the cooling system when it is charted for the new group, otherwise select a supported default. Cooling-tower count remains a separate noise input.</p>
            <a className="mt-2 block text-sm text-primary underline" href={`${LBNL_REPORT_URL}#page=40`} target="_blank" rel="noreferrer">Cooling-system definitions: Table 4.2, pp. 40–42</a>
          </Field>
          <Field
            label="Site WUE"
            component="On-site water consumption"
            hint="Liters consumed on site per IT kWh. Starts from the selected cooling system's approximate Figure 4.4 median; edit for a design-specific estimate. A plotted value near zero is not a guarantee of zero water use."
          >
            <NumberControl
              label="Site water use"
              value={draft.siteWueLPerKwh}
              min={0}
              max={5}
              step={0.01}
              suffix="L/IT-kWh"
              onChange={(siteWueLPerKwh) => update({ siteWueLPerKwh })}
            />
          </Field>
          <Field label="Hours running" component="Operating schedule">
            <NumberControl
              label="Hours per year"
              value={draft.hoursPerYear}
              min={1}
              max={8760}
              step={1}
              suffix="h/year"
              onChange={(hoursPerYear) => update({ hoursPerYear })}
            />
          </Field>
          <Field
            label="Distance to the nearest residential area"
            component="Setback"
            hint="Meters from the plant to the nearest residential area."
          >
            <NumberControl
              label="Distance to the nearest residential area"
              value={draft.homesMeters}
              min={15}
              max={5000}
              step={5}
              suffix="m"
              onChange={(homesMeters) => update({ homesMeters })}
            />
          </Field>
          <Field
            label="Tower-cell count"
            component="Cooling towers"
            hint="Number of operating cooling-tower cells used to calculate noise at homes. Enter 0 if the design has no cooling towers."
          >
            <NumberControl
              label="Tower-cell count"
              value={draft.coolingCells}
              min={0}
              max={400}
              step={1}
              onChange={(coolingCells) => update({ coolingCells })}
            />
          </Field>
          <Field
            label="Diesel backup"
            component="Generators"
            hint="Share of the facility electricity covered by diesel generators for the one-hour exhaust screen."
          >
            <NumberControl
              label="Backup share"
              value={Math.round(draft.backupFraction * 100)}
              min={0}
              max={100}
              step={5}
              suffix="%"
              onChange={(percent) => update({ backupFraction: percent / 100 })}
            />
          </Field>
          <Field label="Exhaust height" component="Generator stacks">
            <NumberControl
              label="Release height"
              value={draft.releaseMeters}
              min={2}
              max={80}
              step={1}
              suffix="m"
              onChange={(releaseMeters) => update({ releaseMeters })}
            />
          </Field>
          <Button type="submit">Run estimate</Button>
        </form>
        <section id="simulator-results" className="space-y-3" aria-live="polite">
          {resultsOutdated ? <p className="border border-primary px-3 py-2 text-sm leading-6 text-foreground" role="status">Inputs changed. Run estimate to update the results below.</p> : null}
          {impact !== null ? <Results impact={impact} /> : null}
        </section>
      </div>
    </div>
  );
}

function NoiseResult({ impact }: { impact: SimulatorImpact }) {
  const level = impact.noiseLeqDba;
  return (
    <section className="border border-border px-3 py-3" aria-label="Noise level">
      <h3 className="text-base font-semibold text-foreground">Noise level</h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Result at homes</p>
          <output aria-label="Noise level result" className="mt-1 block text-base leading-6 text-foreground">{level === null ? "No operating tower cells" : `${level.toFixed(1)} dBA`}</output>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Disturbing noise reference</p>
          <p className="mt-1 text-base leading-6 text-foreground">{WHO_OUTDOOR_ANNOYANCE_DBA} dBA</p>
          <p className="text-sm text-muted-foreground">WHO outdoor serious-annoyance guideline</p>
        </div>
      </div>
      {level !== null ? <p className="mt-2 text-sm text-foreground">{Math.abs(level - WHO_OUTDOOR_ANNOYANCE_DBA).toFixed(1)} dB {level >= WHO_OUTDOOR_ANNOYANCE_DBA ? "above" : "below"} the reference.</p> : null}
      <p className="mt-2 text-sm leading-6 text-muted-foreground">dBA means A-weighted decibels. This estimates tower noise while operating. The WHO reference is a 16-hour daytime/evening average; comparison assumes steady operation over that period. It is not a local legal limit or a guarantee of no disturbance below it.</p>
      <details className="mt-3 border-t border-border pt-2">
        <summary className="cursor-pointer text-sm text-primary" aria-label="Noise level calculation">Calculation process</summary>
        <SimulatorNoiseProcess impact={impact} />
      </details>
      <SimulatorNoiseReferences />
    </section>
  );
}

function Results({ impact }: { impact: SimulatorImpact }) {
  const c = impact.configuration;
  const { peakGridLoad, siteCapacity } = impact;
  const { headroomMw, shortfallMw } = siteCapacity;
  const siteCapacityNote = shortfallMw === null
    ? `Headroom is unknown. For a grid draw of ${megawatts(peakGridLoad.drawMw)}, the possible shortfall is 0 to ${megawatts(peakGridLoad.drawMw)}.`
    : shortfallMw > 0
      ? "The modeled draw exceeds site headroom. A utility study can determine which upgrades or operating limits would be needed."
      : "The modeled draw leaves no shortfall during this peak hour. Connection approval requires a utility review.";
  return (
    <>
      <h2 className="text-lg font-medium text-foreground">Results and calculation references</h2>
      <p className="text-sm leading-6 text-muted-foreground">These results use the inputs from your last run. Expand a result to trace its calculation. Price increments are illustrative app assumptions; references supply their baseline data.</p>
      <Metric
        title="Electricity and IT load"
        resultLabel="IT Energy"
        value={`${(impact.itEnergyKwh / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })} MWh/year`}
        decision={`${(c.facilityMegawatts * c.hoursPerYear).toLocaleString("en-US")} MWh/year`}
        referenceLabel="Facility energy"
        note={`${impact.averageMegawatts.toLocaleString("en-US", { maximumFractionDigits: 2 })} MW annual-average facility load. Infrastructure uses ${(impact.infrastructureEnergyKwh / 1000).toLocaleString("en-US", { maximumFractionDigits: 0 })} MWh/year (${(impact.infrastructureShare * 100).toFixed(1)}% of total), already including UPS and cooling overhead.`}
        method="energy"
        impact={impact}
      />
      <Metric
        title="Electricity draw during the grid peak"
        resultLabel="Facility grid draw"
        value={megawatts(peakGridLoad.drawMw)}
        decision={megawatts(impact.electricityBaseline.peakMw)}
        referenceLabel={`${c.openYear} Duquesne Light summer peak baseline`}
        note={`${megawatts(peakGridLoad.grossMw)} of facility demand − ${megawatts(peakGridLoad.curtailedMw)} curtailed − ${megawatts(peakGridLoad.suppliedOnSiteMw)} supplied on site = ${megawatts(peakGridLoad.drawMw)} drawn from the grid.`}
        method="gridPeak"
        impact={impact}
      >
        <dl className="mt-2 text-sm">
          <dt className="text-muted-foreground">Zone load at that peak with the hypothetical facility</dt>
          <dd>{megawatts(impact.summerPeakWithProjectMw)}</dd>
        </dl>
      </Metric>
      <Metric
        title="Site capacity shortfall"
        resultLabel="Capacity shortfall at peak"
        value={shortfallMw === null ? "Unknown" : megawatts(shortfallMw)}
        decision={headroomMw === null ? "Unknown" : megawatts(headroomMw)}
        referenceLabel="Spare capacity used"
        note={siteCapacityNote}
        method="siteCapacity"
        impact={impact}
      >
        <p className="mt-2 text-sm text-muted-foreground">{SITE_HEADROOM_SCENARIOS[c.siteHeadroomScenario]} · {megawatts(peakGridLoad.drawMw)} peak-hour grid draw</p>
      </Metric>
      <UtilityUpgradeCostResult impact={impact} />
      <Metric
        title="Direct on-site water consumption"
        value={`${(impact.directWaterLitersPerYear / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} million L/yr`}
        decision={`${c.siteWueLPerKwh.toFixed(2)} L / IT kWh`}
        referenceLabel="Site WUE used"
        note={`${(impact.directWaterLitersPerYear / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} million liters/year. ${impact.coolingLabel}`}
        method="water"
        impact={impact}
      />
      <Metric
        title="Direct + electricity-associated water"
        value={`${(impact.totalWaterLitersPerYear / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} million L/yr`}
        decision={`${GRID_WATER_L_PER_FACILITY_KWH.toFixed(2)} L / facility kWh`}
        referenceLabel="2023 U.S. data-center grid proxy"
        note={`${(impact.directWaterLitersPerYear / 1_000_000).toFixed(2)} million L direct + ${(impact.indirectWaterLitersPerYear / 1_000_000).toFixed(2)} million L off-site. The grid proxy is not a local utility measurement.`}
        method="waterFootprint"
        impact={impact}
      />
      <p className="text-sm leading-6 text-muted-foreground">{impact.areaNote}</p>
      <NoiseResult impact={impact} />
      <Metric
        title="Diesel exhaust screen"
        value={`${impact.no2Micrograms.toLocaleString("en-US", { maximumFractionDigits: 1 })} µg/m³ NO₂`}
        decision={`${NO2_1H_UG_PER_M3} µg/m³ (100 ppb)`}
        referenceLabel="EPA 1-hour NO₂ level"
        note={`${impact.pm10Micrograms.toLocaleString("en-US", { maximumFractionDigits: 1 })} µg/m³ PM₁₀ in the same one-hour scenario. ${impact.stacks === 0 ? "No modeled diesel contribution." : `Receptor at ${impact.plumeMeters.toLocaleString("en-US")} m${impact.plumeMeters > Math.max(c.homesMeters, 15) ? ", using the downwind peak beyond the homes" : ""}.`} A single modeled hour is not a regulatory compliance determination.`}
        method="air"
        impact={impact}
      />
      <Metric
        title="Illustrative electricity price increment"
        value={`+${centsPerKwh(impact.electricityCentsPerKwh)}`}
        decision={centsPerKwh(PA_RESIDENTIAL_CENTS_PER_KWH)}
        referenceLabel="2025 Pennsylvania residential rate"
        note={impact.electricityAssumption}
        method="electricityPrice"
        impact={impact}
      />
      <Metric
        title="Estimated water bill increase"
        value={`+${dollarsPerThousandGallons(impact.waterDollarsPerThousandGallons)}`}
        decision={`$${PWSA_DOLLARS_PER_THOUSAND_GALLONS.toFixed(2)} / 1,000 gal`}
        referenceLabel="Residential usage-rate baseline, 2026"
        note={`Illustrative increase in selected water and sewer usage rates (${(impact.waterShare * 100).toFixed(3)}%). Monthly bill impact depends on usage above the minimum. ${impact.waterAssumption}`}
        method="waterPrice"
        impact={impact}
      />
    </>
  );
}

function UtilityUpgradeCostFields({ inputs, onChange }: {
  inputs: UtilityUpgradeCostInputs;
  onChange: (patch: Partial<UtilityUpgradeCostInputs>) => void;
}) {
  function control(key: keyof UtilityUpgradeCostInputs, label: string, constraints?: { min?: number; max?: number; step?: number }) {
    return (
      <label className="block space-y-1">
        <span className="block font-medium">{label}</span>
        <input
          className="h-8 w-full border border-border bg-black px-2 text-foreground"
          type="number"
          min={constraints?.min ?? 0}
          max={constraints?.max}
          step={constraints?.step ?? "any"}
          value={inputs[key] ?? ""}
          onChange={(event) => {
            const value = event.currentTarget.valueAsNumber;
            onChange({ [key]: Number.isFinite(value) ? value : key === "capitalCost" ? null : 0 });
          }}
        />
      </label>
    );
  }

  return (
    <fieldset className="space-y-3 border border-border px-3 py-3 text-sm">
      <legend className="px-1 font-medium text-foreground">Utility upgrade costs and developer payments</legend>
      <p className="text-xs leading-5 text-muted-foreground">Use costs from a utility study or enter a scenario. Leave the cost blank if unknown. Enter 0 for a scenario with no capital upgrades.</p>
      {control("capitalCost", "Estimated one-time upgrade cost ($)")}
      {control("upfrontContribution", "Developer payment upfront ($)")}
      {control("annualUpgradePayment", "Other developer payments toward upgrades ($/year)")}
      <details>
        <summary className="cursor-pointer text-primary">Financing and other annual costs</summary>
        <div className="mt-2 space-y-3">
          {control("recoveryYears", "Cost recovery period (years)", { min: 1, step: 1 })}
          {control("financeRatePercent", "Annual financing rate (%)", { max: 100 })}
          {control("annualOperatingCost", "Additional annual utility costs ($/year)")}
          {control("annualSharedGridContribution", "Separate contribution to existing grid costs ($/year)")}
          <p className="text-xs leading-5 text-muted-foreground">Use the amounts expected in the modeled year. Enter a payment only once, under the cost it covers.</p>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-primary">Demand charges and ramp-up</summary>
        <div className="mt-2 space-y-3">
          {control("contractedDemandMw", "Contracted demand (MW)")}
          {control("monthlyPeakDemandMw", "Estimated billing peak in each charged month (MW)")}
          {control("minimumBillingPercent", "Minimum billing demand (% of contract)", { max: 100 })}
          {control("upgradeChargePerKwMonth", "Demand charge allocated to these upgrades ($/kW-month)")}
          {control("monthsBilled", "Months this charge applies in the modeled year", { max: 12, step: 1 })}
          <p className="text-xs leading-5 text-muted-foreground">Use the portion of the demand charge allocated to these upgrades. For a delayed opening, use 0 MW for billing peak if the site draws no power and enter the months the contract still charges.</p>
        </div>
      </details>
    </fieldset>
  );
}

function UtilityUpgradeCostResult({ impact }: { impact: SimulatorImpact }) {
  const { annualCosts, annualDemandPayment } = impact.utilityUpgradeCosts;
  return (
    <Metric
      title="Annual utility cost after developer payments"
      resultLabel="Net annual cost before customer allocation"
      value={annualCosts === null ? "Unknown" : dollarsPerYear(annualCosts.annualNetCost)}
      decision={annualCosts === null ? "Unknown" : dollarsPerYear(annualCosts.annualCost)}
      referenceLabel="Annual cost after upfront funding"
      note={annualCosts === null
        ? "Enter a one-time upgrade cost to calculate the annual balance."
        : "A positive balance is cost left to recover. A negative balance is a contribution toward shared grid costs under the entered assumptions."}
      method="upgradeCosts"
      impact={impact}
    >
      <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Demand charges toward upgrades</dt>
          <dd>{dollarsPerYear(annualDemandPayment)}</dd>
        </div>
        {annualCosts && <div>
          <dt className="text-muted-foreground">Upgrade cost left to recover</dt>
          <dd>{dollarsPerYear(annualCosts.annualUpgradeCostRemaining)}</dd>
        </div>}
      </dl>
    </Metric>
  );
}

function Field({
  label,
  component,
  hint,
  children,
}: {
  label: string;
  component: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="block border border-border px-3 py-2">
      <span className="text-sm font-medium text-foreground">{label}</span>
      <span className="mt-0.5 block font-mono text-[10px] tracking-[0.12em] text-muted-foreground uppercase">
        {component}
      </span>
      <span className="mt-2 block">{children}</span>
      {hint ? <span className="mt-1 block text-xs leading-5 text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function NumberControl({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number | "any";
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <span className="flex items-center gap-2">
      <input
        className="h-8 w-full border border-border bg-black px-2 text-sm text-foreground"
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ""}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {suffix ? <span className="shrink-0 font-mono text-xs text-muted-foreground">{suffix}</span> : null}
    </span>
  );
}

function Metric({
  title,
  resultLabel = "Result",
  value,
  decision,
  referenceLabel,
  note,
  method,
  impact,
  children,
}: {
  title: string;
  resultLabel?: string;
  value: string;
  decision: string;
  referenceLabel: string;
  note: string;
  method: SimulatorMethodId;
  impact: SimulatorImpact;
  children?: ReactNode;
}) {
  return (
    <section className="border border-border px-3 py-3">
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{resultLabel}</p>
          <p className="mt-1 text-base leading-6 text-foreground">{value}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{referenceLabel}</p>
          <p className="mt-1 text-sm leading-6 text-foreground">{decision}</p>
        </div>
      </div>
      {children}
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{note}</p>
      <SimulatorMethodology id={method} impact={impact} />
    </section>
  );
}
