import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import { calculateTaxReturn } from '../calculator/index.js';

export interface FilingStatusOption {
  filingStatus: FilingStatus;
  totalTax: number;
  totalRefundOrOwed: number;
}

export interface DeductionOption {
  strategy: 'standard' | 'itemized';
  totalTax: number;
  totalRefundOrOwed: number;
}

/**
 * Compares multiple filing statuses by running the calculator with each one.
 * Returns options sorted by lowest totalTax first (best option first).
 */
export function compareFilingStatuses(
  partialProfile: Omit<TaxpayerProfile, 'filingStatus'> & { filingStatus?: FilingStatus },
  eligibleStatuses: FilingStatus[],
): FilingStatusOption[] {
  const options: FilingStatusOption[] = [];

  for (const status of eligibleStatuses) {
    // Clone the profile and set the filing status
    const profile: TaxpayerProfile = {
      ...partialProfile,
      filingStatus: status,
      deductions: partialProfile.deductions ?? { strategy: 'standard' as const },
    } as TaxpayerProfile;

    const result = calculateTaxReturn(profile);

    options.push({
      filingStatus: status,
      totalTax: result.totalTax,
      totalRefundOrOwed: result.totalRefundOrOwed,
    });
  }

  // Sort by lowest totalTax first
  options.sort((a, b) => a.totalTax - b.totalTax);

  return options;
}

/**
 * Compares standard vs itemized deduction strategies.
 * Returns options sorted by lowest totalTax first (best option first).
 */
export function compareDeductionStrategies(
  profile: TaxpayerProfile & { deductions: { itemized?: Record<string, number> } },
): DeductionOption[] {
  const options: DeductionOption[] = [];

  // Standard deduction
  const standardProfile: TaxpayerProfile = {
    ...profile,
    deductions: { strategy: 'standard' as const },
  };
  const standardResult = calculateTaxReturn(standardProfile);
  options.push({
    strategy: 'standard',
    totalTax: standardResult.totalTax,
    totalRefundOrOwed: standardResult.totalRefundOrOwed,
  });

  // Itemized deduction (only if itemized data is available)
  const itemizedData = (profile.deductions as any)?.itemized;
  if (itemizedData) {
    const itemizedProfile: TaxpayerProfile = {
      ...profile,
      deductions: {
        strategy: 'itemized' as const,
        itemized: itemizedData,
      },
    };
    const itemizedResult = calculateTaxReturn(itemizedProfile);
    options.push({
      strategy: 'itemized',
      totalTax: itemizedResult.totalTax,
      totalRefundOrOwed: itemizedResult.totalRefundOrOwed,
    });
  }

  // Sort by lowest totalTax first
  options.sort((a, b) => a.totalTax - b.totalTax);

  return options;
}
