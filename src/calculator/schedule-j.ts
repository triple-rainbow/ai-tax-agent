import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { calculateBracketTax, normalizeBrackets, lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Schedule J: Income Averaging for Farmers and Fishermen
 *
 * Simplified implementation: computes lines 1-4 only.
 * Full computation requires 3 years of prior return data (not available).
 */
export function calculateScheduleJ(profile: TaxpayerProfile, taxableIncome: number, farmIncome: number): FormResult {
  if (farmIncome <= 0) {
    return { formId: 'scheduleJ', lineItems: [] };
  }

  const items = [];
  const filingStatus = profile.filingStatus;

  // Line 1: Taxable income from Form 1040 line 15
  items.push(lineItem('scheduleJ.line1', taxableIncome, 'Taxable income', ['1040.line15']));

  // Line 2a: Elected farm income
  const electedFarmIncome = Math.min(farmIncome, taxableIncome);
  items.push(lineItem('scheduleJ.line2a', electedFarmIncome, 'Elected farm income'));

  // Line 3: Subtract line 2a from line 1
  const line3 = taxableIncome - electedFarmIncome;
  items.push(lineItem('scheduleJ.line3', line3, 'Taxable income minus elected farm income', ['scheduleJ.line1', 'scheduleJ.line2a']));

  // Line 4: Tax on line 3 amount using 2025 brackets
  const rawBrackets = taxRules.brackets[filingStatus] as Array<{ rate: number; min: number; max: number | null }>;
  const brackets = normalizeBrackets(rawBrackets);
  const line4 = calculateBracketTax(line3, brackets);
  items.push(lineItem('scheduleJ.line4', line4, 'Tax on amount from line 3', ['scheduleJ.line3']));

  return { formId: 'scheduleJ', lineItems: items };
}
