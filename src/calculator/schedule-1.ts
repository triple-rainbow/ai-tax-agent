import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

interface Schedule1Deps {
  scheduleC: FormResult;
}

/**
 * Schedule 1: Additional Income and Adjustments to Income
 * Part I: Additional Income (lines 1-10)
 * Part II: Adjustments to Income (lines 11-26)
 */
export function calculateSchedule1(profile: TaxpayerProfile, deps: Schedule1Deps): FormResult {
  const items = [];

  // --- Part I: Additional Income ---

  // Line 3: Business income or loss (from Schedule C, line 31)
  const schedCNetProfit = deps.scheduleC.lineItems.find(l => l.line === 'scheduleC.line31')?.value ?? 0;
  if (schedCNetProfit !== 0) {
    items.push(lineItem('schedule1.line3', schedCNetProfit, 'Business income (Schedule C)', ['scheduleC.line31']));
  }

  // Line 8z: Other income
  const otherIncome = profile.income.otherIncome.reduce((sum, o) => sum + o.amount, 0);
  if (otherIncome !== 0) {
    items.push(lineItem('schedule1.line8z', otherIncome, 'Other income'));
  }

  // Line 10: Total additional income
  const totalAdditionalIncome = schedCNetProfit + otherIncome;
  items.push(lineItem('schedule1.line10', totalAdditionalIncome, 'Total additional income', ['schedule1.line3', 'schedule1.line8z']));

  // --- Part II: Adjustments to Income ---

  // Line 15: Deductible half of self-employment tax
  let seTaxDeduction = 0;
  if (schedCNetProfit > 0) {
    // SE tax base = 92.35% of net SE income
    const seBase = schedCNetProfit * 0.9235;
    const seTaxRate = taxRules.selfEmploymentTax.totalRate;
    const seTax = seBase * seTaxRate;
    seTaxDeduction = seTax / 2;
    items.push(lineItem('schedule1.line15', seTaxDeduction, 'Deductible half of SE tax', ['scheduleC.line31']));
  }

  // Line 26: Total adjustments
  const totalAdjustments = seTaxDeduction;
  items.push(lineItem('schedule1.line26', totalAdjustments, 'Total adjustments to income', ['schedule1.line15']));

  return { formId: 'schedule1', lineItems: items };
}
