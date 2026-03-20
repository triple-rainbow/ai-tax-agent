import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Form 7206: Self-Employed Health Insurance Deduction
 *
 * Computes the deduction for health insurance premiums paid by
 * self-employed individuals. The deduction is limited to net
 * self-employment earnings (after deductible half of SE tax).
 *
 * Result (line 14) flows to Schedule 1, line 17.
 */
export function calculateForm7206(
  profile: TaxpayerProfile,
  deps: { netSEIncome: number; halfSETax: number },
): FormResult {
  const data = profile.seHealthInsurance;
  if (!data || data.premiumsPaid <= 0) {
    return { formId: 'form7206', lineItems: [] };
  }

  // Must have SE income to take the deduction
  if (deps.netSEIncome <= 0 && !data.sCorpWages) {
    return { formId: 'form7206', lineItems: [] };
  }

  const items = [];

  // Line 1: Health insurance premiums (non-LTC)
  items.push(lineItem('form7206.line1', data.premiumsPaid, 'Health insurance premiums'));

  // Line 2: Long-term care premiums (age-limited)
  const ltcPremiums = data.longTermCarePremiums ?? 0;
  if (ltcPremiums > 0) {
    items.push(lineItem('form7206.line2', ltcPremiums, 'Long-term care premiums'));
  }

  // Line 3: Total premiums
  const line3 = data.premiumsPaid + ltcPremiums;
  items.push(lineItem('form7206.line3', line3, 'Total premiums'));

  // Line 4: Net profit from business
  items.push(lineItem('form7206.line4', deps.netSEIncome, 'Net self-employment income'));

  // Line 5: Deductible half of SE tax
  items.push(lineItem('form7206.line5', deps.halfSETax, 'Deductible half of SE tax'));

  // Line 6: Net earnings (line 4 - line 5)
  const line6 = Math.max(0, deps.netSEIncome - deps.halfSETax);
  items.push(lineItem('form7206.line6', line6, 'Net earnings after SE tax deduction'));

  // Line 7: Months eligible
  const monthsEligible = data.monthsEligible ?? 12;
  const monthsWithEmployer = data.monthsWithEmployerPlan ?? 0;
  items.push(lineItem('form7206.line7', monthsEligible, 'Months eligible'));

  // Line 8: Prorated premiums (line 3 × eligible months / 12)
  const line8 = Math.round(line3 * monthsEligible / 12 * 100) / 100;
  items.push(lineItem('form7206.line8', line8, 'Prorated premiums'));

  // Line 9: Months with employer plan
  if (monthsWithEmployer > 0) {
    items.push(lineItem('form7206.line9', monthsWithEmployer, 'Months with employer plan'));
  }

  // Line 10: Net months (line 7 - line 9) — informational
  const netMonths = monthsEligible - monthsWithEmployer;
  if (monthsWithEmployer > 0) {
    items.push(lineItem('form7206.line10', netMonths, 'Net eligible months'));
  }

  // Line 11: S corporation wages
  const sCorpWages = data.sCorpWages ?? 0;
  if (sCorpWages > 0) {
    items.push(lineItem('form7206.line11', sCorpWages, 'S corporation wages'));
  }

  // Line 12: Net earnings limit (line 6 + line 11)
  const line12 = line6 + sCorpWages;
  items.push(lineItem('form7206.line12', line12, 'Net earnings limit'));

  // Line 13: Smaller of line 8 or line 12
  const line13 = Math.min(line8, line12);
  items.push(lineItem('form7206.line13', line13, 'Tentative deduction'));

  // Line 14: SE health insurance deduction → Schedule 1, line 17
  items.push(lineItem('form7206.line14', line13, 'Self-employed health insurance deduction'));

  return { formId: 'form7206', lineItems: items };
}
