import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Schedule SE: Self-Employment Tax
 * Computes Social Security and Medicare tax on net self-employment earnings.
 */
export function calculateScheduleSE(profile: TaxpayerProfile, netSEIncome: number): FormResult {
  if (netSEIncome <= 0) {
    return { formId: 'scheduleSE', lineItems: [] };
  }

  const items = [];

  // Line 2: Net SE income (from Schedule C line 31)
  items.push(lineItem('scheduleSE.line2', netSEIncome, 'Net self-employment income'));

  // Line 3: 92.35% of line 2
  const seBase = netSEIncome * 0.9235;
  items.push(lineItem('scheduleSE.line3', seBase, '92.35% of net SE income'));

  // Line 4a: Social Security portion (capped at wage base)
  // Must account for W-2 wages already subject to SS tax
  const w2SocialSecurityWages = profile.income.wages.reduce((sum, w) => sum + w.socialSecurityWages, 0);
  const ssRemaining = Math.max(0, taxRules.socialSecurityWageBase - w2SocialSecurityWages);
  const ssTaxableBase = Math.min(seBase, ssRemaining);

  // Line 4b: Social Security tax
  const ssTax = ssTaxableBase * taxRules.selfEmploymentTax.socialSecurityRate;
  items.push(lineItem('scheduleSE.line4b', ssTax, 'Social Security tax on SE income'));

  // Line 5: Medicare tax (no wage cap)
  const medicareTax = seBase * taxRules.selfEmploymentTax.medicareRate;
  items.push(lineItem('scheduleSE.line5', medicareTax, 'Medicare tax on SE income'));

  // Line 6: Total SE tax
  const totalSETax = Math.round((ssTax + medicareTax) * 100) / 100;
  items.push(lineItem('scheduleSE.line6', totalSETax, 'Total self-employment tax'));

  // Line 7: Deductible half of SE tax (for Schedule 1 line 15)
  const deductibleHalf = Math.round((totalSETax / 2) * 100) / 100;
  items.push(lineItem('scheduleSE.line7', deductibleHalf, 'Deductible half of SE tax'));

  return { formId: 'scheduleSE', lineItems: items };
}
