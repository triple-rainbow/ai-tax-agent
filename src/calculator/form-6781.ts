import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Form 6781: Gains and Losses From Section 1256 Contracts and Straddles
 *
 * Part I: Section 1256 contracts marked to market
 *   - Line 1: Individual contracts with gains/losses
 *   - Lines 2-3: Total gains and losses
 *   - Lines 4-8: Net gain/loss with adjustments
 *   - Line 9a: 40% → short-term capital gain/loss
 *   - Line 9b: 60% → long-term capital gain/loss
 *
 * The 60/40 split feeds into Schedule D.
 */
export function calculateForm6781(profile: TaxpayerProfile): FormResult {
  const data = profile.section1256;
  if (!data || data.contracts.length === 0) {
    return { formId: 'form6781', lineItems: [] };
  }

  const items = [];

  // Line 1 table (up to 3 rows)
  let totalGains = 0;
  let totalLosses = 0;

  for (let i = 0; i < Math.min(data.contracts.length, 3); i++) {
    const c = data.contracts[i];
    const row = i + 1;
    items.push(lineItem(`form6781.line1.r${row}.desc`, 0, c.description));
    if (c.gainOrLoss >= 0) {
      items.push(lineItem(`form6781.line1.r${row}.gain`, c.gainOrLoss, 'Gain'));
    } else {
      items.push(lineItem(`form6781.line1.r${row}.loss`, c.gainOrLoss, 'Loss'));
    }
  }

  // Accumulate all contracts for totals
  for (const c of data.contracts) {
    if (c.gainOrLoss >= 0) {
      totalGains += c.gainOrLoss;
    } else {
      totalLosses += c.gainOrLoss; // negative number
    }
  }

  items.push(lineItem('form6781.line2', totalGains, 'Total gains'));
  items.push(lineItem('form6781.line3', totalLosses, 'Total losses'));

  // Line 4: Net gain or loss
  const netGainLoss = totalGains + totalLosses;
  items.push(lineItem('form6781.line4', netGainLoss, 'Net gain or loss'));

  // Line 5: Form 1099-B adjustments
  const adjustment = data.form1099BAdjustment ?? 0;
  if (adjustment !== 0) {
    items.push(lineItem('form6781.line5', adjustment, 'Form 1099-B adjustments'));
  }

  // Line 6: Combine lines 4 and 5
  const line6 = netGainLoss + adjustment;
  items.push(lineItem('form6781.line6', line6, 'Combined net gain/loss'));

  // Line 7: Net section 1256 loss election
  const lossElection = data.netSectionLossElection ?? 0;
  if (lossElection !== 0) {
    items.push(lineItem('form6781.line7', lossElection, 'Net section 1256 loss election'));
  }

  // Line 8: Combine lines 6 and 7
  const line8 = line6 + lossElection;
  items.push(lineItem('form6781.line8', line8, 'Net section 1256 contracts gain/loss'));

  // Line 9: 60/40 split
  const shortTermPortion = Math.round(line8 * 0.40 * 100) / 100;
  const longTermPortion = Math.round(line8 * 0.60 * 100) / 100;

  items.push(lineItem('form6781.line9a', shortTermPortion, '40% short-term capital gain/loss'));
  items.push(lineItem('form6781.line9b', longTermPortion, '60% long-term capital gain/loss'));

  return { formId: 'form6781', lineItems: items };
}
