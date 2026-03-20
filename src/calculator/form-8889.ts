import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * 2025 HSA contribution limits (IRS Rev. Proc. 2024-25)
 */
const HSA_LIMITS_2025 = {
  'self-only': 4300,
  family: 8550,
  catchUp: 1000, // age 55+
};

/**
 * Form 8889: Health Savings Accounts
 *
 * Part I: HSA Contributions and Deduction (lines 2-13)
 * Part II: HSA Distributions (lines 14a-16)
 * Part III: Additional Tax (lines 17b-21)
 *
 * The HSA deduction flows to Schedule 1 line 13, reducing AGI.
 */
export function calculateForm8889(profile: TaxpayerProfile): FormResult {
  const hsa = profile.hsa;
  if (!hsa) {
    return { formId: 'form8889', lineItems: [] };
  }

  const items = [];

  // Part I: Contributions and Deduction
  const yourContributions = hsa.contributions;
  const employerContributions = hsa.employerContributions ?? 0;
  const iraFunding = hsa.iraFundingDistribution ?? 0;

  items.push(lineItem('form8889.line2', yourContributions, 'HSA contributions you made for 2025'));
  items.push(lineItem('form8889.line3', employerContributions, 'Employer contributions'));

  if (iraFunding > 0) {
    items.push(lineItem('form8889.line4', iraFunding, 'Qualified HSA funding distribution'));
  }

  // Line 5: Subtract line 4 from line 3
  const line5 = Math.max(0, employerContributions - iraFunding);
  items.push(lineItem('form8889.line5', line5, 'Employer contributions minus IRA funding'));

  // Line 6: Contribution limit
  const contributionLimit = HSA_LIMITS_2025[hsa.coverageType];
  items.push(lineItem('form8889.line6', contributionLimit, 'HSA deduction limit'));

  // Line 7: For simplicity, use line 6 (full-year same coverage)
  items.push(lineItem('form8889.line7', contributionLimit, 'Adjusted limit'));

  // Line 8: Employer contributions
  items.push(lineItem('form8889.line8', employerContributions, 'Employer contributions (W-2 box 12 code W)'));

  // Line 9: Subtract line 8 from line 7
  const line9 = Math.max(0, contributionLimit - employerContributions);
  items.push(lineItem('form8889.line9', line9, 'Limit minus employer contributions'));

  // Line 10: Qualified HSA funding distribution
  items.push(lineItem('form8889.line10', iraFunding, 'Qualified HSA funding distribution'));

  // Line 11: Subtract line 10 from line 9
  const line11 = Math.max(0, line9 - iraFunding);
  items.push(lineItem('form8889.line11', line11, 'Remaining limit'));

  // Line 12: Catch-up contribution
  const catchUp = hsa.isOver55 ? HSA_LIMITS_2025.catchUp : 0;
  if (catchUp > 0) {
    items.push(lineItem('form8889.line12', catchUp, 'Catch-up contribution (age 55+)'));
  }

  // Line 13: HSA deduction — smaller of line 2 or (line 11 + line 12)
  const maxDeduction = line11 + catchUp;
  const hsaDeduction = Math.min(yourContributions, maxDeduction);
  items.push(lineItem('form8889.line13', hsaDeduction, 'HSA deduction'));

  // Part II: Distributions
  const distributions = hsa.distributions ?? 0;
  const qualifiedExpenses = hsa.qualifiedExpenses ?? 0;

  if (distributions > 0) {
    items.push(lineItem('form8889.line14a', distributions, 'Total HSA distributions'));
    items.push(lineItem('form8889.line14c', distributions, 'Distributions minus rollovers'));
    items.push(lineItem('form8889.line15', qualifiedExpenses, 'Qualified medical expenses'));

    // Line 16: Taxable HSA distributions
    const taxableDistributions = Math.max(0, distributions - qualifiedExpenses);
    items.push(lineItem('form8889.line16', taxableDistributions, 'Taxable HSA distributions'));

    // Part III: Additional tax on non-qualified distributions (20%)
    if (taxableDistributions > 0) {
      items.push(lineItem('form8889.line17b', taxableDistributions, 'Distributions subject to 20% additional tax'));
      const additionalTax = Math.round(taxableDistributions * 0.20 * 100) / 100;
      items.push(lineItem('form8889.line20', additionalTax, 'Additional 20% tax'));
      items.push(lineItem('form8889.line21', additionalTax, 'Total additional tax'));
    }
  }

  return { formId: 'form8889', lineItems: items };
}
