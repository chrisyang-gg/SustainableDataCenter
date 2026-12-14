import {
  ATMOSPHERE_DB_PER_METER,
  CELL_SOUND_POWER_DBA,
  emissionGramsPerSecond,
  GENERATOR_MW,
  LITERS_PER_GALLON,
  NOX_LB_PER_MMBTU,
  PM10_LB_PER_MMBTU,
  RECEIVER_FLOOR_METERS,
  soundPowerDba,
} from "@/lib/impact";
import {
  PA_RESIDENTIAL_CENTS_PER_KWH,
  PWSA_DOLLARS_PER_THOUSAND_GALLONS,
  PWSA_GALLONS_PER_DAY,
  type SimulatorImpact,
} from "@/lib/simulator";
import {
  PARAMETER_IMPACTS,
  SIMULATOR_METHODS,
  SIMULATOR_NOISE_REFERENCES,
  SOURCES_REVIEWED,
  type SimulatorMethodId,
} from "@/lib/simulator-methodology";
import { GRID_WATER_L_PER_FACILITY_KWH } from "@/lib/lbnl-simulator";

function number(value: number, decimals = 2): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

function money(value: number): string {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function workedCalculation(id: SimulatorMethodId, impact: SimulatorImpact): string[] {
  const c = impact.configuration;
  switch (id) {
    case "energy":
      return [
        `${number(c.facilityMegawatts)} MW / ${number(c.pue)} PUE = ${number(impact.itMegawatts)} MW IT`,
        `${number(c.facilityMegawatts)} MW × ${number(c.hoursPerYear)} h = ${number(c.facilityMegawatts * c.hoursPerYear)} MWh/year`,
        `Annual IT energy = ${number(impact.facilityEnergyKwh / 1000)} MWh/year / ${number(c.pue)} PUE = ${number(impact.itEnergyKwh / 1000)} MWh/year`,
        `${number(impact.facilityEnergyKwh / 1000)} − ${number(impact.itEnergyKwh / 1000)} = ${number(impact.infrastructureEnergyKwh / 1000)} MWh/year infrastructure (${number(impact.infrastructureShare * 100)}% of total)`,
        `Annual-average facility load = ${number(impact.averageMegawatts)} MW`,
      ];
    case "water":
      return [
        `${number(impact.itEnergyKwh)} IT kWh/year × ${number(c.siteWueLPerKwh)} L/IT-kWh = ${number(impact.directWaterLitersPerYear)} L/year on site`,
        `(${number(c.facilityMegawatts)} / ${number(c.pue)}) × ${number(c.hoursPerYear)} × 1,000 × ${number(c.siteWueLPerKwh)} / ${LITERS_PER_GALLON} / 365 = ${number(impact.gallonsPerDay)} US gal/day`,
      ];
    case "waterFootprint":
      return [
        `On site = ${number(impact.directWaterLitersPerYear)} L/year`,
        `Off site = ${number(impact.facilityEnergyKwh)} facility kWh/year × ${GRID_WATER_L_PER_FACILITY_KWH} L/kWh = ${number(impact.indirectWaterLitersPerYear)} L/year`,
        `Combined = ${number(impact.totalWaterLitersPerYear)} L/year`,
        `Source WUE = ${number(c.siteWueLPerKwh)} + ${number(c.pue)} × ${GRID_WATER_L_PER_FACILITY_KWH} = ${number(c.siteWueLPerKwh + c.pue * GRID_WATER_L_PER_FACILITY_KWH)} L/IT-kWh`,
      ];
    case "air": {
      if (impact.stacks === 0) return ["Backup share = 0: modeled diesel NO₂ and PM₁₀ contributions are zero."];
      const backup = c.facilityMegawatts * c.backupFraction;
      const perStack = backup / impact.stacks;
      return [
        `${number(c.facilityMegawatts)} MW × ${number(c.backupFraction * 100)}% = ${number(backup)} MW backup; ceil(${number(backup)} / ${GENERATOR_MW}) = ${impact.stacks} stacks`,
        `Per-stack emissions: NOx Q = ${number(emissionGramsPerSecond(perStack, NOX_LB_PER_MMBTU), 4)} g/s; PM₁₀ Q = ${number(emissionGramsPerSecond(perStack, PM10_LB_PER_MMBTU), 4)} g/s`,
        `Homes = ${number(c.homesMeters)} m; modeled receptor = ${number(impact.plumeMeters)} m; effective plume height = ${number(impact.effectiveHeightMeters)} m`,
        `Screen results: NO₂ = ${number(impact.no2Micrograms)} µg/m³; PM₁₀ = ${number(impact.pm10Micrograms)} µg/m³`,
      ];
    }
    case "gridPeak": {
      const { year, peakMw } = impact.electricityBaseline;
      const { grossMw, curtailedMw, suppliedOnSiteMw, drawMw } = impact.peakGridLoad;
      return [
        `1. Facility demand at the grid peak = ${number(c.facilityMegawatts)} MW × ${number(c.peakLoadPercent)}% = ${number(grossMw)} MW`,
        `2. Load after curtailment = ${number(grossMw)} MW − ${number(curtailedMw)} MW applied (of ${number(c.dependableCurtailmentMw)} MW entered) = ${number(grossMw - curtailedMw)} MW`,
        `3. Facility grid draw = ${number(grossMw - curtailedMw)} MW − ${number(suppliedOnSiteMw)} MW applied on site (of ${number(c.dependableOnSiteMw)} MW entered) = ${number(drawMw)} MW`,
        `4. Zone load at that peak = ${number(peakMw)} MW (${year} baseline) + ${number(drawMw)} MW = ${number(impact.summerPeakWithProjectMw)} MW`,
      ];
    }
    case "siteCapacity": {
      const { drawMw } = impact.peakGridLoad;
      const { headroomMw, shortfallMw } = impact.siteCapacity;
      if (headroomMw === null) {
        return [
          `Net peak-hour grid draw = ${number(drawMw)} MW`,
          drawMw === 0
            ? "Zero grid draw gives a shortfall of 0 MW at this peak hour."
            : `Site headroom = unknown. Possible shortfall = 0 to ${number(drawMw)} MW.`,
        ];
      }
      return [`Shortfall = max(0, ${number(drawMw)} MW grid draw − ${number(headroomMw)} MW headroom) = ${number(shortfallMw ?? 0)} MW`];
    }
    case "upgradeCosts": {
      const inputs = c.upgradeCosts;
      const { minimumBillingMw, billedDemandMw, annualDemandPayment, annualCosts } = impact.utilityUpgradeCosts;
      const demandSteps = [
        `Minimum billing demand = ${number(inputs.contractedDemandMw)} MW × ${number(inputs.minimumBillingPercent)}% = ${number(minimumBillingMw)} MW`,
        `Billed demand per charged month = max(${number(inputs.monthlyPeakDemandMw)}, ${number(minimumBillingMw)}) = ${number(billedDemandMw)} MW`,
        `Annual demand payment toward upgrades = ${number(billedDemandMw * 1000)} kW × ${money(inputs.upgradeChargePerKwMonth)}/kW-month × ${inputs.monthsBilled} months = ${money(annualDemandPayment)}/year`,
      ];
      if (inputs.capitalCost === null || annualCosts === null) {
        return [...demandSteps, "Provide a one-time upgrade cost to calculate the net annual cost."];
      }
      return [
        `Capital to recover = ${money(inputs.capitalCost)} − ${money(annualCosts.appliedUpfrontContribution)} applied upfront = ${money(annualCosts.capitalToRecover)}`,
        `Capital recovery factor over ${inputs.recoveryYears} years at ${number(inputs.financeRatePercent)}% = ${number(annualCosts.capitalRecoveryFactor, 8)}`,
        `Annual utility cost = ${money(annualCosts.annualCapitalCost)} annualized capital + ${money(inputs.annualOperatingCost)} additional cost = ${money(annualCosts.annualCost)}/year`,
        ...demandSteps,
        `Upgrade cost left to recover = max(0, ${money(annualCosts.annualCost)} − ${money(annualCosts.annualUpgradePayments)} annual upgrade payments) = ${money(annualCosts.annualUpgradeCostRemaining)}/year`,
        `Net annual cost = ${money(annualCosts.annualUpgradeCostRemaining)} − ${money(inputs.annualSharedGridContribution)} contribution to existing grid costs = ${money(annualCosts.annualNetCost)}/year`,
      ];
    }
    case "electricityPrice": {
      const { peakMw } = impact.electricityBaseline;
      return [
        `${number(impact.averageMegawatts)} / ${number(peakMw)} = ${number(impact.electricityShare * 100, 4)}% load-to-peak ratio`,
        `${number(PA_RESIDENTIAL_CENTS_PER_KWH)} × ${number(impact.electricityShare, 6)} = +${number(impact.electricityCentsPerKwh, 4)} ¢/kWh (illustrative increment)`,
      ];
    }
    case "waterPrice":
      return [
        `Annual IT energy = (${number(c.facilityMegawatts)} MW / ${number(c.pue)}) × ${number(c.hoursPerYear)} h × 1,000 = ${number(impact.itEnergyKwh)} kWh/year`,
        `Annual site water = ${number(impact.itEnergyKwh)} × ${number(c.siteWueLPerKwh)} = ${number(impact.directWaterLitersPerYear)} L/year`,
        `Daily average = ${number(impact.directWaterLitersPerYear)} / ${LITERS_PER_GALLON} / 365 = ${number(impact.gallonsPerDay)} US gal/day`,
        `${number(impact.gallonsPerDay)} / ${number(PWSA_GALLONS_PER_DAY)} = ${number(impact.waterShare * 100, 4)}% cooling-water-to-production ratio`,
        `$18.28 + $2.13 + $7.32 + $0.88 = $${PWSA_DOLLARS_PER_THOUSAND_GALLONS.toFixed(2)} per 1,000 US gal baseline`,
        `$${number(PWSA_DOLLARS_PER_THOUSAND_GALLONS)} × ${number(impact.waterShare, 6)} = +$${number(impact.waterDollarsPerThousandGallons, 4)} / 1,000 US gal (illustrative increment)`,
      ];

  }
}

export function SimulatorMethodology({ id, impact }: { id: SimulatorMethodId; impact: SimulatorImpact }) {
  const method = SIMULATOR_METHODS[id];
  return (
    <>
      <details className="mt-3 border-t border-border pt-2">
        <summary className="cursor-pointer text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-4" aria-label={`${method.label}: calculation process`}>
          Calculation process
        </summary>
        <div className="mt-3 space-y-4 text-sm leading-6">
          <div>
            <h4 className="font-medium text-foreground">Inputs used</h4>
            <p className="text-muted-foreground">{method.inputs}</p>
          </div>
          <div>
            <h4 className="font-medium text-foreground">Formula</h4>
            {id === "waterPrice" ? <ol className="mt-1 list-decimal space-y-3 pl-5">
              {method.formulas.map((formula) => (
                <li key={formula} className="break-words text-foreground">{formula}</li>
              ))}
            </ol> : <ul className="mt-1 space-y-2">
              {method.formulas.map((formula) => (
                <li key={formula} className="break-words border-l-2 border-border pl-2 font-mono text-sm text-foreground">{formula}</li>
              ))}
            </ul>}
            {id === "air" ? <p className="mt-2 text-muted-foreground">log10 is the base-10 logarithm; exp is the exponential function.</p> : null}
          </div>
          <div>
            <h4 className="font-medium text-foreground">This run</h4>
            <p className="text-muted-foreground">Intermediate values are rounded for display; calculations use full precision.</p>
            <ul className="mt-1 space-y-1 text-muted-foreground">
              {workedCalculation(id, impact).map((line) => <li key={line}>{line}</li>)}
            </ul>
          </div>
          {id === "waterPrice" ? <div className="space-y-1 border-l-2 border-border pl-3" aria-label="Monthly water bill example">
            <h4 className="font-medium text-foreground">Monthly household example</h4>
            <p className="text-muted-foreground">Assume 3,000 US gal/month and a 1,000-gallon minimum for a typical 5/8-inch residential meter. This is a fixed illustration, not your household usage.</p>
            <p className="text-foreground">Usage above the minimum = 3,000 − 1,000 = 2,000 US gal/month.</p>
            <p className="break-words font-mono text-foreground">${impact.waterDollarsPerThousandGallons.toFixed(4)} × (2,000 / 1,000) ≈ +${(impact.waterDollarsPerThousandGallons * 2).toFixed(2)} / month</p>
            <p className="text-muted-foreground">Applies only to the selected usage charges under the assumed rate increase. Minimum charges, DSIC, stormwater, and ALCOSAN treatment are excluded. A complete bill needs the full tariff and household usage.</p>
          </div> : null}
          <div>
            <h4 className="font-medium text-foreground">Assumptions and limits</h4>
            <ul className="mt-1 list-disc space-y-2 pl-4 text-muted-foreground">
              {method.assumptions.map((assumption) => <li key={assumption}>{assumption}</li>)}
            </ul>
          </div>
        </div>
      </details>
      <details className="mt-3 border-t border-border pt-2">
        <summary className="cursor-pointer text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-4" aria-label={`${method.label}: references`}>
          References
        </summary>
        <div className="mt-3 space-y-4 text-sm leading-6">
          <div>
            <h4 className="font-medium text-foreground">Sources and what they support</h4>
            <ul className="mt-1 space-y-3">
              {method.references.map(({ source, supports }) => (
                <li key={source.href}>
                  <a className="text-primary underline underline-offset-2" href={source.href} target="_blank" rel="noreferrer">{source.title}</a>
                  <p className="text-muted-foreground">{source.locator}</p>
                  <p className="text-foreground">{supports}</p>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-muted-foreground">References reviewed {id === "waterPrice" ? "November 28, 2026" : SOURCES_REVIEWED}. Source dates are retained above; inputs are not live utility or weather data.</p>
        </div>
      </details>
    </>
  );
}

export function SimulatorNoiseProcess({ impact }: { impact: SimulatorImpact }) {
  const distance = Math.max(impact.homesMeters, RECEIVER_FLOOR_METERS);
  const source = impact.coolingCells > 0 ? soundPowerDba(impact.coolingCells) : null;
  const spreading = 20 * Math.log10(distance) + 11;
  const absorption = ATMOSPHERE_DB_PER_METER * distance;
  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3 text-sm leading-6">
      <h4 className="font-medium text-foreground">How noise at homes is estimated</h4>
      <p className="text-muted-foreground">Combine the tower cells, then subtract spreading and air-absorption losses.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-muted-foreground">
        <dt className="font-mono text-foreground">N</dt><dd>Identical operating tower cells (at least 1).</dd>
        <dt className="font-mono text-foreground">r</dt><dd>Distance to the home, in meters.</dd>
        <dt className="font-mono text-foreground">α</dt><dd>Air absorption in dB/km; varies with frequency, temperature, and humidity.</dd>
      </dl>
      <ol className="list-decimal space-y-3 pl-5 text-muted-foreground">
        <li>
          <p className="font-medium text-foreground">Combine tower output</p>
          <p className="mt-1 break-words font-mono text-foreground">L<sub>W</sub> = {CELL_SOUND_POWER_DBA} + 10 log<sub>10</sub>(N)</p>
          <p>Assumes {CELL_SOUND_POWER_DBA} dB(A) sound power per full-speed cell from the cited Evapco example. L<sub>W</sub> describes the source, not the sound heard at the home.</p>
        </li>
        <li>
          <p className="font-medium text-foreground">Calculate spreading loss</p>
          <p className="mt-1 break-words font-mono text-foreground">A<sub>div</sub> = 20 log<sub>10</sub>(r / 1 m) + 11</p>
          <p>The 1 m reference cancels the distance units. ISO equation (7).</p>
        </li>
        <li>
          <p className="font-medium text-foreground">Calculate air absorption</p>
          <p className="mt-1 break-words font-mono text-foreground">A<sub>atm</sub> = α × r / 1,000</p>
          <p>Converts distance to kilometers to match α. ISO equation (8).</p>
        </li>
        <li>
          <p className="font-medium text-foreground">Subtract losses to estimate noise at the home</p>
          <p className="mt-1 break-words font-mono text-foreground">L<sub>p</sub> = L<sub>W</sub> − A<sub>div</sub> − A<sub>atm</sub></p>
          <p>L<sub>p</sub> is the received sound pressure level in dBA, assuming zero directivity correction. Simplified ISO equations (3)–(4).</p>
        </li>
      </ol>
      <div className="space-y-1 border-l-2 border-border pl-3" aria-label="Noise calculation for this run">
        <p className="font-medium text-foreground">This run: {impact.coolingCells} cells, {number(distance)} m, α = {ATMOSPHERE_DB_PER_METER * 1000} dB/km</p>
        {source === null || impact.noiseLeqDba === null ? <p className="text-muted-foreground">No operating tower cells: no tower contribution is modeled. This does not mean the location is silent.</p> : <>
          <p className="text-muted-foreground">Source: {source.toFixed(2)} dB; spreading: {spreading.toFixed(2)} dB; air absorption: {absorption.toFixed(2)} dB.</p>
          <p className="break-words font-mono text-foreground">{source.toFixed(2)} − {spreading.toFixed(2)} − {absorption.toFixed(2)} = {impact.noiseLeqDba.toFixed(2)} dBA</p>
        </>}
        <p className="text-muted-foreground">Steady 24-hour operation has the same equivalent level. Hours do not multiply decibels; no day/night penalty is applied.</p>
      </div>
      <p className="text-muted-foreground">Assumes identical independent cells at the same distance. The source value and α = {ATMOSPHERE_DB_PER_METER * 1000} are screening assumptions, not universal constants. Distance is floored at {RECEIVER_FLOOR_METERS} m. Barriers, ground effects, reflections, and background noise are omitted.</p>
    </div>
  );
}

export function SimulatorNoiseReferences() {
  return (
    <details className="mt-3 border-t border-border pt-2">
      <summary className="cursor-pointer text-sm text-primary focus-visible:outline-2 focus-visible:outline-offset-4" aria-label="Noise level references">References</summary>
      <ul className="mt-3 space-y-3 text-sm leading-6">
        {SIMULATOR_NOISE_REFERENCES.map((source) => (
          <li key={source.href}>
            <a className="text-primary underline underline-offset-2" href={source.href} target="_blank" rel="noreferrer">{source.title}</a>
            <p className="text-muted-foreground">{source.locator}</p>
          </li>
        ))}
      </ul>
      <a className="mt-3 block text-sm text-primary underline" href="https://cdn.standards.iteh.ai/samples/20649/e6de5117ed8c487bbf7c8501892063f9/ISO-9613-2-1996.pdf" target="_blank" rel="noreferrer">Read the ISO 1996 equation preview</a>
    </details>
  );
}

export function SimulatorParameterGuide() {
  return (
    <details className="border border-border px-3 py-3">
      <summary className="cursor-pointer text-sm font-medium text-primary focus-visible:outline-2 focus-visible:outline-offset-4">How each parameter affects the results</summary>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Run an estimate, then expand Calculation process for equations, worked values, and assumptions, or References for sources and specific pages. Changing inputs requires a new run.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm leading-6">
          <caption className="sr-only">Simulator parameters, affected results, and calculation relationships</caption>
          <thead><tr className="border-b border-border"><th scope="col" className="py-2 pr-3">Parameter</th><th scope="col" className="py-2">Effect</th></tr></thead>
          <tbody>
            {PARAMETER_IMPACTS.map((row) => (
              <tr key={row.parameter} className="border-b border-border align-top">
                <th scope="row" className="py-2 pr-3 font-medium text-foreground">{row.parameter}</th>
                <td className="py-2 text-muted-foreground"><p className="text-foreground">{row.impacts}</p><p>{row.explanation}</p></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
