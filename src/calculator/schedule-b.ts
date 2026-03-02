import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Schedule B: Interest and Ordinary Dividends
 * Part I: Interest (lines 1-4)
 * Part II: Ordinary Dividends (lines 5-6)
 */
export function calculateScheduleB(profile: TaxpayerProfile): FormResult {
  const items = [];
  const { interest, dividends } = profile.income;

  // Part I: Interest
  const totalInterest = interest.reduce((sum, i) => sum + i.interestIncome, 0);
  if (totalInterest > 0) {
    items.push(lineItem('scheduleB.line4', totalInterest, 'Total interest', ['1099-INT.interestIncome']));
  }

  // Part II: Ordinary Dividends
  const totalOrdinaryDividends = dividends.reduce((sum, d) => sum + d.ordinaryDividends, 0);
  if (totalOrdinaryDividends > 0) {
    items.push(lineItem('scheduleB.line6', totalOrdinaryDividends, 'Total ordinary dividends', ['1099-DIV.ordinaryDividends']));
  }

  // Track qualified dividends (needed for 1040 line 3a and QDCG worksheet)
  const totalQualifiedDividends = dividends.reduce((sum, d) => sum + (d.qualifiedDividends ?? 0), 0);
  if (totalOrdinaryDividends > 0) {
    items.push(lineItem('scheduleB.qualifiedDividends', totalQualifiedDividends, 'Qualified dividends', ['1099-DIV.qualifiedDividends']));
  }

  return { formId: 'scheduleB', lineItems: items };
}
