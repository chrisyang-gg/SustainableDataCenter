export type UtilityUpgradeCostInputs = {
  capitalCost: number | null;
  upfrontContribution: number;
  recoveryYears: number;
  financeRatePercent: number;
  annualOperatingCost: number;
  annualUpgradePayment: number;
  annualSharedGridContribution: number;
  contractedDemandMw: number;
  monthlyPeakDemandMw: number;
  minimumBillingPercent: number;
  upgradeChargePerKwMonth: number;
  monthsBilled: number;
};

export const DEFAULT_UTILITY_UPGRADE_COSTS: UtilityUpgradeCostInputs = {
  capitalCost: null,
  upfrontContribution: 0,
  recoveryYears: 20,
  financeRatePercent: 0,
  annualOperatingCost: 0,
  annualUpgradePayment: 0,
  annualSharedGridContribution: 0,
  contractedDemandMw: 0,
  monthlyPeakDemandMw: 0,
  minimumBillingPercent: 0,
  upgradeChargePerKwMonth: 0,
  monthsBilled: 12,
};

function nonnegative(value: number): number {
  return Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, value)) : 0;
}

export function normalizeUtilityUpgradeCosts(input = DEFAULT_UTILITY_UPGRADE_COSTS): UtilityUpgradeCostInputs {
  const { capitalCost } = input;
  return {
    capitalCost: capitalCost !== null && Number.isFinite(capitalCost) && capitalCost >= 0 ? nonnegative(capitalCost) : null,
    upfrontContribution: nonnegative(input.upfrontContribution),
    recoveryYears: Math.floor(nonnegative(input.recoveryYears)) || DEFAULT_UTILITY_UPGRADE_COSTS.recoveryYears,
    financeRatePercent: Math.min(100, nonnegative(input.financeRatePercent)),
    annualOperatingCost: nonnegative(input.annualOperatingCost),
    annualUpgradePayment: nonnegative(input.annualUpgradePayment),
    annualSharedGridContribution: nonnegative(input.annualSharedGridContribution),
    contractedDemandMw: nonnegative(input.contractedDemandMw),
    monthlyPeakDemandMw: nonnegative(input.monthlyPeakDemandMw),
    minimumBillingPercent: Math.min(100, nonnegative(input.minimumBillingPercent)),
    upgradeChargePerKwMonth: nonnegative(input.upgradeChargePerKwMonth),
    monthsBilled: Math.min(12, Math.floor(nonnegative(input.monthsBilled))),
  };
}

export function estimateUtilityUpgradeCosts(input: UtilityUpgradeCostInputs) {
  const minimumBillingMw = input.contractedDemandMw * (input.minimumBillingPercent / 100);
  const billedDemandMw = Math.max(input.monthlyPeakDemandMw, minimumBillingMw);
  const annualDemandPayment = billedDemandMw * 1000 * input.upgradeChargePerKwMonth * input.monthsBilled;
  const rate = input.financeRatePercent / 100;
  const capitalRecoveryFactor = rate === 0
    ? 1 / input.recoveryYears
    : rate / -Math.expm1(-input.recoveryYears * Math.log1p(rate));
  const demand = { minimumBillingMw, billedDemandMw, annualDemandPayment };
  if (input.capitalCost === null) return { ...demand, annualCosts: null };

  const appliedUpfrontContribution = Math.min(input.capitalCost, input.upfrontContribution);
  const capitalToRecover = input.capitalCost - appliedUpfrontContribution;
  const annualCapitalCost = capitalToRecover * capitalRecoveryFactor;
  const annualCost = annualCapitalCost + input.annualOperatingCost;
  const annualUpgradePayments = input.annualUpgradePayment + annualDemandPayment;
  const annualUpgradeCostRemaining = Math.max(0, annualCost - annualUpgradePayments);
  const annualNetCost = annualUpgradeCostRemaining - input.annualSharedGridContribution;

  return {
    ...demand,
    annualCosts: {
      appliedUpfrontContribution,
      capitalToRecover,
      capitalRecoveryFactor,
      annualCapitalCost,
      annualCost,
      annualUpgradePayments,
      annualUpgradeCostRemaining,
      annualNetCost,
    },
  };
}
