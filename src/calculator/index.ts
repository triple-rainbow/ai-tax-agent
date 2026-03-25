import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { TaxResult, FormResult } from '../models/tax-result.js';
import { calculateScheduleA } from './schedule-a.js';
import { calculateScheduleB } from './schedule-b.js';
import { calculateScheduleC } from './schedule-c.js';
import { calculateScheduleD } from './schedule-d.js';
import { calculateSchedule1 } from './schedule-1.js';
import { calculateScheduleSE } from './schedule-se.js';
import { calculateSchedule1A } from './schedule-1a.js';
import { calculateSchedule2 } from './schedule-2.js';
import { calculateSchedule3 } from './schedule-3.js';
import { calculateSchedule8812 } from './schedule-8812.js';
import { calculateScheduleE } from './schedule-e.js';
import { calculateScheduleF } from './schedule-f.js';
import { calculateScheduleH } from './schedule-h.js';
import { calculateScheduleR } from './schedule-r.js';
import { calculateScheduleEI } from './schedule-ei.js';
import { calculateScheduleJ } from './schedule-j.js';
import { calculateForm1040 } from './form-1040.js';
import { calculateForm6251 } from './form-6251.js';
import { calculateForm8949 } from './form-8949.js';
import { calculateForm8889 } from './form-8889.js';
import { calculateForm8959 } from './form-8959.js';
import { calculateForm8960 } from './form-8960.js';
import { calculateForm6781 } from './form-6781.js';
import { calculateForm2210 } from './form-2210.js';
import { calculateForm2441 } from './form-2441.js';
import { calculateForm4562 } from './form-4562.js';
import { calculateForm8829 } from './form-8829.js';
import { calculateForm7206 } from './form-7206.js';
import { calculateForm8606, calculateForm8606Forms, getOwnerSpecificIRADistributions } from './form-8606.js';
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
function computeIRADistributions(profile: TaxpayerProfile, form8606Forms: FormResult[] = []): { gross: number; taxable: number } {
  const dists = profile.income.iraDistributions ?? [];
  const grossFromForms = form8606Forms.reduce((sum, form8606) => (
    sum +
    (form8606.lineItems.find(l => l.line === 'form8606.line7')?.value ?? 0) +
    (form8606.lineItems.find(l => l.line === 'form8606.line8')?.value ?? 0) +
    (form8606.lineItems.find(l => l.line === 'form8606.line19')?.value ?? 0)
  ), 0);
  const grossFrom1099R = dists.reduce((sum, d) => sum + d.grossDistribution, 0);
  const gross = grossFrom1099R || grossFromForms;

  if (form8606Forms.length > 0) {
    const formsTaxable = form8606Forms.reduce((sum, form8606) => (
      sum +
      (form8606.lineItems.find(l => l.line === 'form8606.line15c')?.value ?? 0) +
      (form8606.lineItems.find(l => l.line === 'form8606.line18')?.value ?? 0) +
      (form8606.lineItems.find(l => l.line === 'form8606.line25c')?.value ?? 0)
    ), 0);

    const coveredOwners = new Set(form8606Forms.map(form => form.owner ?? 'taxpayer'));
    const fallbackDistributions = dists.filter((dist) => {
      if (!profile.spouse) return false;
      if (coveredOwners.has('taxpayer') && getOwnerSpecificIRADistributions(profile, 'taxpayer').includes(dist)) return false;
      if (coveredOwners.has('spouse') && getOwnerSpecificIRADistributions(profile, 'spouse').includes(dist)) return false;
      return true;
    });
    const fallbackTaxable = fallbackDistributions.reduce((sum, d) => {
      if (d.taxableAmountNotDetermined) return sum + d.grossDistribution;
      return sum + (d.taxableAmount ?? d.grossDistribution);
    }, 0);

    return { gross, taxable: formsTaxable + fallbackTaxable };
  }

  if (dists.length === 0) return { gross: 0, taxable: 0 };

  let taxable = 0;
  for (const d of dists) {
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
  const estimatedTaxPenalty = getLine(form1040, '1040.line38');

  const lines = [
    `Total Income: $${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Adjusted Gross Income: $${agi.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Taxable Income: $${taxableIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Tax: $${totalTax.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
    `Total Payments: $${totalPayments.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
  ];
  if (estimatedTaxPenalty > 0) {
    lines.push(`Estimated Tax Penalty: $${estimatedTaxPenalty.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  }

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

const emptyForm = (formId: string): FormResult => ({ formId, lineItems: [] });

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

  const scheduleC_line29 = scheduleC.lineItems.find(l => l.line === 'scheduleC.line29')?.value ?? 0;
  const form8829 = calculateForm8829(profile, { scheduleC_line29 });
  logSchedule('Form 8829 (Home Office)', form8829);

  const scheduleD = calculateScheduleD(profile);
  logSchedule('Schedule D (Capital Gains)', scheduleD);

  const scheduleE = calculateScheduleE(profile);
  logSchedule('Schedule E (Rental Real Estate)', scheduleE);

  const scheduleF = calculateScheduleF(profile);
  logSchedule('Schedule F (Farm Income)', scheduleF);

  const form8949 = calculateForm8949(profile);
  logSchedule('Form 8949 (Capital Asset Sales)', form8949);

  const form6781 = calculateForm6781(profile);
  logSchedule('Form 6781 (Section 1256 Contracts)', form6781);

  const form8889 = calculateForm8889(profile);
  logSchedule('Form 8889 (HSA)', form8889);

  const form8606Forms = calculateForm8606Forms(profile);
  if (form8606Forms.length === 0) {
    logDetail('Form 8606 (Nondeductible IRAs): none');
  } else {
    for (const form8606 of form8606Forms) {
      const ownerLabel = form8606.owner === 'spouse' ? 'Spouse' : 'Taxpayer';
      logSchedule(`Form 8606 (${ownerLabel})`, form8606);
    }
  }

  const form4562 = calculateForm4562(profile);
  logSchedule('Form 4562 (Depreciation)', form4562);

  // Step 2: Schedule SE depends on Schedule C net profit
  const netSEIncome = scheduleC.lineItems.find(l => l.line === 'scheduleC.line31')?.value ?? 0;
  logDetail(`Step 2: Computing Schedule SE (Self-Employment Tax), net SE income: ${fmtUSD(netSEIncome)}...`);
  const scheduleSE = calculateScheduleSE(profile, netSEIncome);
  logSchedule('Schedule SE', scheduleSE);

  // Step 2b: Form 7206 (SE health insurance deduction) — needs SE income and half SE tax
  const halfSETax = (scheduleSE.lineItems.find(l => l.line === 'scheduleSE.line6')?.value ?? 0) / 2;
  logDetail('Step 2b: Computing Form 7206 (SE Health Insurance Deduction)...');
  const form7206 = calculateForm7206(profile, { netSEIncome, halfSETax });
  logSchedule('Form 7206', form7206);

  // Step 3: Schedule 1 depends on Schedule C, E, F, Form 7206
  logDetail('Step 3: Computing Schedule 1 (Additional Income & Adjustments)...');
  const schedule1 = calculateSchedule1(profile, { scheduleC, scheduleE, scheduleF, form7206 });
  logSchedule('Schedule 1', schedule1);

  // Step 4: Schedule H (household employment taxes)
  logDetail('Step 4: Computing Schedule H (Household Employment Taxes)...');
  const scheduleH = calculateScheduleH(profile);
  logSchedule('Schedule H', scheduleH);

  // Step 5: IRA/pension
  const iraDistributions = computeIRADistributions(profile, form8606Forms);
  const pensionAnnuities = computePensionAnnuities(profile);
  if (iraDistributions.gross > 0) {
    logDetail(`Step 5: IRA distributions — gross: ${fmtUSD(iraDistributions.gross)}, taxable: ${fmtUSD(iraDistributions.taxable)}`);
  }
  if (pensionAnnuities.gross > 0) {
    logDetail(`Step 5: Pension/annuities — gross: ${fmtUSD(pensionAnnuities.gross)}, taxable: ${fmtUSD(pensionAnnuities.taxable)}`);
  }

  // Step 6: First pass — get AGI (with empty schedule 2/3/8812)
  logDetail('Step 6: Form 1040 pass 1 (computing AGI)...');
  const emptyScheduleA = emptyForm('scheduleA');
  const emptySchedule1A = emptyForm('schedule1A');
  const emptySchedule2 = emptyForm('schedule2');
  const emptySchedule3 = emptyForm('schedule3');
  const emptySchedule8812 = emptyForm('schedule8812');
  const emptyForm8863 = emptyForm('form8863');

  const form1040FirstPass = calculateForm1040(profile, {
    scheduleA: emptyScheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A: emptySchedule1A,
    schedule2: emptySchedule2,
    schedule3: emptySchedule3,
    schedule8812: emptySchedule8812,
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

  // Step 7: Social Security benefits
  const socialSecurity = calculateSocialSecurityBenefits(profile, agi);
  if (socialSecurity.totalBenefits > 0) {
    logDetail(`Step 7: Social Security — total: ${fmtUSD(socialSecurity.totalBenefits)}, taxable: ${fmtUSD(socialSecurity.taxableBenefits)}`);
  } else {
    logDetail('Step 7: Social Security — none');
  }

  // Step 8: Schedule A
  logDetail(`Step 8: Computing Schedule A (Itemized Deductions) with AGI ${fmtUSD(agi)}...`);
  const scheduleA = calculateScheduleA(profile, agi);
  logSchedule('Schedule A', scheduleA);

  // Step 9: Schedule 1-A
  logDetail('Step 9: Computing Schedule 1-A (IRA Deduction, Student Loan Interest)...');
  const schedule1A = calculateSchedule1A(profile, agi);
  logSchedule('Schedule 1-A', schedule1A);

  // Step 10: QBI deduction
  const deduction = profile.deductions.strategy === 'itemized'
    ? getLine(scheduleA, 'scheduleA.line17')
    : getLine(form1040FirstPass, '1040.line12');
  const taxableIncomeBeforeQBI = Math.max(0, agi - deduction);
  const qbiDeduction = calculateQBIDeduction(profile, taxableIncomeBeforeQBI);
  logDetail(`Step 10: QBI deduction — taxable income before QBI: ${fmtUSD(taxableIncomeBeforeQBI)}, QBI deduction: ${fmtUSD(qbiDeduction)}`);

  // Step 11: Education credits
  const form8863 = calculateEducationCredits(profile, agi);
  if (form8863.lineItems.length > 0) {
    logDetail('Step 11: Education credits (Form 8863):');
    logFormResult(form8863);
  } else {
    logDetail('Step 11: Education credits — none');
  }

  // Step 12: EITC
  const earnedIncome = profile.income.wages.reduce((sum, w) => sum + w.wages, 0) + Math.max(0, netSEIncome);
  const investmentIncome = profile.income.interest.reduce((sum, i) => sum + i.interestIncome, 0) +
    profile.income.dividends.reduce((sum, d) => sum + d.ordinaryDividends, 0) +
    Math.max(0, getLine(scheduleD, 'scheduleD.line21'));
  const eitcAmount = calculateEITC(profile, earnedIncome, agi, investmentIncome);
  logDetail(`Step 12: EITC — earned income: ${fmtUSD(earnedIncome)}, investment income: ${fmtUSD(investmentIncome)}, EITC: ${fmtUSD(eitcAmount)}`);

  // Step 13: Second pass — compute tax (no AMT yet) to get tax liability for Schedule R and 8812
  logDetail('Step 13: Form 1040 pass 2 (with all credits, no AMT yet)...');
  const form1040SecondPass = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A,
    schedule2: emptySchedule2,
    schedule3: emptySchedule3,
    schedule8812: emptySchedule8812,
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

  // Step 14: AMT (Form 6251)
  const regularTax = getLine(form1040SecondPass, '1040.line16');
  const taxableIncome = getLine(form1040SecondPass, '1040.line15');
  const saltDeducted = getLine(scheduleA, 'scheduleA.line5e');
  logDetail(`Step 14: Computing AMT (Form 6251) — regular tax: ${fmtUSD(regularTax)}, SALT deducted: ${fmtUSD(saltDeducted)}...`);
  const form6251 = calculateForm6251(profile, taxableIncome, regularTax, saltDeducted);
  logSchedule('Form 6251 (AMT)', form6251);

  // Step 15: Schedule 2 (Additional Taxes — AMT, SE tax, Medicare, NIIT, household)
  const totalWages = profile.income.wages.reduce((sum, w) => sum + w.wages, 0);
  const taxableInterest = getLine(scheduleB, 'scheduleB.line4');
  const ordinaryDividends = getLine(scheduleB, 'scheduleB.line6');
  const capitalGainLoss = getLine(scheduleD, 'scheduleD.line21');
  logDetail('Step 15: Computing Schedule 2 (Additional Taxes)...');
  const schedule2 = calculateSchedule2(profile, {
    form6251,
    scheduleSE,
    scheduleH,
    totalWages,
    netSEIncome,
    taxableInterest,
    ordinaryDividends,
    capitalGainLoss,
    agi,
    filingStatus: profile.filingStatus,
  });
  logSchedule('Schedule 2', schedule2);

  // Step 16: Schedule R (Credit for Elderly/Disabled) — needs AGI and tax liability
  const line18Estimate = taxBeforeAMT + getLine(schedule2, 'schedule2.line3');
  logDetail('Step 16: Computing Schedule R (Credit for Elderly/Disabled)...');
  const scheduleR = calculateScheduleR(profile, agi, line18Estimate);
  logSchedule('Schedule R', scheduleR);

  // Step 16b: Form 2441 (Child and Dependent Care Credit) — needs AGI and tax liability
  logDetail('Step 16b: Computing Form 2441 (Child and Dependent Care Credit)...');
  const form2441 = calculateForm2441(profile, { agi, taxLiabilityLimit: line18Estimate });
  logSchedule('Form 2441', form2441);

  // Step 17: Schedule 3 (Additional Credits — education, elderly/disabled, child care)
  logDetail('Step 17: Computing Schedule 3 (Additional Credits)...');
  const schedule3 = calculateSchedule3(profile, { form8863, scheduleR, form2441 });
  logSchedule('Schedule 3', schedule3);

  // Step 18: Schedule 8812 (Child Tax Credit / ACTC)
  const tempForm1040ForCTC: FormResult = {
    formId: '1040',
    lineItems: [
      { line: '1040.line11', value: agi, label: 'AGI' },
      { line: '1040.line18', value: line18Estimate, label: 'Tax + Schedule 2 Part I' },
    ],
  };
  logDetail('Step 18: Computing Schedule 8812 (Child Tax Credit)...');
  const schedule8812 = calculateSchedule8812(profile, {
    form1040: tempForm1040ForCTC,
    schedule1,
    schedule2,
    schedule3,
  });
  logSchedule('Schedule 8812', schedule8812);

  // Step 19: Schedule EIC (qualifying child information)
  logDetail('Step 19: Computing Schedule EIC...');
  const scheduleEI = calculateScheduleEI(profile, eitcAmount);
  logSchedule('Schedule EIC', scheduleEI);

  // Step 20: Schedule J (Farm Income Averaging)
  const netFarmIncome = getLine(scheduleF, 'scheduleF.line34');
  logDetail('Step 20: Computing Schedule J (Farm Income Averaging)...');
  const scheduleJ = calculateScheduleJ(profile, taxableIncome, netFarmIncome);
  logSchedule('Schedule J', scheduleJ);

  // Step 21: Final Form 1040
  logDetail('Step 21: Form 1040 final pass (with all schedules)...');
  const preliminaryForm1040 = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A,
    schedule2,
    schedule3,
    schedule8812,
    form8863,
    socialSecurity,
    iraDistributions,
    pensionAnnuities,
    qbiDeduction,
    eitcAmount,
    estimatedTaxPenalty: 0,
  });
  logDetail('Form 1040 (final):');
  logFormResult(preliminaryForm1040);

  // Step 22: Form 8959 (Additional Medicare Tax) — detailed breakdown
  const totalMedicareWages = profile.income.wages.reduce((sum, w) => sum + w.medicareWages, 0);
  const totalMedicareTaxWithheld = profile.income.wages.reduce((sum, w) => sum + w.medicareTax, 0);
  logDetail('Step 22: Computing Form 8959 (Additional Medicare Tax)...');
  const form8959 = calculateForm8959(profile, { totalMedicareWages, totalMedicareTaxWithheld, netSEIncome });
  logSchedule('Form 8959', form8959);

  // Step 23: Form 8960 (Net Investment Income Tax) — detailed breakdown
  const rentalIncome = getLine(scheduleE, 'scheduleE.line26');
  logDetail('Step 23: Computing Form 8960 (Net Investment Income Tax)...');
  const form8960 = calculateForm8960(profile, {
    taxableInterest: getLine(scheduleB, 'scheduleB.line4'),
    ordinaryDividends: getLine(scheduleB, 'scheduleB.line6'),
    capitalGainLoss: getLine(scheduleD, 'scheduleD.line21'),
    rentalIncome,
    agi,
  });
  logSchedule('Form 8960', form8960);

  // Step 24: Form 2210 (Estimated Tax Penalty)
  const currentYearTaxAfterCreditsForPenalty = getLine(preliminaryForm1040, '1040.line22');
  const otherTaxesForPenalty = getLine(preliminaryForm1040, '1040.line23');
  const otherPaymentsAndRefundableCreditsForPenalty = getLine(preliminaryForm1040, '1040.line32');
  const totalWithheldForPenalty = getLine(preliminaryForm1040, '1040.line25d');
  logDetail('Step 24: Computing Form 2210 (Estimated Tax Penalty)...');
  const form2210 = calculateForm2210(profile, {
    currentYearTaxAfterCredits: currentYearTaxAfterCreditsForPenalty,
    otherTaxes: otherTaxesForPenalty,
    otherPaymentsAndRefundableCredits: otherPaymentsAndRefundableCreditsForPenalty,
    totalWithheld: totalWithheldForPenalty,
  });
  logSchedule('Form 2210', form2210);

  const estimatedTaxPenalty = getLine(form2210, 'form2210.line19');
  const form1040 = calculateForm1040(profile, {
    scheduleA,
    scheduleB,
    scheduleC,
    scheduleD,
    schedule1,
    scheduleSE,
    schedule1A,
    schedule2,
    schedule3,
    schedule8812,
    form8863,
    socialSecurity,
    iraDistributions,
    pensionAnnuities,
    qbiDeduction,
    eitcAmount,
    estimatedTaxPenalty,
  });
  logDetail('Form 1040 (with estimated tax penalty, if any):');
  logFormResult(form1040);

  // Collect all forms that have content
  const forms = [
    form1040, schedule1, scheduleA, scheduleB, scheduleC, scheduleD,
    scheduleSE, schedule1A, form6251, form8863,
    schedule2, schedule3, schedule8812,
    scheduleE, scheduleF, scheduleH, scheduleR, scheduleEI, scheduleJ,
    form8949, ...form8606Forms, form8889, form8959, form8960, form6781, form2210, form2441, form4562, form8829, form7206,
  ].filter(f => f.lineItems.length > 0);

  const totalTax = getLine(form1040, '1040.line24');
  const totalPayments = getLine(form1040, '1040.line33');
  const totalPenalty = getLine(form1040, '1040.line38');
  const totalRefundOrOwed = totalPayments - totalTax - totalPenalty;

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
export { calculateSchedule2 } from './schedule-2.js';
export { calculateSchedule3 } from './schedule-3.js';
export { calculateSchedule8812 } from './schedule-8812.js';
export { calculateScheduleE } from './schedule-e.js';
export { calculateScheduleF } from './schedule-f.js';
export { calculateScheduleH } from './schedule-h.js';
export { calculateScheduleR } from './schedule-r.js';
export { calculateScheduleEI } from './schedule-ei.js';
export { calculateScheduleJ } from './schedule-j.js';
export { calculateForm1040 } from './form-1040.js';
export { calculateForm6251 } from './form-6251.js';
export { calculateForm8949 } from './form-8949.js';
export { calculateForm8889 } from './form-8889.js';
export { calculateForm8959 } from './form-8959.js';
export { calculateForm8960 } from './form-8960.js';
export { calculateForm6781 } from './form-6781.js';
export { calculateForm2210 } from './form-2210.js';
export { calculateForm2441 } from './form-2441.js';
export { calculateForm4562 } from './form-4562.js';
export { calculateForm8829 } from './form-8829.js';
export { calculateForm7206 } from './form-7206.js';
export { calculateForm8606 } from './form-8606.js';
export { calculateForm8606Forms } from './form-8606.js';
export { calculateEducationCredits } from './education-credits.js';
export { calculateQBIDeduction } from './qbi-deduction.js';
export { calculateSocialSecurityBenefits } from './social-security-worksheet.js';
export { calculateEITC } from './eitc.js';
export { calculateBracketTax, normalizeBrackets, lineItem } from './utils.js';
