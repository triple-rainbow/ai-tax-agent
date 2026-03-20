import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

export interface Schedule3Deps {
  form8863: FormResult;
  scheduleR: FormResult;
  form2441: FormResult;
}

/**
 * Schedule 3: Additional Credits and Payments
 *
 * Part I: Nonrefundable Credits (lines 1–8) — feeds into Form 1040 line 20
 * Part II: Other Payments and Refundable Credits (lines 9–15) — feeds into Form 1040 line 31
 */
export function calculateSchedule3(
  _profile: TaxpayerProfile,
  deps: Schedule3Deps,
): FormResult {
  const items = [];

  // ── Part I: Nonrefundable Credits ──

  // Line 1: Foreign tax credit (not implemented)

  // Line 2: Credit for child and dependent care expenses (Form 2441)
  const childCareCredit = getLine(deps.form2441, 'form2441.line11');
  if (childCareCredit > 0) {
    items.push(lineItem('schedule3.line2', childCareCredit, 'Child and dependent care credit', ['form2441.line11']));
  }

  // Line 3: Education credits from Form 8863, line 19 (nonrefundable portion)
  const eduNonrefundable = getLine(deps.form8863, 'form8863.totalNonrefundable');
  if (eduNonrefundable > 0) {
    items.push(lineItem('schedule3.line3', eduNonrefundable, 'Education credits from Form 8863', ['form8863.totalNonrefundable']));
  }

  // Line 4: Retirement savings contributions credit (not implemented)

  // Line 5a: Residential clean energy credit (not implemented)
  // Line 5b: Energy efficient home improvement credit (not implemented)

  // Line 6a: General business credit (not implemented)
  // Line 6b: Credit for prior year minimum tax (not implemented)
  // Line 6c: Adoption credit (not implemented)

  // Line 6d: Credit for the elderly or disabled (from Schedule R)
  const elderlyCredit = getLine(deps.scheduleR, 'scheduleR.line22');
  if (elderlyCredit > 0) {
    items.push(lineItem('schedule3.line6d', elderlyCredit, 'Credit for the elderly or disabled', ['scheduleR.line22']));
  }

  // Lines 6e–6m: Various credits (not implemented)
  // Line 6z: Other nonrefundable credits (not implemented)

  // Line 7: Total other nonrefundable credits (add lines 6a through 6z)
  const line7 = elderlyCredit;
  if (line7 > 0) {
    items.push(lineItem('schedule3.line7', line7, 'Total other nonrefundable credits', ['schedule3.line6d']));
  }

  // Line 8: Add lines 1 through 4, 5a, 5b, and 7 → Form 1040, line 20
  const line8 = childCareCredit + eduNonrefundable + line7;
  items.push(lineItem('schedule3.line8', line8, 'Total nonrefundable credits', ['schedule3.line3', 'schedule3.line7']));

  // ── Part II: Other Payments and Refundable Credits ──

  // Line 9: Net premium tax credit (not implemented)
  // Line 10: Amount paid with request for extension (not implemented)
  // Line 11: Excess social security and tier 1 RRTA tax withheld (not implemented)
  // Line 12: Credit for federal tax on fuels (not implemented)

  // Lines 13a–13d: Various other payments (not implemented)
  // Line 13z: Other refundable credits (not implemented)

  // Line 14: Total other payments or refundable credits (lines 13a through 13z)
  // Currently 0

  // Line 15: Add lines 9 through 12 and 14 → Form 1040, line 31
  // Currently 0

  return { formId: 'schedule3', lineItems: items };
}
