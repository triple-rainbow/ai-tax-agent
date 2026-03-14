import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

export interface Schedule2Deps {
  form6251: FormResult;
  scheduleSE: FormResult;
  scheduleH: FormResult;
  /** Total wages from W-2 */
  totalWages: number;
  /** Net self-employment income (Schedule C line 31) */
  netSEIncome: number;
  /** Taxable interest */
  taxableInterest: number;
  /** Ordinary dividends */
  ordinaryDividends: number;
  /** Capital gain/loss */
  capitalGainLoss: number;
  /** AGI */
  agi: number;
  /** Filing status */
  filingStatus: string;
}

/**
 * Schedule 2: Additional Taxes
 *
 * Part I: Tax (lines 1a–3) — feeds into Form 1040 line 17
 * Part II: Other Taxes (lines 4–21) — feeds into Form 1040 line 23
 */
export function calculateSchedule2(
  _profile: TaxpayerProfile,
  deps: Schedule2Deps,
): FormResult {
  const items = [];

  // ── Part I: Tax ──

  // Line 1a: Excess advance premium tax credit repayment (not implemented)
  // Line 1b–1f: Various repayments and recaptures (not implemented)
  // Line 1y: Other additions to tax (not implemented)
  // Line 1z: Add lines 1a through 1y
  // (currently always 0 since none of the sub-lines are implemented)

  // Line 2: Alternative minimum tax (from Form 6251)
  const amt = getLine(deps.form6251, 'form6251.amt');
  if (amt > 0) {
    items.push(lineItem('schedule2.line2', amt, 'Alternative minimum tax', ['form6251.amt']));
  }

  // Line 3: Add lines 1z and 2 → Form 1040, line 17
  const line3 = amt; // line1z is 0
  items.push(lineItem('schedule2.line3', line3, 'Add lines 1z and 2', ['schedule2.line1z', 'schedule2.line2']));

  // ── Part II: Other Taxes ──

  // Line 4: Self-employment tax (from Schedule SE line 6)
  const seTax = getLine(deps.scheduleSE, 'scheduleSE.line6');
  if (seTax > 0) {
    items.push(lineItem('schedule2.line4', seTax, 'Self-employment tax', ['scheduleSE.line6']));
  }

  // Line 5: Social security and Medicare tax on unreported tip income (not implemented)
  // Line 6: Uncollected social security and Medicare tax on wages (not implemented)

  // Line 7: Total additional social security and Medicare tax (lines 5 + 6)
  // Currently 0

  // Line 8: Additional tax on IRAs or other tax-favored accounts (not implemented)

  // Line 9: Household employment taxes (from Schedule H)
  const householdTax = getLine(deps.scheduleH, 'scheduleH.line26');
  if (householdTax > 0) {
    items.push(lineItem('schedule2.line9', householdTax, 'Household employment taxes', ['scheduleH.line26']));
  }

  // Line 10: Reserved for future use

  // Line 11: Additional Medicare Tax (0.9% on earned income above threshold)
  const additionalMedicareThreshold =
    (taxRules.additionalMedicareTax.thresholds as Record<string, number>)[deps.filingStatus] ?? 200000;
  const totalEarnedIncome = deps.totalWages + Math.max(0, deps.netSEIncome);
  let additionalMedicare = 0;
  if (totalEarnedIncome > additionalMedicareThreshold) {
    additionalMedicare =
      Math.round((totalEarnedIncome - additionalMedicareThreshold) * taxRules.additionalMedicareTax.rate * 100) / 100;
    items.push(lineItem('schedule2.line11', additionalMedicare, 'Additional Medicare Tax'));
  }

  // Line 12: Net investment income tax (3.8% on lesser of NII or MAGI above threshold)
  const niitThreshold =
    (taxRules.netInvestmentIncomeTax.thresholds as Record<string, number>)[deps.filingStatus] ?? 200000;
  const nii = deps.taxableInterest + deps.ordinaryDividends + Math.max(0, deps.capitalGainLoss);
  let niit = 0;
  if (nii > 0 && deps.agi > niitThreshold) {
    niit = Math.round(Math.min(nii, deps.agi - niitThreshold) * taxRules.netInvestmentIncomeTax.rate * 100) / 100;
    items.push(lineItem('schedule2.line12', niit, 'Net investment income tax'));
  }

  // Lines 13–16: Various taxes (not implemented)

  // Lines 17a–17z: Other additional taxes (not implemented)
  // Line 18: Total additional taxes (sum of 17a–17z) — currently 0
  // Line 19: Recapture of net EPE (not implemented)

  // Line 21: Total other taxes = lines 4 + 7 through 16 + 18 + 19
  //   → Form 1040, line 23
  const line21 = Math.round((seTax + householdTax + additionalMedicare + niit) * 100) / 100;
  items.push(
    lineItem('schedule2.line21', line21, 'Total other taxes', [
      'schedule2.line4',
      'schedule2.line9',
      'schedule2.line11',
      'schedule2.line12',
    ]),
  );

  return { formId: 'schedule2', lineItems: items };
}
