import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

export interface Schedule8812Deps {
  form1040: FormResult;
  schedule1: FormResult;
  schedule2: FormResult;
  schedule3: FormResult;
}

/**
 * Schedule 8812: Credits for Qualifying Children and Other Dependents (2025).
 *
 * Part I computes the child tax credit (CTC) and credit for other dependents (ODC).
 *   → CTC goes to Form 1040 line 19
 *
 * Part II-A computes the additional child tax credit (ACTC, refundable).
 *   → ACTC goes to Form 1040 line 28
 */
export function calculateSchedule8812(
  profile: TaxpayerProfile,
  deps: Schedule8812Deps,
): FormResult {
  const items = [];
  const filingStatus = profile.filingStatus;

  // ── Part I: Child Tax Credit and Credit for Other Dependents ──

  // Line 1: AGI from Form 1040 line 11
  const agi = getLine(deps.form1040, '1040.line11');
  items.push(lineItem('schedule8812.line1', agi, 'AGI from Form 1040 line 11'));

  // Line 2d: Excluded income (Puerto Rico etc.) — not implemented, 0
  // Line 3: Add lines 1 and 2d
  items.push(lineItem('schedule8812.line3', agi, 'Modified AGI'));

  // Line 4: Number of qualifying children under age 17 with a required SSN
  const qualifyingChildren = profile.dependents.filter(d => {
    if (!d.dateOfBirth) return false;
    const birthYear = parseInt(d.dateOfBirth.split('-')[0], 10);
    const underAge17 = (profile.taxYear - birthYear) < 17;
    // IRS requires a valid SSN (not ITIN) for the child tax credit.
    // If hasRequiredSSN is not set, default to true for backwards compatibility.
    const hasSSN = d.hasRequiredSSN !== false;
    return underAge17 && hasSSN;
  });
  const numQualifyingChildren = qualifyingChildren.length;
  items.push(lineItem('schedule8812.line4', numQualifyingChildren, 'Number of qualifying children under 17'));

  // Line 5: Multiply line 4 by $2,200
  const ctcAmount = taxRules.childTaxCredit.amount;
  const line5 = numQualifyingChildren * ctcAmount;
  items.push(lineItem('schedule8812.line5', line5, 'Line 4 x $2,200'));

  // Line 6: Number of other dependents (not under 17)
  const otherDependents = profile.dependents.filter(d => {
    if (!d.dateOfBirth) return true; // assume not a qualifying child
    const birthYear = parseInt(d.dateOfBirth.split('-')[0], 10);
    return (profile.taxYear - birthYear) >= 17;
  });
  const numOtherDependents = otherDependents.length;
  if (numOtherDependents > 0) {
    items.push(lineItem('schedule8812.line6', numOtherDependents, 'Number of other dependents'));
  }

  // Line 7: Multiply line 6 by $500
  const line7 = numOtherDependents * 500;
  if (line7 > 0) {
    items.push(lineItem('schedule8812.line7', line7, 'Line 6 x $500'));
  }

  // Line 8: Add lines 5 and 7
  const line8 = line5 + line7;
  items.push(lineItem('schedule8812.line8', line8, 'Total child/dependent credit'));

  // Line 9: Phaseout threshold
  const phaseoutThreshold =
    (taxRules.childTaxCredit.phaseoutThreshold as Record<string, number>)[filingStatus] ?? 200000;
  items.push(lineItem('schedule8812.line9', phaseoutThreshold, 'Phaseout threshold'));

  // Line 10: Subtract line 9 from line 3. If zero or less, enter -0-.
  //   Then round up to next multiple of $1,000
  const excessAgi = Math.max(0, agi - phaseoutThreshold);
  const line10 = Math.ceil(excessAgi / 1000) * 1000;
  items.push(lineItem('schedule8812.line10', line10, 'Excess over phaseout (rounded up)'));

  // Line 11: Multiply line 10 by 5% (0.05)
  const line11 = line10 * 0.05;
  items.push(lineItem('schedule8812.line11', line11, 'Phaseout reduction'));

  // Line 12: Is line 8 more than line 11?
  const line12 = line8 > line11 ? line8 : line11;
  items.push(lineItem('schedule8812.line12', line12, 'Comparison of credit vs reduction'));

  if (line8 <= line11) {
    // No credit — phaseout eliminates it
    items.push(lineItem('schedule8812.line14', 0, 'Child tax credit (phased out)'));
    return { formId: 'schedule8812', lineItems: items };
  }

  // Line 13: Credit Limit Worksheet A (simplified: limited to tax liability)
  // The credit is limited to the tax liability after other credits
  const taxLiability = getLine(deps.form1040, '1040.line18');
  items.push(lineItem('schedule8812.line13', taxLiability, 'Tax liability limit'));

  // Line 14: Smaller of line 12 or line 13 → Form 1040, line 19
  const ctc = Math.max(0, Math.min(line8 - line11, taxLiability));
  items.push(lineItem('schedule8812.line14', ctc, 'Child tax credit → Form 1040 line 19'));

  // ── Part II-A: Additional Child Tax Credit (refundable) ──

  // Line 16a: Subtract line 14 from line 8
  const line16a = Math.max(0, line8 - line11 - ctc);
  if (line16a <= 0 || numQualifyingChildren === 0) {
    return { formId: 'schedule8812', lineItems: items };
  }

  items.push(lineItem('schedule8812.line16a', line16a, 'Remaining credit after CTC'));

  // Line 16b: Number of qualifying children × $1,700
  const refundablePerChild = taxRules.childTaxCredit.refundableAmount;
  const line16b = numQualifyingChildren * refundablePerChild;
  items.push(lineItem('schedule8812.line16b', line16b, 'Refundable limit per child'));

  // Line 17: Smaller of line 16a or 16b
  const line17 = Math.min(line16a, line16b);
  items.push(lineItem('schedule8812.line17', line17, 'Smaller of remaining or refundable limit'));

  // Line 18a: Earned income
  const earnedIncome =
    profile.income.wages.reduce((sum, w) => sum + w.wages, 0) +
    Math.max(0, profile.income.selfEmployment.reduce((sum, se) => sum + se.nonemployeeCompensation, 0));
  items.push(lineItem('schedule8812.line18a', earnedIncome, 'Earned income'));

  // Line 19: Is earned income more than $2,500?
  if (earnedIncome <= 2500) {
    // No ACTC
    return { formId: 'schedule8812', lineItems: items };
  }

  // Line 19: Subtract $2,500 from earned income
  const line19 = earnedIncome - 2500;
  items.push(lineItem('schedule8812.line19', line19, 'Earned income minus $2,500'));

  // Line 20: Multiply line 19 by 15% (0.15)
  const line20 = line19 * 0.15;
  items.push(lineItem('schedule8812.line20', line20, '15% of excess earned income'));

  // Line 27: ACTC (simplified — for most filers, smaller of line 17 or line 20)
  const actc = Math.round(Math.min(line17, line20) * 100) / 100;
  if (actc > 0) {
    items.push(lineItem('schedule8812.line27', actc, 'Additional child tax credit → Form 1040 line 28'));
  }

  return { formId: 'schedule8812', lineItems: items };
}
