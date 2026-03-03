import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Computes phaseout-adjusted deduction.
 * Phaseout reduces the deduction linearly over the phaseout range.
 */
function applyPhaseout(
  amount: number,
  magi: number,
  phaseoutStart: number,
  phaseoutRange: number,
): number {
  if (amount <= 0) return 0;
  if (magi <= phaseoutStart) return amount;
  if (magi >= phaseoutStart + phaseoutRange) return 0;
  const reduction = amount * ((magi - phaseoutStart) / phaseoutRange);
  return Math.max(0, amount - reduction);
}

function getByStatus(obj: Record<string, number>, filingStatus: string): number {
  return obj[filingStatus] ?? obj['single'] ?? 0;
}

/**
 * Schedule 1-A: OBBBA 2025 Deductions
 * Part II: Qualified Tips
 * Part III: Qualified Overtime
 * Part IV: Car Loan Interest
 * Part V: Senior Standard Deduction
 *
 * Line 38 flows to Form 1040 line 13b.
 */
export function calculateSchedule1A(profile: TaxpayerProfile, magi: number): FormResult {
  const data = profile.schedule1A;
  if (!data) {
    return { formId: 'schedule1A', lineItems: [] };
  }

  const items = [];
  const fs = profile.filingStatus;
  const rules = taxRules.schedule1A;
  let totalDeduction = 0;

  // Part II: Qualified Tips
  if (data.qualifiedTips && data.qualifiedTips > 0) {
    const capped = Math.min(data.qualifiedTips, rules.tips.maxDeduction);
    const adjusted = applyPhaseout(capped, magi, getByStatus(rules.tips.phaseoutStart, fs), rules.tips.phaseoutRange);
    items.push(lineItem('schedule1A.tips', adjusted, 'Qualified tips deduction'));
    totalDeduction += adjusted;
  }

  // Part III: Qualified Overtime
  if (data.qualifiedOvertime && data.qualifiedOvertime > 0) {
    const maxOT = getByStatus(rules.overtime.maxDeduction, fs);
    const capped = Math.min(data.qualifiedOvertime, maxOT);
    const adjusted = applyPhaseout(capped, magi, getByStatus(rules.overtime.phaseoutStart, fs), rules.overtime.phaseoutRange);
    items.push(lineItem('schedule1A.overtime', adjusted, 'Qualified overtime deduction'));
    totalDeduction += adjusted;
  }

  // Part IV: Car Loan Interest
  if (data.carLoanInterest && data.carLoanInterest > 0 && data.isUSAssembledVehicle) {
    const capped = Math.min(data.carLoanInterest, rules.carLoanInterest.maxDeduction);
    const adjusted = applyPhaseout(capped, magi, getByStatus(rules.carLoanInterest.phaseoutStart, fs), rules.carLoanInterest.phaseoutRange);
    items.push(lineItem('schedule1A.carLoan', adjusted, 'Car loan interest deduction'));
    totalDeduction += adjusted;
  }

  // Part V: Senior Standard Deduction
  const isEligibleSenior = profile.taxpayer.isOver65 || profile.spouse?.isOver65;
  if (isEligibleSenior) {
    let seniorAmount = getByStatus(rules.seniorDeduction.amount, fs);
    // For MFJ, the amount is $12,000 if both are 65+ — already in the data
    // If only one spouse is 65+, halve the MFJ amount
    if (fs === 'married-filing-jointly' && !(profile.taxpayer.isOver65 && profile.spouse?.isOver65)) {
      seniorAmount = seniorAmount / 2;
    }
    const adjusted = applyPhaseout(seniorAmount, magi, getByStatus(rules.seniorDeduction.phaseoutStart, fs), rules.seniorDeduction.phaseoutRange);
    items.push(lineItem('schedule1A.senior', adjusted, 'Senior standard deduction'));
    totalDeduction += adjusted;
  }

  totalDeduction = Math.round(totalDeduction * 100) / 100;

  if (totalDeduction > 0) {
    items.push(lineItem('schedule1A.line38', totalDeduction, 'Total Schedule 1-A deductions'));
  }

  return { formId: 'schedule1A', lineItems: items };
}
