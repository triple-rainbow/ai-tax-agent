import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Form 8949: Sales and Other Dispositions of Capital Assets
 *
 * Splits capital gain transactions into:
 *   Part I: Short-term (rows 1-11 per page, with totals)
 *   Part II: Long-term (rows 1-11 per page, with totals)
 *
 * Feeds into Schedule D lines 1b (short-term) and 8b (long-term).
 */
export function calculateForm8949(profile: TaxpayerProfile): FormResult {
  const allTransactions = profile.income.capitalGains.flatMap(cg => cg.transactions);
  if (allTransactions.length === 0) {
    return { formId: 'form8949', lineItems: [] };
  }

  const items = [];

  const shortTerm = allTransactions.filter(t => t.shortOrLongTerm === 'short');
  const longTerm = allTransactions.filter(t => t.shortOrLongTerm === 'long');

  // Part I: Short-term (up to 11 rows per page)
  let stTotalProceeds = 0;
  let stTotalCost = 0;
  let stTotalGainLoss = 0;

  for (let i = 0; i < Math.min(shortTerm.length, 11); i++) {
    const t = shortTerm[i];
    const row = i + 1;
    items.push(lineItem(`form8949.st.r${row}.desc`, 0, t.description));
    items.push(lineItem(`form8949.st.r${row}.dateAcq`, 0, t.dateAcquired));
    items.push(lineItem(`form8949.st.r${row}.dateSold`, 0, t.dateSold));
    items.push(lineItem(`form8949.st.r${row}.proceeds`, t.proceeds, 'Proceeds'));
    items.push(lineItem(`form8949.st.r${row}.cost`, t.costBasis, 'Cost basis'));
    items.push(lineItem(`form8949.st.r${row}.gainLoss`, t.gainLoss, 'Gain or loss'));
    stTotalProceeds += t.proceeds;
    stTotalCost += t.costBasis;
    stTotalGainLoss += t.gainLoss;
  }

  // Include all transactions in totals even if beyond row 11
  for (let i = 11; i < shortTerm.length; i++) {
    stTotalProceeds += shortTerm[i].proceeds;
    stTotalCost += shortTerm[i].costBasis;
    stTotalGainLoss += shortTerm[i].gainLoss;
  }

  if (shortTerm.length > 0) {
    items.push(lineItem('form8949.st.totalProceeds', stTotalProceeds, 'Total short-term proceeds'));
    items.push(lineItem('form8949.st.totalCost', stTotalCost, 'Total short-term cost'));
    items.push(lineItem('form8949.st.totalGainLoss', stTotalGainLoss, 'Total short-term gain/loss'));
  }

  // Part II: Long-term (up to 11 rows per page)
  let ltTotalProceeds = 0;
  let ltTotalCost = 0;
  let ltTotalGainLoss = 0;

  for (let i = 0; i < Math.min(longTerm.length, 11); i++) {
    const t = longTerm[i];
    const row = i + 1;
    items.push(lineItem(`form8949.lt.r${row}.desc`, 0, t.description));
    items.push(lineItem(`form8949.lt.r${row}.dateAcq`, 0, t.dateAcquired));
    items.push(lineItem(`form8949.lt.r${row}.dateSold`, 0, t.dateSold));
    items.push(lineItem(`form8949.lt.r${row}.proceeds`, t.proceeds, 'Proceeds'));
    items.push(lineItem(`form8949.lt.r${row}.cost`, t.costBasis, 'Cost basis'));
    items.push(lineItem(`form8949.lt.r${row}.gainLoss`, t.gainLoss, 'Gain or loss'));
    ltTotalProceeds += t.proceeds;
    ltTotalCost += t.costBasis;
    ltTotalGainLoss += t.gainLoss;
  }

  for (let i = 11; i < longTerm.length; i++) {
    ltTotalProceeds += longTerm[i].proceeds;
    ltTotalCost += longTerm[i].costBasis;
    ltTotalGainLoss += longTerm[i].gainLoss;
  }

  if (longTerm.length > 0) {
    items.push(lineItem('form8949.lt.totalProceeds', ltTotalProceeds, 'Total long-term proceeds'));
    items.push(lineItem('form8949.lt.totalCost', ltTotalCost, 'Total long-term cost'));
    items.push(lineItem('form8949.lt.totalGainLoss', ltTotalGainLoss, 'Total long-term gain/loss'));
  }

  return { formId: 'form8949', lineItems: items };
}
