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

  // Line 5d: State and local taxes (capped at SALT limit — $40,000 for 2025)
  const saltCap = getSaltCap(profile.filingStatus);
  const saltTotal = itemized.stateAndLocalTaxes ?? 0;
  const saltDeductible = Math.min(saltTotal, saltCap);
  items.push(lineItem('scheduleA.line5d', saltDeductible, 'State and local taxes (capped)'));

  // Line 8b: Mortgage interest
  const mortgageInterest = itemized.mortgageInterest ?? 0;
  items.push(lineItem('scheduleA.line8b', mortgageInterest, 'Home mortgage interest'));

  // Line 12: Charitable contributions
  const charitable = itemized.charitableContributions ?? 0;
  items.push(lineItem('scheduleA.line12', charitable, 'Charitable contributions'));

  // Line 14: Other deductions
  const otherDeductions = itemized.otherDeductions ?? 0;
  items.push(lineItem('scheduleA.line14', otherDeductions, 'Other deductions'));

  // Line 17: Total itemized deductions
  const total = deductibleMedical + saltDeductible + mortgageInterest + charitable + otherDeductions;
  items.push(lineItem('scheduleA.line17', total, 'Total itemized deductions', ['scheduleA.line4', 'scheduleA.line5d', 'scheduleA.line8b', 'scheduleA.line12', 'scheduleA.line14']));

  return { formId: 'scheduleA', lineItems: items };
}
