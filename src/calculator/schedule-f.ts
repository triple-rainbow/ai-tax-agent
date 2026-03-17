import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Schedule F: Profit or Loss From Farming
 * Computes net farm profit or loss from gross farm income and expenses.
 */
export function calculateScheduleF(profile: TaxpayerProfile): FormResult {
  const farmIncome = profile.income.farmIncome;
  if (!farmIncome || farmIncome.length === 0) {
    return { formId: 'scheduleF', lineItems: [] };
  }

  const items = [];

  // Aggregate all farm income entries
  let totalGrossIncome = 0;
  let totalExpenses = 0;

  for (const farm of farmIncome) {
    totalGrossIncome += farm.grossIncome ?? 0;
    totalExpenses += farm.totalExpenses ?? 0;
  }

  // Line 9: Gross farm income
  items.push(lineItem('scheduleF.line9', totalGrossIncome, 'Gross farm income'));

  // Line 33: Total farm expenses
  items.push(lineItem('scheduleF.line33', totalExpenses, 'Total farm expenses'));

  // Line 34: Net farm profit or loss (line 9 - line 33)
  const netFarmProfit = totalGrossIncome - totalExpenses;
  items.push(lineItem('scheduleF.line34', netFarmProfit, 'Net farm profit or loss', ['scheduleF.line9', 'scheduleF.line33']));

  return { formId: 'scheduleF', lineItems: items };
}
