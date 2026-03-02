import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Schedule C: Profit or Loss from Business (Sole Proprietorship)
 * Simplified: gross income from 1099-NEC, no expenses for v1.
 */
export function calculateScheduleC(profile: TaxpayerProfile): FormResult {
  const items = [];
  const { selfEmployment } = profile.income;

  if (selfEmployment.length === 0) {
    return { formId: 'scheduleC', lineItems: [] };
  }

  const grossIncome = selfEmployment.reduce((sum, se) => sum + se.nonemployeeCompensation, 0);

  items.push(lineItem('scheduleC.line1', grossIncome, 'Gross income (1099-NEC)', ['1099-NEC.nonemployeeCompensation']));
  items.push(lineItem('scheduleC.line4', grossIncome, 'Gross profit', ['scheduleC.line1']));
  items.push(lineItem('scheduleC.line7', grossIncome, 'Gross income', ['scheduleC.line4']));

  // No expenses in simplified version
  items.push(lineItem('scheduleC.line28', 0, 'Total expenses'));
  items.push(lineItem('scheduleC.line31', grossIncome, 'Net profit (or loss)', ['scheduleC.line7', 'scheduleC.line28']));

  return { formId: 'scheduleC', lineItems: items };
}
