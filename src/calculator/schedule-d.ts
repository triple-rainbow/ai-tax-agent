import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

const CAPITAL_LOSS_LIMIT = 3000;

/**
 * Schedule D: Capital Gains and Losses
 * Part I: Short-term (lines 1-7)
 * Part II: Long-term (lines 8-15)
 * Part III: Summary (lines 16-21)
 */
export function calculateScheduleD(profile: TaxpayerProfile): FormResult {
  const items = [];
  const { capitalGains } = profile.income;

  const allTransactions = capitalGains.flatMap(cg => cg.transactions);

  if (allTransactions.length === 0) {
    return { formId: 'scheduleD', lineItems: [] };
  }

  // Part I: Short-term
  const shortTermGainLoss = allTransactions
    .filter(t => t.shortOrLongTerm === 'short')
    .reduce((sum, t) => sum + t.gainLoss, 0);

  items.push(lineItem('scheduleD.line7', shortTermGainLoss, 'Net short-term capital gain (loss)', ['1099-B.shortTerm']));

  // Part II: Long-term
  const longTermGainLoss = allTransactions
    .filter(t => t.shortOrLongTerm === 'long')
    .reduce((sum, t) => sum + t.gainLoss, 0);

  items.push(lineItem('scheduleD.line15', longTermGainLoss, 'Net long-term capital gain (loss)', ['1099-B.longTerm']));

  // Part III: Summary
  const totalGainLoss = shortTermGainLoss + longTermGainLoss;

  // Apply $3,000 net capital loss limit
  const limitedGainLoss = totalGainLoss < 0
    ? Math.max(totalGainLoss, -CAPITAL_LOSS_LIMIT)
    : totalGainLoss;

  items.push(lineItem('scheduleD.line16', totalGainLoss, 'Total capital gain (loss) before limit', ['scheduleD.line7', 'scheduleD.line15']));
  items.push(lineItem('scheduleD.line21', limitedGainLoss, 'Capital gain (loss) for 1040 line 7', ['scheduleD.line16']));

  return { formId: 'scheduleD', lineItems: items };
}
