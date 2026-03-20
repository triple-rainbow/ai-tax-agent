import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Form 8959: Additional Medicare Tax
 *
 * 0.9% on earned income exceeding:
 *   $200,000 (single, HoH, QSS)
 *   $250,000 (MFJ)
 *   $125,000 (MFS)
 *
 * Part I: Additional Medicare Tax on Medicare wages
 * Part II: Additional Medicare Tax on SE income
 * Part IV: Total
 * Part V: Withholding reconciliation
 */
export function calculateForm8959(
  profile: TaxpayerProfile,
  deps: { totalMedicareWages: number; totalMedicareTaxWithheld: number; netSEIncome: number },
): FormResult {
  const threshold =
    (taxRules.additionalMedicareTax.thresholds as Record<string, number>)[profile.filingStatus] ?? 200000;
  const rate = taxRules.additionalMedicareTax.rate; // 0.009

  const totalEarned = deps.totalMedicareWages + Math.max(0, deps.netSEIncome);
  if (totalEarned <= threshold) {
    return { formId: 'form8959', lineItems: [] };
  }

  const items = [];

  // Part I: Medicare wages
  items.push(lineItem('form8959.line1', deps.totalMedicareWages, 'Medicare wages (W-2 box 5)'));
  // Line 2: Unreported wages (Form 8919) — skipped when 0
  // Line 3: Railroad retirement (RRTA) — skipped when 0
  items.push(lineItem('form8959.line4', deps.totalMedicareWages, 'Total Medicare wages (lines 1+2+3)'));
  items.push(lineItem('form8959.line5', threshold, 'Threshold amount'));

  const wageExcess = Math.max(0, deps.totalMedicareWages - threshold);
  items.push(lineItem('form8959.line6', wageExcess, 'Medicare wages above threshold'));

  const wageTax = Math.round(wageExcess * rate * 100) / 100;
  items.push(lineItem('form8959.line7', wageTax, 'Additional Medicare Tax on wages'));

  // Part II: Self-employment income
  let seTax = 0;
  if (deps.netSEIncome > 0) {
    items.push(lineItem('form8959.line8', deps.netSEIncome, 'Self-employment income'));

    // Reduce threshold by wages already counted
    const reducedThreshold = Math.max(0, threshold - deps.totalMedicareWages);
    items.push(lineItem('form8959.line9', reducedThreshold, 'Threshold reduced by wages'));

    const seExcess = Math.max(0, deps.netSEIncome - reducedThreshold);
    items.push(lineItem('form8959.line10', seExcess, 'SE income above reduced threshold'));

    seTax = Math.round(seExcess * rate * 100) / 100;
    items.push(lineItem('form8959.line11', seTax, 'Additional Medicare Tax on SE income'));
  }

  // Part IV: Total
  const totalAdditionalMedicare = wageTax + seTax;
  items.push(lineItem('form8959.line18', totalAdditionalMedicare, 'Total Additional Medicare Tax'));

  // Part V: Withholding reconciliation
  const withheld = deps.totalMedicareTaxWithheld;
  items.push(lineItem('form8959.line19', withheld, 'Medicare tax withheld (W-2 box 6)'));

  // Regular Medicare tax = 1.45% × Medicare wages
  const regularMedicare = Math.round(deps.totalMedicareWages * 0.0145 * 100) / 100;
  items.push(lineItem('form8959.line20', regularMedicare, 'Regular Medicare tax (1.45%)'));

  // Additional Medicare withholding = total withheld - regular
  const additionalWithholding = Math.max(0, withheld - regularMedicare);
  items.push(lineItem('form8959.line21', additionalWithholding, 'Additional Medicare Tax withholding'));
  items.push(lineItem('form8959.line22', totalAdditionalMedicare, 'Total Additional Medicare Tax'));

  return { formId: 'form8959', lineItems: items };
}
