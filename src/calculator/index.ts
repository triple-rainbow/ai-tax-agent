import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { TaxResult, FormResult } from '../models/tax-result.js';
import { calculateScheduleA } from './schedule-a.js';
import { calculateScheduleB } from './schedule-b.js';
import { calculateScheduleC } from './schedule-c.js';
import { calculateScheduleD } from './schedule-d.js';
import { calculateSchedule1 } from './schedule-1.js';
import { calculateForm1040 } from './form-1040.js';

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

/**
 * Generates a human-readable summary of the tax return.
 */
function generateSummary(form1040: FormResult, totalRefundOrOwed: number): string {
  const totalIncome = getLine(form1040, '1040.line9');
  const agi = getLine(form1040, '1040.line11');
  const taxableIncome = getLine(form1040, '1040.line15');
  const totalTax = getLine(form1040, '1040.line24');
  const totalWithheld = getLine(form1040, '1040.line33');

  const lines = [
    `Total Income: $${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Adjusted Gross Income: $${agi.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Taxable Income: $${taxableIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Tax: $${totalTax.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Withheld: $${totalWithheld.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
  ];

  if (totalRefundOrOwed > 0) {
    lines.push(`Refund: $${totalRefundOrOwed.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  } else if (totalRefundOrOwed < 0) {
    lines.push(`Amount Owed: $${(-totalRefundOrOwed).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  } else {
    lines.push('No refund or amount owed.');
  }

  return lines.join('\n');
}

/**
 * Main entry point: calculates a complete tax return from a TaxpayerProfile.
 * Pure function — no side effects, no LLM calls.
 */
export function calculateTaxReturn(profile: TaxpayerProfile): TaxResult {
  // Step 1: Calculate independent schedules
  const scheduleB = calculateScheduleB(profile);
  const scheduleC = calculateScheduleC(profile);
  const scheduleD = calculateScheduleD(profile);

  // Step 2: Schedule 1 depends on Schedule C
  const schedule1 = calculateSchedule1(profile, { scheduleC });

  // Step 3: Calculate Form 1040 to get AGI (first pass, with empty Schedule A)
  const emptyScheduleA: FormResult = { formId: 'scheduleA', lineItems: [] };
  const form1040FirstPass = calculateForm1040(profile, {
    scheduleA: emptyScheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
  });
  const agi = getLine(form1040FirstPass, '1040.line11');

  // Step 4: Schedule A needs AGI for medical expense threshold
  const scheduleA = calculateScheduleA(profile, agi);

  // Step 5: Final Form 1040 with complete Schedule A
  const form1040 = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
  });

  // Collect all forms that have content
  const forms = [form1040, schedule1, scheduleA, scheduleB, scheduleC, scheduleD]
    .filter(f => f.lineItems.length > 0);

  const totalTax = getLine(form1040, '1040.line24');
  const totalWithheld = getLine(form1040, '1040.line33');
  const totalRefundOrOwed = totalWithheld - totalTax;

  return {
    forms,
    totalTax,
    totalWithheld,
    totalRefundOrOwed: Math.round(totalRefundOrOwed * 100) / 100,
    summary: generateSummary(form1040, totalRefundOrOwed),
  };
}

// Re-export individual calculators
export { calculateScheduleA } from './schedule-a.js';
export { calculateScheduleB } from './schedule-b.js';
export { calculateScheduleC } from './schedule-c.js';
export { calculateScheduleD } from './schedule-d.js';
export { calculateSchedule1 } from './schedule-1.js';
export { calculateForm1040 } from './form-1040.js';
export { calculateBracketTax, normalizeBrackets, lineItem } from './utils.js';
