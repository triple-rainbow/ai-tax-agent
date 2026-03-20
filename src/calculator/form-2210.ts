import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Form 2210: Underpayment of Estimated Tax by Individuals
 *
 * Uses the Short Method (Section A) which applies when income was
 * received evenly throughout the year.
 *
 * Page 1: Part I — Required Annual Payment (lines 1-9)
 * Page 2: Section A — Short Method (lines 10-19)
 *
 * The penalty result flows to Form 1040 line 38.
 */
export function calculateForm2210(
  profile: TaxpayerProfile,
  deps: {
    totalTax: number;         // Form 1040 line 24
    totalWithheld: number;    // Total withholding (W-2 + 1099)
    priorYearTax: number;     // Prior year's total tax (for safe harbor)
  },
): FormResult {
  const est = profile.estimatedPayments;
  if (!est) {
    return { formId: 'form2210', lineItems: [] };
  }

  const totalEstimated = (est.q1 ?? 0) + (est.q2 ?? 0) + (est.q3 ?? 0) + (est.q4 ?? 0);
  const totalPayments = deps.totalWithheld + totalEstimated + (est.priorYearOverpayment ?? 0);

  // If payments cover tax, no underpayment
  if (totalPayments >= deps.totalTax) {
    return { formId: 'form2210', lineItems: [] };
  }

  const items = [];

  // Part I: Required Annual Payment

  // Line 1: Prior year tax (safe harbor amount)
  items.push(lineItem('form2210.line1', deps.priorYearTax, 'Prior year tax'));

  // Line 6: Current year tax
  items.push(lineItem('form2210.line6', deps.totalTax, 'Current year total tax'));

  // Line 7: Withholding
  items.push(lineItem('form2210.line7', deps.totalWithheld, 'Withholding taxes'));

  // Line 8: Tax minus withholding
  const line8 = Math.max(0, deps.totalTax - deps.totalWithheld);
  items.push(lineItem('form2210.line8', line8, 'Tax minus withholding'));

  // Line 9: Required annual payment = smaller of line 6 (current year tax)
  //   or line 1 (prior year tax). Must also be > $1,000 to have penalty.
  const requiredPayment = Math.min(deps.totalTax, deps.priorYearTax);

  // Safe harbor: no penalty if withholding >= 100% of prior year tax (110% if AGI > $150K)
  if (deps.totalWithheld >= deps.priorYearTax) {
    return { formId: 'form2210', lineItems: [] };
  }

  // No penalty if underpayment < $1,000
  if (line8 < 1000) {
    return { formId: 'form2210', lineItems: [] };
  }

  items.push(lineItem('form2210.line9', requiredPayment, 'Required annual payment'));

  // Section A — Short Method (quarterly breakdown)
  const requiredInstallment = Math.round(requiredPayment / 4 * 100) / 100;

  const quarters = [
    { payment: est.q1 ?? 0, key: 'q1' },
    { payment: est.q2 ?? 0, key: 'q2' },
    { payment: est.q3 ?? 0, key: 'q3' },
    { payment: est.q4 ?? 0, key: 'q4' },
  ];

  // Distribute withholding evenly across quarters
  const quarterlyWithholding = Math.round(deps.totalWithheld / 4 * 100) / 100;
  let totalPenalty = 0;

  // IRS penalty rate for 2025 (approximate — 8% annual, per-quarter)
  const annualRate = 0.08;

  // Days in each penalty period (from due date to April 15 filing date)
  const penaltyDays = [365, 275, 184, 92]; // Q1→Q4 approximate days

  let carryOver = est.priorYearOverpayment ?? 0;

  for (let q = 0; q < 4; q++) {
    const qLabel = `q${q + 1}`;

    items.push(lineItem(`form2210.secA.line10.${qLabel}`, requiredInstallment, `Required installment Q${q + 1}`));

    const qPayment = quarters[q].payment + quarterlyWithholding + carryOver;
    items.push(lineItem(`form2210.secA.line11.${qLabel}`, qPayment, `Payment Q${q + 1}`));

    const underpayment = Math.max(0, requiredInstallment - qPayment);
    const overpayment = Math.max(0, qPayment - requiredInstallment);

    carryOver = overpayment; // Carry forward overpayment

    if (underpayment > 0) {
      items.push(lineItem(`form2210.secA.line14.${qLabel}`, underpayment, `Underpayment Q${q + 1}`));

      items.push(lineItem(`form2210.secA.line16.${qLabel}`, penaltyDays[q], `Days late Q${q + 1}`));

      // Penalty = underpayment × rate × days / 365
      const qPenalty = Math.round(underpayment * annualRate * penaltyDays[q] / 365 * 100) / 100;
      items.push(lineItem(`form2210.secA.line17.${qLabel}`, qPenalty, `Penalty Q${q + 1}`));
      totalPenalty += qPenalty;
    }

    if (overpayment > 0) {
      items.push(lineItem(`form2210.secA.line15.${qLabel}`, overpayment, `Overpayment Q${q + 1}`));
    }
  }

  if (totalPenalty > 0) {
    items.push(lineItem('form2210.secA.penalty', totalPenalty, 'Total estimated tax penalty'));
  }

  return { formId: 'form2210', lineItems: items };
}
