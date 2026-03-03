import type { TaxpayerProfile, FilingStatus } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { calculateBracketTax, normalizeBrackets, lineItem, type TaxBracket } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

export interface Form1040Deps {
  scheduleA: FormResult;
  scheduleB: FormResult;
  scheduleC: FormResult;
  scheduleD: FormResult;
  schedule1: FormResult;
  scheduleSE: FormResult;
  schedule1A: FormResult;
  form6251: FormResult;
  form8863: FormResult;
  socialSecurity: { totalBenefits: number; taxableBenefits: number };
  iraDistributions: { gross: number; taxable: number };
  pensionAnnuities: { gross: number; taxable: number };
  qbiDeduction: number;
  eitcAmount: number;
}

function getLine(form: FormResult, line: string): number {
  return form.lineItems.find(l => l.line === line)?.value ?? 0;
}

function getBrackets(filingStatus: FilingStatus): TaxBracket[] {
  const raw = taxRules.brackets[filingStatus] as Array<{ rate: number; min: number; max: number | null }>;
  return normalizeBrackets(raw);
}

function getCapGainsBrackets(filingStatus: FilingStatus): TaxBracket[] {
  const raw = taxRules.capitalGains.thresholds[filingStatus] as Array<{ rate: number; min: number; max: number | null }>;
  return normalizeBrackets(raw);
}

function getStandardDeduction(profile: TaxpayerProfile): number {
  let deduction = taxRules.standardDeduction[profile.filingStatus];

  // Additional standard deduction for age 65+ or blind
  const additionalAmount = (taxRules.additionalStandardDeduction as Record<string, number>)[profile.filingStatus] ?? 0;
  if (additionalAmount > 0) {
    let count = 0;
    if (profile.taxpayer.isOver65) count++;
    if (profile.taxpayer.isBlind) count++;
    if (profile.spouse?.isOver65) count++;
    if (profile.spouse?.isBlind) count++;
    deduction += count * additionalAmount;
  }

  return deduction;
}

/**
 * Qualified Dividends and Capital Gain Tax Worksheet.
 */
function qualifiedDividendsCapGainWorksheet(
  taxableIncome: number,
  qualifiedDividends: number,
  capitalGain: number,
  filingStatus: FilingStatus,
): number {
  const line2 = qualifiedDividends;
  const line3 = Math.max(0, capitalGain);
  const line4 = line2 + line3;
  const line5 = Math.max(0, taxableIncome - line4);

  const ordinaryTax = calculateBracketTax(line5, getBrackets(filingStatus));
  const capGainsBrackets = getCapGainsBrackets(filingStatus);
  const preferentialTax = calculateCapGainsTax(line5, line4, capGainsBrackets);

  return Math.round((ordinaryTax + preferentialTax) * 100) / 100;
}

function calculateCapGainsTax(
  ordinaryIncome: number,
  preferentialIncome: number,
  brackets: TaxBracket[],
): number {
  if (preferentialIncome <= 0) return 0;

  const totalIncome = ordinaryIncome + preferentialIncome;
  let tax = 0;

  for (const bracket of brackets) {
    if (ordinaryIncome >= bracket.max) continue;
    if (totalIncome <= bracket.min) break;

    const bracketMax = bracket.max === null ? Infinity : bracket.max;
    const start = Math.max(bracket.min, ordinaryIncome);
    const end = Math.min(totalIncome, bracketMax);
    const taxableInBracket = Math.max(0, end - start);
    tax += taxableInBracket * bracket.rate;
  }

  return tax;
}

/**
 * Form 1040: U.S. Individual Income Tax Return
 */
export function calculateForm1040(profile: TaxpayerProfile, deps: Form1040Deps): FormResult {
  const items = [];
  const filingStatus = profile.filingStatus;

  // --- Income ---

  // Line 1a: Wages, salaries, tips (W-2 Box 1)
  const totalWages = profile.income.wages.reduce((sum, w) => sum + w.wages, 0);
  items.push(lineItem('1040.line1a', totalWages, 'Wages, salaries, tips', ['W-2.wages']));

  // Line 2a: Tax-exempt interest (not implemented, 0)
  items.push(lineItem('1040.line2a', 0, 'Tax-exempt interest'));

  // Line 2b: Taxable interest (from Schedule B line 4)
  const taxableInterest = getLine(deps.scheduleB, 'scheduleB.line4');
  items.push(lineItem('1040.line2b', taxableInterest, 'Taxable interest', ['scheduleB.line4']));

  // Line 3a: Qualified dividends (from Schedule B)
  const qualifiedDividends = getLine(deps.scheduleB, 'scheduleB.qualifiedDividends');
  items.push(lineItem('1040.line3a', qualifiedDividends, 'Qualified dividends', ['scheduleB.qualifiedDividends']));

  // Line 3b: Ordinary dividends (from Schedule B line 6)
  const ordinaryDividends = getLine(deps.scheduleB, 'scheduleB.line6');
  items.push(lineItem('1040.line3b', ordinaryDividends, 'Ordinary dividends', ['scheduleB.line6']));

  // Lines 4a/4b: IRA distributions
  if (deps.iraDistributions.gross > 0) {
    items.push(lineItem('1040.line4a', deps.iraDistributions.gross, 'IRA distributions (gross)'));
    items.push(lineItem('1040.line4b', deps.iraDistributions.taxable, 'IRA distributions (taxable)'));
  }

  // Lines 5a/5b: Pensions and annuities
  if (deps.pensionAnnuities.gross > 0) {
    items.push(lineItem('1040.line5a', deps.pensionAnnuities.gross, 'Pensions and annuities (gross)'));
    items.push(lineItem('1040.line5b', deps.pensionAnnuities.taxable, 'Pensions and annuities (taxable)'));
  }

  // Lines 6a/6b: Social Security benefits
  if (deps.socialSecurity.totalBenefits > 0) {
    items.push(lineItem('1040.line6a', deps.socialSecurity.totalBenefits, 'Social Security benefits'));
    items.push(lineItem('1040.line6b', deps.socialSecurity.taxableBenefits, 'Taxable Social Security benefits'));
  }

  // Line 7: Capital gain/loss (from Schedule D line 21)
  const capitalGainLoss = getLine(deps.scheduleD, 'scheduleD.line21');
  if (capitalGainLoss !== 0 || deps.scheduleD.lineItems.length > 0) {
    items.push(lineItem('1040.line7', capitalGainLoss, 'Capital gain (loss)', ['scheduleD.line21']));
  }

  // Line 8: Other income (from Schedule 1 line 10)
  const otherIncome = getLine(deps.schedule1, 'schedule1.line10');
  if (otherIncome !== 0) {
    items.push(lineItem('1040.line8', otherIncome, 'Other income (Schedule 1, line 10)', ['schedule1.line10']));
  }

  // Line 9: Total income
  const iraTaxable = deps.iraDistributions.taxable;
  const pensionTaxable = deps.pensionAnnuities.taxable;
  const ssTaxable = deps.socialSecurity.taxableBenefits;
  const totalIncome = totalWages + taxableInterest + ordinaryDividends +
    iraTaxable + pensionTaxable + ssTaxable +
    capitalGainLoss + otherIncome;
  items.push(lineItem('1040.line9', totalIncome, 'Total income'));

  // Line 10: Adjustments (from Schedule 1 line 26)
  const adjustments = getLine(deps.schedule1, 'schedule1.line26');
  if (adjustments !== 0) {
    items.push(lineItem('1040.line10', adjustments, 'Adjustments to income (Schedule 1, line 26)', ['schedule1.line26']));
  }

  // Line 11: AGI
  const agi = totalIncome - adjustments;
  items.push(lineItem('1040.line11', agi, 'Adjusted gross income (AGI)', ['1040.line9', '1040.line10']));

  // Line 12: Standard or itemized deduction
  let deduction: number;
  if (profile.deductions.strategy === 'itemized') {
    deduction = getLine(deps.scheduleA, 'scheduleA.line17');
  } else {
    deduction = getStandardDeduction(profile);
  }
  items.push(lineItem('1040.line12', deduction, 'Deduction (standard or itemized)'));

  // Line 13a: QBI deduction
  const qbiDeduction = deps.qbiDeduction;
  if (qbiDeduction > 0) {
    items.push(lineItem('1040.line13a', qbiDeduction, 'Qualified business income deduction'));
  }

  // Line 13b: Schedule 1-A deductions
  const schedule1ADeduction = getLine(deps.schedule1A, 'schedule1A.line38');
  if (schedule1ADeduction > 0) {
    items.push(lineItem('1040.line13b', schedule1ADeduction, 'Schedule 1-A deductions'));
  }

  // Line 14: Total deductions
  const totalDeductions = deduction + qbiDeduction + schedule1ADeduction;
  items.push(lineItem('1040.line14', totalDeductions, 'Total deductions'));

  // Line 15: Taxable income (AGI - deductions, min 0)
  const taxableIncome = Math.max(0, agi - totalDeductions);
  items.push(lineItem('1040.line15', taxableIncome, 'Taxable income', ['1040.line11', '1040.line14']));

  // --- Line 16: Tax ---
  const hasQualifiedDividends = qualifiedDividends > 0;
  const netLTCG = deps.scheduleD.lineItems.find(l => l.line === 'scheduleD.line15')?.value ?? 0;
  const hasPositiveCapGain = capitalGainLoss > 0;

  let tax: number;
  if (hasQualifiedDividends || hasPositiveCapGain) {
    tax = qualifiedDividendsCapGainWorksheet(
      taxableIncome,
      qualifiedDividends,
      Math.max(0, netLTCG),
      filingStatus,
    );
  } else {
    tax = calculateBracketTax(taxableIncome, getBrackets(filingStatus));
  }
  items.push(lineItem('1040.line16', tax, 'Tax', ['1040.line15']));

  // --- Credits ---

  // Line 19: Child tax credit
  let childTaxCredit = 0;
  const qualifyingChildren = profile.dependents.filter(d => {
    if (!d.dateOfBirth) return false;
    const birthYear = parseInt(d.dateOfBirth.split('-')[0], 10);
    return (profile.taxYear - birthYear) < 17;
  });
  if (qualifyingChildren.length > 0) {
    const ctcAmount = taxRules.childTaxCredit.amount;
    const phaseoutThreshold = (taxRules.childTaxCredit.phaseoutThreshold as Record<string, number>)[filingStatus] ?? 200000;
    const rawCredit = qualifyingChildren.length * ctcAmount;
    const excessAgi = Math.max(0, agi - phaseoutThreshold);
    const phaseoutReduction = Math.floor(excessAgi / 1000) * 50;
    childTaxCredit = Math.max(0, rawCredit - phaseoutReduction);
    childTaxCredit = Math.min(childTaxCredit, tax);
    items.push(lineItem('1040.line19', childTaxCredit, 'Child tax credit', ['dependents']));
  }

  // Line 20: Education credits (nonrefundable portion)
  const eduNonrefundable = getLine(deps.form8863, 'form8863.totalNonrefundable');
  let educationCreditUsed = 0;
  if (eduNonrefundable > 0) {
    educationCreditUsed = Math.min(eduNonrefundable, tax - childTaxCredit);
    items.push(lineItem('1040.line20', educationCreditUsed, 'Education credits (nonrefundable)'));
  }

  // Line 22: Total credits
  const totalCredits = childTaxCredit + educationCreditUsed;
  if (totalCredits > 0) {
    items.push(lineItem('1040.line22', totalCredits, 'Total credits', ['1040.line19', '1040.line20']));
  }

  // Line 23: Other taxes (SE tax + Additional Medicare Tax + NIIT + AMT)
  let otherTaxes = 0;

  // Self-employment tax (from Schedule SE)
  const seTax = getLine(deps.scheduleSE, 'scheduleSE.line6');
  if (seTax > 0) {
    otherTaxes += seTax;
  }

  // Additional Medicare Tax (0.9% on earned income above threshold)
  const schedCNetProfit = getLine(deps.schedule1, 'schedule1.line3');
  const additionalMedicareThreshold = (taxRules.additionalMedicareTax.thresholds as Record<string, number>)[filingStatus] ?? 200000;
  const totalEarnedIncome = totalWages + Math.max(0, schedCNetProfit);
  if (totalEarnedIncome > additionalMedicareThreshold) {
    const additionalMedicare = (totalEarnedIncome - additionalMedicareThreshold) * taxRules.additionalMedicareTax.rate;
    otherTaxes += Math.round(additionalMedicare * 100) / 100;
  }

  // Net Investment Income Tax (3.8% on lesser of NII or MAGI above threshold)
  const niitThreshold = (taxRules.netInvestmentIncomeTax.thresholds as Record<string, number>)[filingStatus] ?? 200000;
  const nii = taxableInterest + ordinaryDividends + Math.max(0, capitalGainLoss);
  if (nii > 0 && agi > niitThreshold) {
    const niit = Math.min(nii, agi - niitThreshold) * taxRules.netInvestmentIncomeTax.rate;
    otherTaxes += Math.round(niit * 100) / 100;
  }

  // AMT (from Form 6251)
  const amt = getLine(deps.form6251, 'form6251.amt');
  if (amt > 0) {
    otherTaxes += amt;
  }

  otherTaxes = Math.round(otherTaxes * 100) / 100;
  if (otherTaxes > 0) {
    items.push(lineItem('1040.line23', otherTaxes, 'Other taxes (SE, Additional Medicare, NIIT, AMT)'));
  }

  // Line 24: Total tax
  const totalTax = Math.round((tax - totalCredits + otherTaxes) * 100) / 100;
  items.push(lineItem('1040.line24', totalTax, 'Total tax', ['1040.line16', '1040.line22', '1040.line23']));

  // --- Payments ---

  // Line 25: Federal tax withheld
  const w2Withheld = profile.income.wages.reduce((sum, w) => sum + w.federalWithheld, 0);
  const interestWithheld = profile.income.interest.reduce((sum, i) => sum + (i.federalWithheld ?? 0), 0);
  const dividendWithheld = profile.income.dividends.reduce((sum, d) => sum + (d.federalWithheld ?? 0), 0);
  const seWithheld = profile.income.selfEmployment.reduce((sum, se) => sum + (se.federalWithheld ?? 0), 0);
  const iraWithheld = (profile.income.iraDistributions ?? []).reduce((sum, d) => sum + (d.federalWithheld ?? 0), 0);
  const pensionWithheld = (profile.income.pensionAnnuities ?? []).reduce((sum, d) => sum + (d.federalWithheld ?? 0), 0);
  const ssWithheld = (profile.income.socialSecurity ?? []).reduce((sum, s) => sum + (s.voluntaryWithheld ?? 0), 0);
  const totalWithheld = w2Withheld + interestWithheld + dividendWithheld + seWithheld + iraWithheld + pensionWithheld + ssWithheld;
  items.push(lineItem('1040.line25', totalWithheld, 'Federal tax withheld'));

  // Line 26: Estimated tax payments
  let estimatedPayments = 0;
  if (profile.estimatedPayments) {
    const ep = profile.estimatedPayments;
    estimatedPayments = (ep.q1 ?? 0) + (ep.q2 ?? 0) + (ep.q3 ?? 0) + (ep.q4 ?? 0) + (ep.priorYearOverpayment ?? 0);
  }
  if (estimatedPayments > 0) {
    items.push(lineItem('1040.line26', estimatedPayments, 'Estimated tax payments'));
  }

  // Line 27a: EITC
  if (deps.eitcAmount > 0) {
    items.push(lineItem('1040.line27a', deps.eitcAmount, 'Earned income credit (EIC)'));
  }

  // Line 28: Refundable AOTC
  const refundableAOTC = getLine(deps.form8863, 'form8863.totalRefundable');
  if (refundableAOTC > 0) {
    items.push(lineItem('1040.line28', refundableAOTC, 'Refundable education credit (AOTC)'));
  }

  // Line 33: Total payments
  const totalPayments = totalWithheld + estimatedPayments + deps.eitcAmount + refundableAOTC;
  items.push(lineItem('1040.line33', totalPayments, 'Total payments'));

  // Line 34/37: Overpaid or Amount owed
  const difference = totalPayments - totalTax;
  if (difference >= 0) {
    items.push(lineItem('1040.line34', difference, 'Overpaid (refund)', ['1040.line33', '1040.line24']));
  } else {
    items.push(lineItem('1040.line37', -difference, 'Amount you owe', ['1040.line24', '1040.line33']));
  }

  return { formId: '1040', lineItems: items };
}
