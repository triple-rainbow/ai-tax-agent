import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Schedule R: Credit for the Elderly or the Disabled
 *
 * Computes the credit for taxpayers age 65+ (or disabled).
 * Part I determines eligibility box; Part III computes the credit amount.
 */
export function calculateScheduleR(profile: TaxpayerProfile, agi: number, taxLiability: number): FormResult {
  const filingStatus = profile.filingStatus;
  const isOver65 = profile.taxpayer.isOver65 === true;
  const spouseOver65 = profile.spouse?.isOver65 === true;

  // Determine if eligible at all
  const isMFJ = filingStatus === 'married-filing-jointly';
  const isMFS = filingStatus === 'married-filing-separately';

  if (!isOver65 && !spouseOver65) {
    return { formId: 'scheduleR', lineItems: [] };
  }

  const items = [];

  // --- Part I: Check Your Filing Status and Age ---
  // Determine the checkbox number based on filing status and age
  let checkBox: number;

  if (isMFJ) {
    if (isOver65 && spouseOver65) {
      checkBox = 3; // Both 65+
    } else if (isOver65) {
      checkBox = 5; // Only taxpayer 65+
    } else {
      checkBox = 6; // Only spouse 65+
    }
  } else if (isMFS) {
    if (isOver65) {
      checkBox = 8; // MFS, 65+
    } else {
      return { formId: 'scheduleR', lineItems: [] };
    }
  } else {
    // Single, HOH, or QSS
    if (isOver65) {
      checkBox = 1; // 65+ (single/HOH/QSS)
    } else {
      return { formId: 'scheduleR', lineItems: [] };
    }
  }

  items.push(lineItem('scheduleR.partI.checkBox', checkBox, 'Filing status checkbox'));

  // --- Part III: Figure Your Credit ---

  // Line 10: Initial amount based on filing status and checkbox
  let line10: number;
  if ([1, 2, 4, 7].includes(checkBox)) {
    line10 = 5000;
  } else if ([3, 5, 6].includes(checkBox)) {
    line10 = 7500;
  } else {
    // Boxes 8, 9
    line10 = 3750;
  }
  items.push(lineItem('scheduleR.line10', line10, 'Initial amount'));

  // Line 11: Taxable disability income (not implemented)
  const line11 = 0;
  items.push(lineItem('scheduleR.line11', line11, 'Taxable disability income'));

  // Line 12: Smaller of line 10 or line 11 (if disability applies; otherwise line 10)
  // Since we only handle age 65+, use line 10 directly
  const line12 = line10;
  items.push(lineItem('scheduleR.line12', line12, 'Smaller of line 10 or line 11', ['scheduleR.line10', 'scheduleR.line11']));

  // Line 13a: Nontaxable Social Security benefits (not implemented)
  const line13a = 0;
  items.push(lineItem('scheduleR.line13a', line13a, 'Nontaxable SS benefits'));

  // Line 13b: Nontaxable pensions (not implemented)
  const line13b = 0;
  items.push(lineItem('scheduleR.line13b', line13b, 'Nontaxable pensions'));

  // Line 13c: Add 13a and 13b
  const line13c = line13a + line13b;
  items.push(lineItem('scheduleR.line13c', line13c, 'Total nontaxable benefits', ['scheduleR.line13a', 'scheduleR.line13b']));

  // Line 14: AGI from Form 1040 line 11
  items.push(lineItem('scheduleR.line14', agi, 'AGI', ['1040.line11']));

  // Line 15: Threshold based on checkbox
  let line15: number;
  if ([1, 2].includes(checkBox)) {
    line15 = 7500;
  } else if ([3, 4, 5, 6, 7].includes(checkBox)) {
    line15 = 10000;
  } else {
    // Boxes 8, 9
    line15 = 5000;
  }
  items.push(lineItem('scheduleR.line15', line15, 'AGI threshold'));

  // Line 16: Subtract line 15 from line 14. If <= 0, enter 0
  const line16 = Math.max(0, agi - line15);
  items.push(lineItem('scheduleR.line16', line16, 'AGI excess over threshold', ['scheduleR.line14', 'scheduleR.line15']));

  // Line 17: One-half of line 16
  const line17 = line16 / 2;
  items.push(lineItem('scheduleR.line17', line17, 'One-half of line 16', ['scheduleR.line16']));

  // Line 18: Add lines 13c and 17
  const line18 = line13c + line17;
  items.push(lineItem('scheduleR.line18', line18, 'Add lines 13c and 17', ['scheduleR.line13c', 'scheduleR.line17']));

  // Line 19: Subtract line 18 from line 12. If <= 0, no credit
  const line19 = line12 - line18;
  if (line19 <= 0) {
    items.push(lineItem('scheduleR.line19', 0, 'Balance (no credit available)', ['scheduleR.line12', 'scheduleR.line18']));
    return { formId: 'scheduleR', lineItems: items };
  }
  items.push(lineItem('scheduleR.line19', line19, 'Subtract line 18 from line 12', ['scheduleR.line12', 'scheduleR.line18']));

  // Line 20: Multiply line 19 by 15%
  const line20 = line19 * 0.15;
  items.push(lineItem('scheduleR.line20', line20, 'Credit amount (15% of line 19)', ['scheduleR.line19']));

  // Line 21: Tax liability limit (simplified: tax from 1040 line 18 minus credits)
  const line21 = Math.max(0, taxLiability);
  items.push(lineItem('scheduleR.line21', line21, 'Tax liability limit', ['1040.line18']));

  // Line 22: Smaller of line 20 or line 21 -> Schedule 3, line 6d
  const line22 = Math.min(line20, line21);
  items.push(lineItem('scheduleR.line22', line22, 'Credit for the elderly or disabled', ['scheduleR.line20', 'scheduleR.line21']));

  return { formId: 'scheduleR', lineItems: items };
}
