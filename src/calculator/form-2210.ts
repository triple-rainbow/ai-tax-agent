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
    currentYearTaxShown: number;
    totalWithheld: number;
  },
): FormResult {
  const est = profile.estimatedPayments ?? {};
  const currentYearTaxShown = Math.max(0, deps.currentYearTaxShown);
  if (currentYearTaxShown <= 0) {
    return { formId: 'form2210', lineItems: [] };
  }

  const items = [];

  const line1 = currentYearTaxShown;
  const line5 = Math.round(line1 * 0.9 * 100) / 100;
  const line6 = Math.round(deps.totalWithheld * 100) / 100;
  const line7 = Math.max(0, Math.round((line5 - line6) * 100) / 100);
  const priorYearTax = est.priorYearTax;
  const priorYearReturnWasFullYear = est.priorYearReturnWasFullYear !== false;
  const highIncomeThreshold = profile.filingStatus === 'married-filing-separately' ? 75000 : 150000;
  const priorYearSafeHarbor = priorYearTax == null || !priorYearReturnWasFullYear
    ? undefined
    : Math.round(priorYearTax * ((est.priorYearAGI ?? 0) > highIncomeThreshold ? 1.1 : 1) * 100) / 100;
  const line8 = priorYearSafeHarbor ?? 0;
  const requiredPayment = priorYearSafeHarbor == null
    ? line5
    : Math.min(line5, priorYearSafeHarbor);

  items.push(lineItem('form2210.line1', line1, 'Current year tax shown on return'));
  items.push(lineItem('form2210.line5', line5, '90% of current year tax'));
  items.push(lineItem('form2210.line6', line6, 'Withholding taxes'));
  items.push(lineItem('form2210.line7', line7, 'Required payment after withholding'));
  if (priorYearSafeHarbor != null) {
    items.push(lineItem('form2210.line8', line8, 'Prior year safe-harbor amount'));
  }
  items.push(lineItem('form2210.line9', requiredPayment, 'Required annual payment'));

  if (priorYearTax === 0 && priorYearReturnWasFullYear) {
    return { formId: 'form2210', lineItems: [] };
  }
  if (line7 < 1000) {
    return { formId: 'form2210', lineItems: [] };
  }

  // Section A — Short Method (quarterly breakdown)
  const requiredInstallment = Math.round(requiredPayment / 4 * 100) / 100;

  const quarters = [
    { payment: est.q1 ?? 0, key: 'q1' },
    { payment: est.q2 ?? 0, key: 'q2' },
    { payment: est.q3 ?? 0, key: 'q3' },
    { payment: est.q4 ?? 0, key: 'q4' },
  ];

  // Distribute withholding evenly across quarters
  const quarterlyWithholding = Math.round(line6 / 4 * 100) / 100;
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
      const qPenalty = Math.round(underpayment * annualRate * penaltyDays[q] / 365 * 100) / 100;
      totalPenalty += qPenalty;
    }
  }

  if (totalPenalty > 0) {
    items.push(lineItem('form2210.secA.penalty', totalPenalty, 'Total estimated tax penalty'));
  }

  return { formId: 'form2210', lineItems: items };
}
