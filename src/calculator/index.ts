import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { TaxResult, FormResult } from '../models/tax-result.js';
import { calculateScheduleA } from './schedule-a.js';
import { calculateScheduleB } from './schedule-b.js';
import { calculateScheduleC } from './schedule-c.js';
import { calculateScheduleD } from './schedule-d.js';
import { calculateSchedule1 } from './schedule-1.js';
import { calculateScheduleSE } from './schedule-se.js';
import { calculateSchedule1A } from './schedule-1a.js';
import { calculateForm1040 } from './form-1040.js';
import { calculateForm6251 } from './form-6251.js';
import { calculateEducationCredits } from './education-credits.js';
import { calculateQBIDeduction } from './qbi-deduction.js';
import { calculateSocialSecurityBenefits } from './social-security-worksheet.js';
import { calculateEITC } from './eitc.js';
import { logDetail, logSub, logFormResult } from './logger.js';
import { fmtUSD } from './utils.js';

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

/**
 * Compute IRA distribution amounts (lines 4a/4b).
 */
function computeIRADistributions(profile: TaxpayerProfile): { gross: number; taxable: number } {
  const dists = profile.income.iraDistributions ?? [];
  if (dists.length === 0) return { gross: 0, taxable: 0 };

  let gross = 0;
  let taxable = 0;
  for (const d of dists) {
    gross += d.grossDistribution;
    if (d.taxableAmountNotDetermined) {
      taxable += d.grossDistribution;
    } else {
      taxable += d.taxableAmount ?? d.grossDistribution;
    }
  }

  return { gross, taxable };
}

/**
 * Compute pension/annuity amounts (lines 5a/5b).
 */
function computePensionAnnuities(profile: TaxpayerProfile): { gross: number; taxable: number } {
  const dists = profile.income.pensionAnnuities ?? [];
  if (dists.length === 0) return { gross: 0, taxable: 0 };

  let gross = 0;
  let taxable = 0;
  for (const d of dists) {
    gross += d.grossDistribution;
    if (d.taxableAmountNotDetermined && d.employeeContributions) {
      taxable += d.grossDistribution - (d.employeeContributions ?? 0);
    } else if (d.taxableAmountNotDetermined) {
      taxable += d.grossDistribution;
    } else {
      taxable += d.taxableAmount ?? d.grossDistribution;
    }
  }

  taxable = Math.max(0, taxable);
  return { gross, taxable };
}

/**
 * Generates a human-readable summary of the tax return.
 */
function generateSummary(form1040: FormResult, totalRefundOrOwed: number): string {
  const totalIncome = getLine(form1040, '1040.line9');
  const agi = getLine(form1040, '1040.line11');
  const taxableIncome = getLine(form1040, '1040.line15');
  const totalTax = getLine(form1040, '1040.line24');
  const totalPayments = getLine(form1040, '1040.line33');

  const lines = [
    `Total Income: $${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Adjusted Gross Income: $${agi.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Taxable Income: $${taxableIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Tax: $${totalTax.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Payments: $${totalPayments.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
  ];

  if (totalRefundOrOwed > 0) {
    lines.push(`Refund: $${totalRefundOrOwed.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  } else if (totalRefundOrOwed < 0) {
    lines.push(`Amount Owed: $${(-totalRefundOrOwed).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  } else {
    lines.push('No refund or amount owed.');
  }

  return lines.join('\n');
}

function logSchedule(label: string, form: FormResult): void {
  if (form.lineItems.length === 0) {
    logDetail(`${label}: (empty — not applicable)`);
    return;
  }
  logDetail(`${label}:`);
  logFormResult(form);
}

/**
 * Main entry point: calculates a complete tax return from a TaxpayerProfile.
 * Pure function — no LLM calls.
 */
export function calculateTaxReturn(profile: TaxpayerProfile): TaxResult {
  // Step 1: Calculate independent schedules
  logDetail('Step 1: Computing independent schedules...');
  const scheduleB = calculateScheduleB(profile);
  logSchedule('Schedule B (Interest & Dividends)', scheduleB);

  const scheduleC = calculateScheduleC(profile);
  logSchedule('Schedule C (Self-Employment)', scheduleC);

  const scheduleD = calculateScheduleD(profile);
  logSchedule('Schedule D (Capital Gains)', scheduleD);

  // Step 2: Schedule 1 depends on Schedule C
  logDetail('Step 2: Computing Schedule 1 (Additional Income & Adjustments)...');
  const schedule1 = calculateSchedule1(profile, { scheduleC });
  logSchedule('Schedule 1', schedule1);

  // Step 3: Schedule SE depends on Schedule C net profit
  const netSEIncome = scheduleC.lineItems.find(l => l.line === 'scheduleC.line31')?.value ?? 0;
  logDetail(`Step 3: Computing Schedule SE (Self-Employment Tax), net SE income: ${fmtUSD(netSEIncome)}...`);
  const scheduleSE = calculateScheduleSE(profile, netSEIncome);
  logSchedule('Schedule SE', scheduleSE);

  // Step 4: IRA/pension
  const iraDistributions = computeIRADistributions(profile);
  const pensionAnnuities = computePensionAnnuities(profile);
  if (iraDistributions.gross > 0) {
    logDetail(`Step 4: IRA distributions — gross: ${fmtUSD(iraDistributions.gross)}, taxable: ${fmtUSD(iraDistributions.taxable)}`);
  }
  if (pensionAnnuities.gross > 0) {
    logDetail(`Step 4: Pension/annuities — gross: ${fmtUSD(pensionAnnuities.gross)}, taxable: ${fmtUSD(pensionAnnuities.taxable)}`);
  }

  // Step 5: First pass — get AGI
  logDetail('Step 5: Form 1040 pass 1 (computing AGI)...');
  const emptyScheduleA: FormResult = { formId: 'scheduleA', lineItems: [] };
  const emptyForm6251: FormResult = { formId: 'form6251', lineItems: [] };
  const emptyForm8863: FormResult = { formId: 'form8863', lineItems: [] };
  const emptySchedule1A: FormResult = { formId: 'schedule1A', lineItems: [] };

  const form1040FirstPass = calculateForm1040(profile, {
    scheduleA: emptyScheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A: emptySchedule1A,
    form6251: emptyForm6251,
    form8863: emptyForm8863,
    socialSecurity: { totalBenefits: 0, taxableBenefits: 0 },
    iraDistributions,
    pensionAnnuities,
    qbiDeduction: 0,
    eitcAmount: 0,
  });
  const agi = getLine(form1040FirstPass, '1040.line11');
  const totalIncome = getLine(form1040FirstPass, '1040.line9');
  const stdDeduction = getLine(form1040FirstPass, '1040.line12');
  logSub(`Total income (line 9): ${fmtUSD(totalIncome)}`);
  logSub(`AGI (line 11): ${fmtUSD(agi)}`);
  logSub(`Standard deduction (line 12): ${fmtUSD(stdDeduction)}`);

  // Step 6: Social Security benefits
  const socialSecurity = calculateSocialSecurityBenefits(profile, agi);
  if (socialSecurity.totalBenefits > 0) {
    logDetail(`Step 6: Social Security — total: ${fmtUSD(socialSecurity.totalBenefits)}, taxable: ${fmtUSD(socialSecurity.taxableBenefits)}`);
  } else {
    logDetail('Step 6: Social Security — none');
  }

  // Step 7: Schedule A
  logDetail(`Step 7: Computing Schedule A (Itemized Deductions) with AGI ${fmtUSD(agi)}...`);
  const scheduleA = calculateScheduleA(profile, agi);
  logSchedule('Schedule A', scheduleA);

  // Step 8: Schedule 1-A
  logDetail('Step 8: Computing Schedule 1-A (IRA Deduction, Student Loan Interest)...');
  const schedule1A = calculateSchedule1A(profile, agi);
  logSchedule('Schedule 1-A', schedule1A);

  // Step 9: QBI deduction
  const deduction = profile.deductions.strategy === 'itemized'
    ? getLine(scheduleA, 'scheduleA.line17')
    : getLine(form1040FirstPass, '1040.line12');
  const taxableIncomeBeforeQBI = Math.max(0, agi - deduction);
  const qbiDeduction = calculateQBIDeduction(profile, taxableIncomeBeforeQBI);
  logDetail(`Step 9: QBI deduction — taxable income before QBI: ${fmtUSD(taxableIncomeBeforeQBI)}, QBI deduction: ${fmtUSD(qbiDeduction)}`);

  // Step 10: Education credits
  const form8863 = calculateEducationCredits(profile, agi);
  if (form8863.lineItems.length > 0) {
    logDetail('Step 10: Education credits (Form 8863):');
    logFormResult(form8863);
  } else {
    logDetail('Step 10: Education credits — none');
  }

  // Step 11: EITC
  const earnedIncome = profile.income.wages.reduce((sum, w) => sum + w.wages, 0) + Math.max(0, netSEIncome);
  const investmentIncome = profile.income.interest.reduce((sum, i) => sum + i.interestIncome, 0) +
    profile.income.dividends.reduce((sum, d) => sum + d.ordinaryDividends, 0) +
    Math.max(0, getLine(scheduleD, 'scheduleD.line21'));
  const eitcAmount = calculateEITC(profile, earnedIncome, agi, investmentIncome);
  logDetail(`Step 11: EITC — earned income: ${fmtUSD(earnedIncome)}, investment income: ${fmtUSD(investmentIncome)}, EITC: ${fmtUSD(eitcAmount)}`);

  // Step 12: Second pass
  logDetail('Step 12: Form 1040 pass 2 (with all credits, no AMT yet)...');
  const form1040SecondPass = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A,
    form6251: emptyForm6251,
    form8863,
    socialSecurity,
    iraDistributions,
    pensionAnnuities,
    qbiDeduction,
    eitcAmount,
  });
  const taxBeforeAMT = getLine(form1040SecondPass, '1040.line16');
  const taxableIncomePass2 = getLine(form1040SecondPass, '1040.line15');
  logSub(`Taxable income (line 15): ${fmtUSD(taxableIncomePass2)}`);
  logSub(`Tax (line 16): ${fmtUSD(taxBeforeAMT)}`);

  // Step 13: AMT
  const regularTax = getLine(form1040SecondPass, '1040.line16');
  const taxableIncome = getLine(form1040SecondPass, '1040.line15');
  const saltDeducted = getLine(scheduleA, 'scheduleA.line5e');
  logDetail(`Step 13: Computing AMT (Form 6251) — regular tax: ${fmtUSD(regularTax)}, SALT deducted: ${fmtUSD(saltDeducted)}...`);
  const form6251 = calculateForm6251(profile, taxableIncome, regularTax, saltDeducted);
  logSchedule('Form 6251 (AMT)', form6251);

  // Step 14: Final Form 1040
  logDetail('Step 14: Form 1040 final pass (with AMT)...');
  const form1040 = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A,
    form6251,
    form8863,
    socialSecurity,
    iraDistributions,
    pensionAnnuities,
    qbiDeduction,
    eitcAmount,
  });
  logDetail('Form 1040 (final):');
  logFormResult(form1040);

  // Collect all forms that have content
  const forms = [
    form1040, schedule1, scheduleA, scheduleB, scheduleC, scheduleD,
    scheduleSE, schedule1A, form6251, form8863,
  ].filter(f => f.lineItems.length > 0);

  const totalTax = getLine(form1040, '1040.line24');
  const totalPayments = getLine(form1040, '1040.line33');
  const totalRefundOrOwed = totalPayments - totalTax;

  return {
    forms,
    totalTax,
    totalWithheld: totalPayments,
    totalRefundOrOwed: Math.round(totalRefundOrOwed * 100) / 100,
    summary: generateSummary(form1040, totalRefundOrOwed),
  };
}

// Re-export individual calculators
export { calculateScheduleA } from './schedule-a.js';
export { calculateScheduleB } from './schedule-b.js';
export { calculateScheduleC } from './schedule-c.js';
export { calculateScheduleD } from './schedule-d.js';
export { calculateSchedule1 } from './schedule-1.js';
export { calculateScheduleSE } from './schedule-se.js';
export { calculateSchedule1A } from './schedule-1a.js';
export { calculateForm1040 } from './form-1040.js';
export { calculateForm6251 } from './form-6251.js';
export { calculateEducationCredits } from './education-credits.js';
export { calculateQBIDeduction } from './qbi-deduction.js';
export { calculateSocialSecurityBenefits } from './social-security-worksheet.js';
export { calculateEITC } from './eitc.js';
export { calculateBracketTax, normalizeBrackets, lineItem } from './utils.js';
