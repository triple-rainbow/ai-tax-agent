import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

function getByStatus(obj: Record<string, number>, filingStatus: string): number {
  return obj[filingStatus] ?? 0;
}

/**
 * Form 6251: Alternative Minimum Tax — Individuals (2025).
 *
 * Part I: Alternative Minimum Taxable Income (AMTI)
 *   Line 1b: Taxable income starting point (1040 line 11b minus line 1a adjustments)
 *   Line 2a: Add back SALT deduction (Schedule A line 7 or standard deduction)
 *   Lines 2b–2t: Various adjustments (not implemented — most are rare)
 *   Line 3: Other adjustments
 *   Line 4: AMTI = combine lines 1b through 3
 *
 * Part II: Alternative Minimum Tax
 *   Line 5: Exemption (with phaseout)
 *   Line 6: AMTI minus exemption
 *   Line 7: Tax computation (26%/28%)
 *   Line 8: AMT foreign tax credit (not implemented)
 *   Line 9: Tentative minimum tax
 *   Line 10: Regular tax (Form 1040 line 16 + Schedule 2 line 1z − Schedule 3 line 1)
 *   Line 11: AMT = line 9 − line 10 (if positive)
 */
export function calculateForm6251(
  profile: TaxpayerProfile,
  taxableIncome: number,
  regularTax: number,
  saltDeducted: number,
): FormResult {
  const items = [];
  const fs = profile.filingStatus;

  // ── Part I: Alternative Minimum Taxable Income ──

  // Line 1b: Starting point — taxable income from Form 1040
  // (Simplified: we use the taxable income directly; line 1a adjustment
  //  for Schedule 1-A is typically zero for most filers)
  items.push(lineItem('form6251.line1', taxableIncome, 'Taxable income (Form 1040 line 15)'));

  // Line 2a: Add back state/local tax deduction (main AMT preference item)
  const addBack = saltDeducted;
  if (addBack > 0) {
    items.push(lineItem('form6251.line2a', addBack, 'State and local taxes added back'));
  }

  // Lines 2b–2t: Various adjustments (not implemented for most taxpayers)
  // Line 3: Other adjustments (not implemented)

  // Line 4: Alternative minimum taxable income (AMTI)
  const amti = taxableIncome + addBack;
  items.push(lineItem('form6251.line4', amti, 'Alternative minimum taxable income'));

  // ── Part II: Alternative Minimum Tax ──

  // Line 5: Exemption with phaseout
  const baseExemption = getByStatus(taxRules.amt.exemption, fs);
  const phaseoutStart = getByStatus(taxRules.amt.phaseoutStart, fs);
  let exemption = baseExemption;
  if (amti > phaseoutStart) {
    const reduction = (amti - phaseoutStart) * 0.25;
    exemption = Math.max(0, baseExemption - reduction);
  }
  items.push(lineItem('form6251.exemption', exemption, 'AMT exemption'));

  // Line 6: Subtract line 5 from line 4
  const amtBase = Math.max(0, amti - exemption);
  items.push(lineItem('form6251.line6', amtBase, 'AMTI minus exemption'));

  if (amtBase <= 0) {
    // No AMT — lines 7, 9, 11 are all 0
    return { formId: 'form6251', lineItems: items };
  }

  // Line 7: Tax computation
  // 26% on first $239,100 ($119,550 if MFS), 28% on remainder
  const amtRates = taxRules.amt.rates;
  const threshold = amtRates[1].threshold;
  let tentativeTax: number;
  if (amtBase <= threshold) {
    tentativeTax = amtBase * amtRates[0].rate;
  } else {
    tentativeTax = threshold * amtRates[0].rate + (amtBase - threshold) * amtRates[1].rate;
  }
  items.push(lineItem('form6251.line7', tentativeTax, 'AMT tax computation'));

  // Line 8: AMT foreign tax credit (not implemented)

  // Line 9: Tentative minimum tax (line 7 − line 8)
  const tentativeMinTax = tentativeTax; // no foreign tax credit
  items.push(lineItem('form6251.tentativeMinTax', tentativeMinTax, 'Tentative minimum tax'));

  // Line 10: Regular tax
  items.push(lineItem('form6251.line10', regularTax, 'Regular tax'));

  // Line 11: AMT = tentative minimum tax − regular tax (if positive)
  const amt = Math.max(0, Math.round((tentativeMinTax - regularTax) * 100) / 100);
  items.push(lineItem('form6251.amt', amt, 'Alternative minimum tax'));

  return { formId: 'form6251', lineItems: items };
}
