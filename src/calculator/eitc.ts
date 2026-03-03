import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

/**
 * Earned Income Tax Credit (EITC) calculator.
 * Uses the EITC formula: min of phase-in credit and phase-out credit.
 *
 * Returns the EITC amount (refundable credit).
 */
export function calculateEITC(
  profile: TaxpayerProfile,
  earnedIncome: number,
  agi: number,
  investmentIncome: number,
): number {
  const filingStatus = profile.filingStatus;

  // EITC not available for MFS
  if (filingStatus === 'married-filing-separately') return 0;

  // Investment income limit
  if (investmentIncome > taxRules.eitc.investmentIncomeLimit) return 0;

  // Count qualifying children (under 19, or under 24 if full-time student)
  const qualifyingChildren = profile.dependents.filter(d => {
    if (!d.dateOfBirth) return false;
    const birthYear = parseInt(d.dateOfBirth.split('-')[0], 10);
    const age = profile.taxYear - birthYear;
    return age < 19; // Simplified: under 19 (full-time student < 24 not modeled)
  }).length;

  const numChildren = Math.min(qualifyingChildren, 3).toString() as '0' | '1' | '2' | '3';

  // Check income limit
  const statusKey = filingStatus === 'qualifying-surviving-spouse' ? 'single' : filingStatus;
  const incomeLimit = (taxRules.eitc.incomeLimit as Record<string, Record<string, number>>)[statusKey]?.[numChildren] ?? 0;
  const higherOfEarnedOrAgi = Math.max(earnedIncome, agi);
  if (higherOfEarnedOrAgi > incomeLimit) return 0;

  // Phase-in: credit increases as earned income rises
  const phaseInRate = (taxRules.eitc.phaseInRate as Record<string, number>)[numChildren];
  const phaseInCredit = earnedIncome * phaseInRate;

  // Max credit
  const maxCredit = (taxRules.eitc.maxCredit as Record<string, number>)[numChildren];

  // Phase-out: credit decreases above threshold
  const phaseOutStart = (taxRules.eitc.phaseOutStart as Record<string, Record<string, number>>)[statusKey]?.[numChildren] ?? 0;
  const phaseOutRate = (taxRules.eitc.phaseOutRate as Record<string, number>)[numChildren];

  let phaseOutReduction = 0;
  if (higherOfEarnedOrAgi > phaseOutStart) {
    phaseOutReduction = (higherOfEarnedOrAgi - phaseOutStart) * phaseOutRate;
  }

  const credit = Math.min(phaseInCredit, maxCredit) - phaseOutReduction;
  return Math.max(0, Math.round(credit * 100) / 100);
}
