import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Qualified Business Income (QBI) Deduction — Form 8995 simplified method.
 * Available when taxable income is at or below the threshold ($197,300 / $394,600).
 * Deduction = 20% of QBI, limited to 20% of taxable income (before QBI deduction).
 *
 * Returns the QBI deduction amount for Form 1040 line 13a.
 */
export function calculateQBIDeduction(
  profile: TaxpayerProfile,
  taxableIncomeBeforeQBI: number,
): number {
  const seIncome = profile.income.selfEmployment.reduce(
    (sum, se) => sum + se.nonemployeeCompensation,
    0,
  );

  if (seIncome <= 0) return 0;

  const filingStatus = profile.filingStatus;
  const threshold = (taxRules.qbiDeduction.simplifiedThreshold as Record<string, number>)[filingStatus] ?? 197300;

  // Only use simplified method if taxable income is at or below threshold
  if (taxableIncomeBeforeQBI > threshold) return 0;

  // QBI = net SE income minus deductible half of SE tax
  const seBase = seIncome * 0.9235;
  const seTax = seBase * taxRules.selfEmploymentTax.totalRate;
  const deductibleHalf = seTax / 2;
  const qbi = seIncome - deductibleHalf;

  if (qbi <= 0) return 0;

  // 20% of QBI, limited to 20% of taxable income before QBI deduction
  const deduction = Math.min(
    qbi * taxRules.qbiDeduction.rate,
    taxableIncomeBeforeQBI * taxRules.qbiDeduction.rate,
  );

  return Math.round(Math.max(0, deduction) * 100) / 100;
}
