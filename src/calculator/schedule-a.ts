import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

const MEDICAL_THRESHOLD_RATE = 0.075;

function getSaltCap(filingStatus: string): number {
  return (taxRules.saltCap as Record<string, any>)[filingStatus] ?? 40000;
}

/**
 * Schedule A: Itemized Deductions
 * Only computed when taxpayer elects itemized deductions.
 * AGI must be passed in for the medical expense threshold (7.5% of AGI).
 */
export function calculateScheduleA(profile: TaxpayerProfile, agi: number = 0): FormResult {
  if (profile.deductions.strategy !== 'itemized') {
    return { formId: 'scheduleA', lineItems: [] };
  }

  const itemized = profile.deductions.itemized;
  const items = [];

  // --- Medical and Dental Expenses (Lines 1-4) ---

  // Line 1: Medical and dental expenses
  const medicalExpenses = itemized.medicalExpenses ?? 0;
  items.push(lineItem('scheduleA.line1', medicalExpenses, 'Medical and dental expenses'));

  // Line 2: AGI (for reference)
  items.push(lineItem('scheduleA.line2', agi, 'AGI'));

  // Line 3: 7.5% of AGI threshold
  const medicalThreshold = agi * MEDICAL_THRESHOLD_RATE;
  items.push(lineItem('scheduleA.line3', medicalThreshold, '7.5% of AGI'));

  // Line 4: Deductible medical expenses (line 1 - line 3, min 0)
  const deductibleMedical = Math.max(0, medicalExpenses - medicalThreshold);
  items.push(lineItem('scheduleA.line4', deductibleMedical, 'Deductible medical expenses', ['scheduleA.line1', 'scheduleA.line3']));

  // --- Taxes You Paid (Lines 5-7) ---

  // Line 5d: Total state and local taxes (before cap)
  const saltCap = getSaltCap(profile.filingStatus);
  const saltTotal = itemized.stateAndLocalTaxes ?? 0;
  items.push(lineItem('scheduleA.line5d', saltTotal, 'State and local taxes (total)', ['scheduleA.line5a', 'scheduleA.line5b', 'scheduleA.line5c']));

  // Line 5e: Smaller of line 5d or $40,000 ($20,000 if MFS)
  const saltDeductible = Math.min(saltTotal, saltCap);
  items.push(lineItem('scheduleA.line5e', saltDeductible, 'State and local taxes (capped)'));

  // Line 7: Total taxes paid (line 5e + line 6)
  items.push(lineItem('scheduleA.line7', saltDeductible, 'Total taxes paid', ['scheduleA.line5e']));

  // --- Interest You Paid (Lines 8-10) ---

  // Line 8a: Home mortgage interest reported on Form 1098
  const mortgageInterest = itemized.mortgageInterest ?? 0;
  items.push(lineItem('scheduleA.line8a', mortgageInterest, 'Home mortgage interest (Form 1098)'));

  // Line 8e: Add lines 8a through 8c
  items.push(lineItem('scheduleA.line8e', mortgageInterest, 'Total mortgage interest', ['scheduleA.line8a']));

  // Line 10: Total interest paid (line 8e + line 9)
  items.push(lineItem('scheduleA.line10', mortgageInterest, 'Total interest paid', ['scheduleA.line8e']));

  // --- Gifts to Charity (Lines 11-14) ---

  // Line 11: Gifts by cash or check
  const charitable = itemized.charitableContributions ?? 0;
  items.push(lineItem('scheduleA.line11', charitable, 'Gifts by cash or check'));

  // Line 14: Total charitable (add lines 11-13)
  items.push(lineItem('scheduleA.line14', charitable, 'Total gifts to charity', ['scheduleA.line11']));

  // --- Other Itemized Deductions (Line 16) ---

  // Line 16: Other itemized deductions
  const otherDeductions = itemized.otherDeductions ?? 0;
  if (otherDeductions > 0) {
    items.push(lineItem('scheduleA.line16', otherDeductions, 'Other itemized deductions'));
  }

  // --- Total (Line 17) ---

  // Line 17: Total itemized deductions (add lines 4, 7, 10, 14, 15, 16)
  const total = deductibleMedical + saltDeductible + mortgageInterest + charitable + otherDeductions;
  items.push(lineItem('scheduleA.line17', total, 'Total itemized deductions', ['scheduleA.line4', 'scheduleA.line7', 'scheduleA.line10', 'scheduleA.line14', 'scheduleA.line16']));

  return { formId: 'scheduleA', lineItems: items };
}
