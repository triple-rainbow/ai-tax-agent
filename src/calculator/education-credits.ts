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
 *
 * Page 1:
 *   Part I: Refundable American Opportunity Credit (lines 1-8)
 *   Part II: Nonrefundable Education Credits (lines 9-19)
 *
 * Page 2:
 *   Part III: Student and Institution Info (lines 20-31)
 *     - Lines 27-30: AOTC computation per student
 *     - Line 31: LLC expenses per student
 *
 * Emits both proper Form 8863 line items (for PDF filling) and
 * internal summary items (for Schedule 3 / Form 1040 integration).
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
  const isMFJ = filingStatus === 'married-filing-jointly';

  let totalTentativeAOTC = 0;
  let totalLLCExpenses = 0;

  // Part III: Per-student computation (first student fills lines 27-31)
  for (let i = 0; i < expenses.length; i++) {
    const exp = expenses[i];
    const creditType = exp.creditType ?? 'aotc';
    const qualifiedExpenses = Math.max(0, exp.qualifiedExpenses - (exp.scholarships ?? 0));

    if (qualifiedExpenses <= 0) continue;

    // Emit student name for Part III (first student only for PDF)
    if (i === 0) {
      items.push(lineItem('form8863.p3.name', 0, exp.studentName));
      if (exp.institution) {
        items.push(lineItem('form8863.p3.inst1.name', 0, exp.institution));
      }
    }

    if (creditType === 'aotc') {
      // AOTC: 100% of first $2,000 + 25% of next $2,000 = max $2,500
      const cappedExpenses = Math.min(qualifiedExpenses, 4000);
      const first2000 = Math.min(cappedExpenses, 2000);
      const next2000 = Math.min(Math.max(0, cappedExpenses - 2000), 2000);
      const tentativeCredit = first2000 * aotcRules.first2000Rate + next2000 * aotcRules.next2000Rate;

      // Part III lines 27-30 (first AOTC student)
      if (totalTentativeAOTC === 0) {
        items.push(lineItem('form8863.line27', cappedExpenses, 'Adjusted qualified education expenses'));
        const line28 = Math.max(0, cappedExpenses - 2000);
        items.push(lineItem('form8863.line28', line28, 'Expenses minus $2,000'));
        const line29 = Math.round(line28 * 0.25 * 100) / 100;
        items.push(lineItem('form8863.line29', line29, 'Line 28 × 25%'));
        items.push(lineItem('form8863.line30', Math.round(tentativeCredit * 100) / 100, 'Tentative AOTC'));
      }

      totalTentativeAOTC += tentativeCredit;
    } else {
      // LLC: 20% of up to $10,000 total = max $2,000
      // Line 31 (first LLC student)
      if (totalLLCExpenses === 0) {
        items.push(lineItem('form8863.line31', Math.min(qualifiedExpenses, llcRules.maxExpenses), 'Adjusted qualified education expenses (LLC)'));
      }
      totalLLCExpenses += qualifiedExpenses;
    }
  }

  totalTentativeAOTC = Math.round(totalTentativeAOTC * 100) / 100;

  // Part I: Refundable AOTC (lines 1-8)
  let totalAOTC = 0;
  let refundableAOTC = 0;
  let nonrefundableAOTC = 0;

  if (totalTentativeAOTC > 0) {
    items.push(lineItem('form8863.line1', totalTentativeAOTC, 'Tentative AOTC'));

    const aotcPhaseoutStart = (aotcRules.phaseoutStart as Record<string, number>)[filingStatus] ?? 80000;
    const aotcPhaseoutEnd = (aotcRules.phaseoutEnd as Record<string, number>)[filingStatus] ?? 90000;
    const phaseoutRange = aotcPhaseoutEnd - aotcPhaseoutStart;

    items.push(lineItem('form8863.line2', aotcPhaseoutStart, 'MAGI threshold'));
    items.push(lineItem('form8863.line3', agi, 'Your MAGI'));

    const line4 = Math.max(0, agi - aotcPhaseoutStart);
    if (line4 > 0) {
      items.push(lineItem('form8863.line4', Math.min(line4, phaseoutRange), 'MAGI above threshold'));
      items.push(lineItem('form8863.line5', phaseoutRange, 'Phaseout range'));

      const reductionRatio = Math.min(1, line4 / phaseoutRange);
      items.push(lineItem('form8863.line6', reductionRatio, `${(reductionRatio * 1000).toFixed(0)} / 1000`));

      const factor = Math.max(0, 1 - reductionRatio);
      items.push(lineItem('form8863.line7', factor, `Multiply factor`));

      totalAOTC = Math.round(totalTentativeAOTC * factor * 100) / 100;
    } else {
      totalAOTC = totalTentativeAOTC;
    }

    refundableAOTC = Math.round(totalAOTC * aotcRules.refundablePercent * 100) / 100;
    nonrefundableAOTC = Math.round((totalAOTC - refundableAOTC) * 100) / 100;

    items.push(lineItem('form8863.line8', refundableAOTC, 'Refundable AOTC (40%)'));
  }

  // Part II: Nonrefundable credits (lines 9-19)
  if (nonrefundableAOTC > 0) {
    items.push(lineItem('form8863.line9', nonrefundableAOTC, 'Nonrefundable AOTC'));
  }

  let totalLLC = 0;
  if (totalLLCExpenses > 0) {
    const cappedLLCExpenses = Math.min(totalLLCExpenses, llcRules.maxExpenses);
    const rawLLC = Math.round(cappedLLCExpenses * llcRules.rate * 100) / 100;

    items.push(lineItem('form8863.line10', rawLLC, 'Tentative LLC'));

    const llcPhaseoutStart = (llcRules.phaseoutStart as Record<string, number>)[filingStatus] ?? 80000;
    const llcPhaseoutEnd = (llcRules.phaseoutEnd as Record<string, number>)[filingStatus] ?? 90000;
    const llcPhaseoutRange = llcPhaseoutEnd - llcPhaseoutStart;

    items.push(lineItem('form8863.line11', llcPhaseoutStart, 'LLC MAGI threshold'));
    items.push(lineItem('form8863.line14', agi, 'Your MAGI'));

    const line15 = Math.max(0, agi - llcPhaseoutStart);
    if (line15 > 0) {
      items.push(lineItem('form8863.line15', Math.min(line15, llcPhaseoutRange), 'MAGI above LLC threshold'));
      items.push(lineItem('form8863.line16', llcPhaseoutRange, 'LLC phaseout range'));

      const llcReductionRatio = Math.min(1, line15 / llcPhaseoutRange);
      items.push(lineItem('form8863.line17', llcReductionRatio, `${(llcReductionRatio * 1000).toFixed(0)} / 1000`));

      const llcFactor = Math.max(0, 1 - llcReductionRatio);
      totalLLC = Math.round(rawLLC * llcFactor * 100) / 100;
    } else {
      totalLLC = rawLLC;
    }

    items.push(lineItem('form8863.line18', totalLLC, 'LLC after phaseout'));
  }

  const totalNonrefundable = nonrefundableAOTC + totalLLC;
  if (totalNonrefundable > 0) {
    items.push(lineItem('form8863.line19', totalNonrefundable, 'Total nonrefundable education credits → Schedule 3, line 3'));
  }

  // Internal summary items (consumed by Schedule 3 and Form 1040)
  if (totalAOTC > 0) {
    items.push(lineItem('form8863.aotc', totalAOTC, 'American Opportunity Tax Credit'));
    items.push(lineItem('form8863.aotcRefundable', refundableAOTC, 'Refundable portion of AOTC (40%)'));
    items.push(lineItem('form8863.aotcNonrefundable', nonrefundableAOTC, 'Nonrefundable portion of AOTC'));
  }
  if (totalLLC > 0) {
    items.push(lineItem('form8863.llc', totalLLC, 'Lifetime Learning Credit'));
  }
  if (totalNonrefundable > 0) {
    items.push(lineItem('form8863.totalNonrefundable', totalNonrefundable, 'Total nonrefundable education credits'));
  }
  if (refundableAOTC > 0) {
    items.push(lineItem('form8863.totalRefundable', refundableAOTC, 'Total refundable education credits'));
  }

  return { formId: 'form8863', lineItems: items };
}
