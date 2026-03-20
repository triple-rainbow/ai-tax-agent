import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Form 8960: Net Investment Income Tax (NIIT)
 *
 * 3.8% on the lesser of:
 *   (a) Net investment income, or
 *   (b) MAGI above threshold ($200K single, $250K MFJ, $125K MFS)
 *
 * Part I: Net Investment Income
 * Part II: Modified Adjusted Gross Income
 * Part III: Tax Computation
 */
export function calculateForm8960(
  profile: TaxpayerProfile,
  deps: {
    taxableInterest: number;
    ordinaryDividends: number;
    capitalGainLoss: number;
    rentalIncome: number;
    agi: number;
  },
): FormResult {
  const threshold =
    (taxRules.netInvestmentIncomeTax.thresholds as Record<string, number>)[profile.filingStatus] ?? 200000;
  const rate = taxRules.netInvestmentIncomeTax.rate; // 0.038

  // Part I: Net Investment Income
  const taxableInterest = deps.taxableInterest;
  const ordinaryDividends = deps.ordinaryDividends;
  const capitalGains = Math.max(0, deps.capitalGainLoss);
  const rentalIncome = Math.max(0, deps.rentalIncome);

  const grossInvestmentIncome = taxableInterest + ordinaryDividends + capitalGains + rentalIncome;

  // Net investment income (no investment expenses deducted for simplicity)
  const nii = grossInvestmentIncome;

  if (nii <= 0 || deps.agi <= threshold) {
    return { formId: 'form8960', lineItems: [] };
  }

  const items = [];

  items.push(lineItem('form8960.line1', taxableInterest, 'Taxable interest'));
  if (ordinaryDividends > 0) {
    items.push(lineItem('form8960.line2', ordinaryDividends, 'Annuities/dividends'));
  }
  if (rentalIncome > 0) {
    items.push(lineItem('form8960.line3', rentalIncome, 'Rental, royalty, partnership, S corp'));
  }
  if (capitalGains > 0) {
    items.push(lineItem('form8960.line4a', capitalGains, 'Net gain from capital assets'));
  }

  items.push(lineItem('form8960.line8', grossInvestmentIncome, 'Total investment income'));
  items.push(lineItem('form8960.line10', nii, 'Net investment income'));

  // Part II: MAGI
  items.push(lineItem('form8960.line11', deps.agi, 'MAGI'));
  items.push(lineItem('form8960.line13', deps.agi, 'Modified AGI'));

  // Part III: Tax Computation
  items.push(lineItem('form8960.line14', threshold, 'Threshold amount'));

  const magiExcess = Math.max(0, deps.agi - threshold);
  items.push(lineItem('form8960.line15', magiExcess, 'MAGI above threshold'));

  const taxableAmount = Math.min(nii, magiExcess);
  items.push(lineItem('form8960.line16', taxableAmount, 'Smaller of NII or MAGI excess'));

  const niitTax = Math.round(taxableAmount * rate * 100) / 100;
  items.push(lineItem('form8960.line17', niitTax, 'Net Investment Income Tax (3.8%)'));

  return { formId: 'form8960', lineItems: items };
}
