import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Computes phaseout reduction factor (0 to 1).
 * Returns 1 if fully available, 0 if fully phased out.
 */
function phaseoutFactor(
  agi: number,
  phaseoutStart: Record<string, number>,
  phaseoutEnd: Record<string, number>,
  filingStatus: string,
): number {
  const start = (phaseoutStart as Record<string, number>)[filingStatus] ?? 80000;
  const end = (phaseoutEnd as Record<string, number>)[filingStatus] ?? 90000;
  if (agi <= start) return 1;
  if (agi >= end) return 0;
  return (end - agi) / (end - start);
}

/**
 * Form 8863: Education Credits (AOTC and LLC).
 * Returns FormResult with credit amounts.
 */
export function calculateEducationCredits(profile: TaxpayerProfile, agi: number): FormResult {
  const expenses = profile.educationExpenses ?? [];
  if (expenses.length === 0) {
    return { formId: 'form8863', lineItems: [] };
  }

  const items = [];
  const filingStatus = profile.filingStatus;
  const aotcRules = taxRules.educationCredits.aotc;
  const llcRules = taxRules.educationCredits.llc;

  let totalAOTC = 0;
  let totalAOTCRefundable = 0;
  let totalLLC = 0;

  for (const exp of expenses) {
    const creditType = exp.creditType ?? 'aotc';
    const qualifiedExpenses = exp.qualifiedExpenses - (exp.scholarships ?? 0);

    if (qualifiedExpenses <= 0) continue;

    if (creditType === 'aotc') {
      // AOTC: 100% of first $2,000 + 25% of next $2,000 = max $2,500
      const first2000 = Math.min(qualifiedExpenses, 2000);
      const next2000 = Math.min(Math.max(0, qualifiedExpenses - 2000), 2000);
      const rawCredit = first2000 * aotcRules.first2000Rate + next2000 * aotcRules.next2000Rate;
      const factor = phaseoutFactor(agi, aotcRules.phaseoutStart, aotcRules.phaseoutEnd, filingStatus);
      const credit = rawCredit * factor;
      totalAOTC += credit;
      totalAOTCRefundable += credit * aotcRules.refundablePercent;
    } else {
      // LLC: 20% of up to $10,000 = max $2,000
      const cappedExpenses = Math.min(qualifiedExpenses, llcRules.maxExpenses);
      const rawCredit = cappedExpenses * llcRules.rate;
      const factor = phaseoutFactor(agi, llcRules.phaseoutStart, llcRules.phaseoutEnd, filingStatus);
      totalLLC += rawCredit * factor;
    }
  }

  totalAOTC = Math.round(totalAOTC * 100) / 100;
  totalAOTCRefundable = Math.round(totalAOTCRefundable * 100) / 100;
  totalLLC = Math.round(totalLLC * 100) / 100;

  const nonrefundableAOTC = Math.round((totalAOTC - totalAOTCRefundable) * 100) / 100;
  const totalNonrefundable = nonrefundableAOTC + totalLLC;

  if (totalAOTC > 0) {
    items.push(lineItem('form8863.aotc', totalAOTC, 'American Opportunity Tax Credit'));
    items.push(lineItem('form8863.aotcRefundable', totalAOTCRefundable, 'Refundable portion of AOTC (40%)'));
    items.push(lineItem('form8863.aotcNonrefundable', nonrefundableAOTC, 'Nonrefundable portion of AOTC'));
  }

  if (totalLLC > 0) {
    items.push(lineItem('form8863.llc', totalLLC, 'Lifetime Learning Credit'));
  }

  if (totalNonrefundable > 0) {
    items.push(lineItem('form8863.totalNonrefundable', totalNonrefundable, 'Total nonrefundable education credits'));
  }

  if (totalAOTCRefundable > 0) {
    items.push(lineItem('form8863.totalRefundable', totalAOTCRefundable, 'Total refundable education credits'));
  }

  return { formId: 'form8863', lineItems: items };
}
