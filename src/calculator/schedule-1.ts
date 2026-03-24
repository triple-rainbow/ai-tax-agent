import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

interface Schedule1Deps {
  scheduleC: FormResult;
  scheduleE: FormResult;
  scheduleF: FormResult;
  form7206: FormResult;
}

/**
 * Schedule 1: Additional Income and Adjustments to Income
 * Part I: Additional Income (lines 1-10)
 * Part II: Adjustments to Income (lines 11-26)
 */
export function calculateSchedule1(profile: TaxpayerProfile, deps: Schedule1Deps): FormResult {
  const items = [];
  const educatorExpenses = Math.min(profile.adjustments?.educatorExpenses ?? 0, 300);
  const studentLoanInterest = Math.min(profile.adjustments?.studentLoanInterest ?? 0, 2500);

  // --- Part I: Additional Income ---

  // Line 3: Business income or loss (from Schedule C, line 31)
  const schedCNetProfit = deps.scheduleC.lineItems.find(l => l.line === 'scheduleC.line31')?.value ?? 0;
  if (schedCNetProfit !== 0) {
    items.push(lineItem('schedule1.line3', schedCNetProfit, 'Business income (Schedule C)', ['scheduleC.line31']));
  }

  // Line 5: Rental real estate, royalties, partnerships, S corps, trusts (Schedule E line 41)
  const rentalIncome = deps.scheduleE.lineItems.find(l => l.line === 'scheduleE.line41')?.value ?? 0;
  if (rentalIncome !== 0) {
    items.push(lineItem('schedule1.line5', rentalIncome, 'Rental real estate, royalties (Schedule E)', ['scheduleE.line41']));
  }

  // Line 6: Farm income or loss (Schedule F line 34)
  const farmIncome = deps.scheduleF.lineItems.find(l => l.line === 'scheduleF.line34')?.value ?? 0;
  if (farmIncome !== 0) {
    items.push(lineItem('schedule1.line6', farmIncome, 'Farm income or loss (Schedule F)', ['scheduleF.line34']));
  }

  // Line 8z: Other income
  const otherIncome = profile.income.otherIncome.reduce((sum, o) => sum + o.amount, 0);
  if (otherIncome !== 0) {
    items.push(lineItem('schedule1.line8z', otherIncome, 'Other income'));
  }

  // Line 9: Total other income (add lines 8a through 8z)
  if (otherIncome !== 0) {
    items.push(lineItem('schedule1.line9', otherIncome, 'Total other income', ['schedule1.line8z']));
  }

  // Line 10: Combine lines 1-7 and 9 (total additional income)
  const totalAdditionalIncome = schedCNetProfit + rentalIncome + farmIncome + otherIncome;
  items.push(lineItem('schedule1.line10', totalAdditionalIncome, 'Total additional income', ['schedule1.line3', 'schedule1.line5', 'schedule1.line6', 'schedule1.line9']));

  // --- Part II: Adjustments to Income ---

  // Line 15: Deductible half of self-employment tax
  let seTaxDeduction = 0;
  if (educatorExpenses > 0) {
    items.push(lineItem('schedule1.line11', educatorExpenses, 'Educator expenses'));
  }
  if (schedCNetProfit > 0) {
    // Compute SE tax inline for the deduction (same as Schedule SE)
    const seBase = schedCNetProfit * 0.9235;
    // SE tax: 12.4% SS (up to wage base) + 2.9% Medicare
    // For the deduction, we use the full computation
    const ssTax = seBase * 0.124; // Simplified: assumes below wage base
    const medicareTax = seBase * 0.029;
    const totalSETax = ssTax + medicareTax;
    seTaxDeduction = Math.round((totalSETax / 2) * 100) / 100;
    items.push(lineItem('schedule1.line15', seTaxDeduction, 'Deductible half of SE tax', ['scheduleC.line31']));
  }

  // Line 17: Self-employed health insurance deduction (from Form 7206)
  const seHealthDeduction = deps.form7206.lineItems.find(l => l.line === 'form7206.line14')?.value ?? 0;
  if (seHealthDeduction > 0) {
    items.push(lineItem('schedule1.line17', seHealthDeduction, 'Self-employed health insurance deduction', ['form7206.line14']));
  }

  if (studentLoanInterest > 0) {
    items.push(lineItem('schedule1.line21', studentLoanInterest, 'Student loan interest deduction'));
  }

  // Line 26: Total adjustments
  const totalAdjustments = educatorExpenses + seTaxDeduction + seHealthDeduction + studentLoanInterest;
  items.push(lineItem('schedule1.line26', totalAdjustments, 'Total adjustments to income', ['schedule1.line11', 'schedule1.line15', 'schedule1.line17', 'schedule1.line21']));

  return { formId: 'schedule1', lineItems: items };
}
