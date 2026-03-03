import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Social Security Benefits Worksheet (Form 1040, lines 6a/6b).
 * Determines the taxable portion of Social Security benefits.
 *
 * Returns { totalBenefits, taxableBenefits }.
 */
export function calculateSocialSecurityBenefits(
  profile: TaxpayerProfile,
  agi: number,
): { totalBenefits: number; taxableBenefits: number } {
  const ssBenefits = profile.income.socialSecurity ?? [];
  const totalBenefits = ssBenefits.reduce((sum, s) => sum + s.totalBenefits, 0);

  if (totalBenefits <= 0) {
    return { totalBenefits: 0, taxableBenefits: 0 };
  }

  const filingStatus = profile.filingStatus;
  const ssRules = taxRules.socialSecurityBenefits;

  // MFS who lived with spouse at any time — all benefits potentially taxable at 85%
  // (Simplified: MFS always uses $0 base amounts per the JSON)

  // Line 1: Half of total benefits
  const halfBenefits = totalBenefits / 2;

  // Line 2: Taxable income (AGI) + tax-exempt interest (not modeled, so 0)
  // Note: AGI at this point does NOT include SS benefits (they're added separately)
  const line2 = agi;

  // Line 3: Sum (provisional income)
  const provisionalIncome = halfBenefits + line2;

  // Line 4: Base amount
  const baseAmount = (ssRules.baseAmounts as Record<string, number>)[filingStatus] ?? 25000;

  // Line 5: Subtract base from provisional
  const line5 = provisionalIncome - baseAmount;

  if (line5 <= 0) {
    return { totalBenefits, taxableBenefits: 0 };
  }

  // Line 6: Adjusted base amount
  const adjustedBase = (ssRules.adjustedBaseAmounts as Record<string, number>)[filingStatus] ?? 34000;

  // Line 7: Difference between adjusted base and base
  const line7 = adjustedBase - baseAmount;

  // Line 8: Smaller of line 5 or line 7
  const line8 = Math.min(line5, line7);

  // Line 9: 50% of line 8
  const line9 = line8 * 0.50;

  // Line 10: Fixed amount by filing status
  const line10 = (ssRules.line10Amounts as Record<string, number>)[filingStatus] ?? 9000;

  // Line 11: Subtract line 10 from line 5
  const line11 = Math.max(0, line5 - line10);

  // Line 12: 85% of line 11
  const line12 = line11 * 0.85;

  // Line 13: Sum of line 9 + line 12
  const line13 = line9 + line12;

  // Line 14: 85% of total benefits
  const line14 = totalBenefits * 0.85;

  // Line 15: Taxable benefits = smaller of line 13 or line 14
  const taxableBenefits = Math.round(Math.min(line13, line14) * 100) / 100;

  return { totalBenefits, taxableBenefits };
}
