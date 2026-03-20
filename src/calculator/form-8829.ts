import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Form 8829: Expenses for Business Use of Your Home
 *
 * Part I: Business use percentage (lines 1-7)
 * Part II: Allowable deduction computation (lines 8-36)
 *   - Lines 9-14: Deductible even without income (mortgage interest, taxes)
 *   - Lines 15: Tentative profit (line 8 - line 14)
 *   - Lines 16-27: Operating expenses limited by line 15
 *   - Lines 28-33: Depreciation/casualty limited by line 28
 *   - Line 36: Total → Schedule C, line 30
 * Part III: Depreciation (lines 37-42)
 * Part IV: Carryover (lines 43-44)
 *
 * The total deduction (line 36) flows to Schedule C, line 30.
 */
export function calculateForm8829(
  profile: TaxpayerProfile,
  deps: { scheduleC_line29: number },
): FormResult {
  const ho = profile.homeOffice;
  if (!ho || ho.homeOfficeSqFt <= 0 || ho.totalHomeSqFt <= 0) {
    return { formId: 'form8829', lineItems: [] };
  }

  const items = [];
  const direct = ho.directExpenses ?? {};
  const indirect = ho.indirectExpenses ?? {};

  // Part I: Business use percentage
  items.push(lineItem('form8829.line1', ho.homeOfficeSqFt, 'Area used for business (sq ft)'));
  items.push(lineItem('form8829.line2', ho.totalHomeSqFt, 'Total area of home (sq ft)'));

  const businessPct = Math.round(ho.homeOfficeSqFt / ho.totalHomeSqFt * 10000) / 10000;
  const businessPctDisplay = Math.round(businessPct * 10000) / 100; // e.g. 15.38
  items.push(lineItem('form8829.line3', businessPctDisplay, 'Business percentage'));
  // Line 7 = line 3 for non-daycare (no line 4-6 adjustment)
  items.push(lineItem('form8829.line7', businessPctDisplay, 'Business percentage'));

  // Part II: Deduction computation
  // Line 8: Gross income from business use of home
  const grossIncome = ho.grossIncome ?? deps.scheduleC_line29;
  items.push(lineItem('form8829.line8', grossIncome, 'Gross income from business use'));

  // Lines 9-11: Expenses deductible even without business income
  const directMortgage = direct.mortgageInterest ?? 0;
  const indirectMortgage = indirect.mortgageInterest ?? 0;
  const directTaxes = direct.realEstateTaxes ?? 0;
  const indirectTaxes = indirect.realEstateTaxes ?? 0;
  const indirectCasualty = indirect.casualtyLosses ?? 0;

  if (indirectCasualty > 0) items.push(lineItem('form8829.line9b', indirectCasualty, 'Casualty losses (indirect)'));
  if (indirectMortgage > 0) items.push(lineItem('form8829.line10b', indirectMortgage, 'Mortgage interest (indirect)'));
  if (indirectTaxes > 0) items.push(lineItem('form8829.line11b', indirectTaxes, 'Real estate taxes (indirect)'));

  // Line 12: Totals
  const line12a = directMortgage + directTaxes;
  const line12b = indirectCasualty + indirectMortgage + indirectTaxes;
  if (line12a > 0) items.push(lineItem('form8829.line12a', line12a, 'Total direct (lines 9-11)'));
  if (line12b > 0) items.push(lineItem('form8829.line12b', line12b, 'Total indirect (lines 9-11)'));

  // Line 13: Multiply line 12b by business %
  const line13 = Math.round(line12b * businessPct * 100) / 100;
  items.push(lineItem('form8829.line13', line13, 'Indirect × business %'));

  // Line 14: Total deductible (lines 12a + 13)
  const line14 = Math.round((line12a + line13) * 100) / 100;
  items.push(lineItem('form8829.line14', line14, 'Total (deductible regardless of income)'));

  // Line 15: Tentative profit
  const line15 = Math.max(0, Math.round((grossIncome - line14) * 100) / 100);
  items.push(lineItem('form8829.line15', line15, 'Tentative profit'));

  // Lines 16-22: Operating expenses (limited by line 15)
  const directInsurance = direct.insurance ?? 0;
  const indirectInsurance = indirect.insurance ?? 0;
  const directRepairs = direct.repairs ?? 0;
  const indirectRepairs = indirect.repairs ?? 0;
  const directUtilities = direct.utilities ?? 0;
  const indirectUtilities = indirect.utilities ?? 0;
  const directOther = direct.other ?? 0;
  const indirectOther = indirect.other ?? 0;
  const indirectRent = indirect.rent ?? 0;

  if (indirectInsurance > 0) items.push(lineItem('form8829.line18b', indirectInsurance, 'Insurance (indirect)'));
  if (indirectRent > 0) items.push(lineItem('form8829.line19b', indirectRent, 'Rent (indirect)'));
  if (directRepairs > 0) items.push(lineItem('form8829.line20a', directRepairs, 'Repairs (direct)'));
  if (indirectRepairs > 0) items.push(lineItem('form8829.line20b', indirectRepairs, 'Repairs (indirect)'));
  if (directUtilities > 0) items.push(lineItem('form8829.line21a', directUtilities, 'Utilities (direct)'));
  if (indirectUtilities > 0) items.push(lineItem('form8829.line21b', indirectUtilities, 'Utilities (indirect)'));
  if (directOther > 0) items.push(lineItem('form8829.line22a', directOther, 'Other (direct)'));
  if (indirectOther > 0) items.push(lineItem('form8829.line22b', indirectOther, 'Other (indirect)'));

  // Line 23: Totals
  const line23a = directInsurance + directRepairs + directUtilities + directOther;
  const line23b = indirectInsurance + indirectRent + indirectRepairs + indirectUtilities + indirectOther;
  if (line23a > 0) items.push(lineItem('form8829.line23a', line23a, 'Total direct operating'));
  if (line23b > 0) items.push(lineItem('form8829.line23b', line23b, 'Total indirect operating'));

  // Line 24: Multiply line 23b by business %
  const line24 = Math.round(line23b * businessPct * 100) / 100;
  items.push(lineItem('form8829.line24', line24, 'Indirect operating × business %'));

  // Line 25: Prior year carryover
  const line25 = ho.priorYearOperatingCarryover ?? 0;
  if (line25 > 0) items.push(lineItem('form8829.line25', line25, 'Prior year operating carryover'));

  // Line 26: Total operating expenses
  const line26 = Math.round((line23a + line24 + line25) * 100) / 100;
  items.push(lineItem('form8829.line26', line26, 'Total operating expenses'));

  // Line 27: Allowable operating expenses (smaller of 15 or 26)
  const line27 = Math.min(line15, line26);
  items.push(lineItem('form8829.line27', line27, 'Allowable operating expenses'));

  // Line 28: Limit on depreciation
  const line28 = Math.max(0, Math.round((line15 - line27) * 100) / 100);
  items.push(lineItem('form8829.line28', line28, 'Limit on depreciation'));

  // Part III: Depreciation
  let depreciation = 0;
  if (ho.homeCostOrBasis && ho.homeCostOrBasis > 0) {
    const landValue = ho.landValue ?? 0;
    items.push(lineItem('form8829.line37', ho.homeCostOrBasis, 'Cost or basis of home'));
    items.push(lineItem('form8829.line38', landValue, 'Value of land'));

    const buildingBasis = ho.homeCostOrBasis - landValue;
    items.push(lineItem('form8829.line39', buildingBasis, 'Basis of building'));

    const businessBasis = Math.round(buildingBasis * businessPct * 100) / 100;
    items.push(lineItem('form8829.line40', businessBasis, 'Business basis'));

    // Depreciation: 2.564% for residential property placed in service after May 1993, before 2025
    // For 2025 first use, use month-based % from instructions
    const depreciationPct = 2.564; // default for prior-year first use
    items.push(lineItem('form8829.line41', depreciationPct, 'Depreciation percentage'));

    depreciation = Math.round(businessBasis * depreciationPct / 100 * 100) / 100;
    items.push(lineItem('form8829.line42', depreciation, 'Depreciation allowable'));
  }

  // Line 30: Depreciation
  items.push(lineItem('form8829.line30', depreciation, 'Depreciation'));

  // Line 31: Prior year depreciation carryover
  const line31 = ho.priorYearDepreciationCarryover ?? 0;
  if (line31 > 0) items.push(lineItem('form8829.line31', line31, 'Prior year depreciation carryover'));

  // Line 32: Total (lines 29 + 30 + 31)
  const line32 = depreciation + line31;
  items.push(lineItem('form8829.line32', line32, 'Total depreciation and carryover'));

  // Line 33: Allowable (smaller of 28 or 32)
  const line33 = Math.min(line28, line32);
  items.push(lineItem('form8829.line33', line33, 'Allowable depreciation'));

  // Line 34: Total deduction (lines 14 + 27 + 33)
  const line34 = Math.round((line14 + line27 + line33) * 100) / 100;
  items.push(lineItem('form8829.line34', line34, 'Total deduction'));

  // Line 36: Allowable expenses for business use → Schedule C, line 30
  items.push(lineItem('form8829.line36', line34, 'Allowable expenses → Schedule C line 30'));

  // Part IV: Carryover
  const operatingCarryover = Math.max(0, Math.round((line26 - line27) * 100) / 100);
  if (operatingCarryover > 0) {
    items.push(lineItem('form8829.line43', operatingCarryover, 'Operating expenses carryover to next year'));
  }
  const depreciationCarryover = Math.max(0, Math.round((line32 - line33) * 100) / 100);
  if (depreciationCarryover > 0) {
    items.push(lineItem('form8829.line44', depreciationCarryover, 'Depreciation carryover to next year'));
  }

  return { formId: 'form8829', lineItems: items };
}
