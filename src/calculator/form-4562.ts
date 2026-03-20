import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * 2025 Section 179 limits (IRS Rev. Proc. 2024-40)
 */
const SECTION_179_LIMIT_2025 = 1250000;
const SECTION_179_THRESHOLD_2025 = 3130000;

/**
 * Map recovery period strings to MACRS line identifiers (19a-19j).
 */
const RECOVERY_PERIOD_TO_LINE: Record<string, string> = {
  '3-year':  '19a',
  '5-year':  '19b',
  '7-year':  '19c',
  '10-year': '19d',
  '15-year': '19e',
  '20-year': '19f',
  '25-year': '19g',
  '27.5-year': '19h',
  '39-year':   '19i1',
};

/**
 * Form 4562: Depreciation and Amortization
 *
 * Part I: Section 179 Election to Expense (lines 1-13)
 * Part II: Special Depreciation Allowance / Bonus (lines 14-17)
 * Part III, Section B: MACRS depreciation on current-year assets (lines 19a-19j)
 * Part III, Section C: MACRS depreciation on prior-year assets (lines 20a-20e)
 * Part IV: Summary (line 22)
 * Part VI: Amortization (lines 42-44)
 *
 * The total depreciation (line 22) flows to the appropriate schedule:
 *   Schedule C line 13, Schedule E line 18, Schedule F line 14
 */
export function calculateForm4562(profile: TaxpayerProfile): FormResult {
  const data = profile.depreciation;
  if (!data) {
    return { formId: 'form4562', lineItems: [] };
  }

  const assets = data.assets ?? [];
  const amortizationItems = data.amortization ?? [];

  if (assets.length === 0 && amortizationItems.length === 0 &&
      !data.totalSection179Elected && !data.specialAllowance) {
    return { formId: 'form4562', lineItems: [] };
  }

  const items = [];
  let totalDepreciation = 0;

  // Part I: Section 179
  const section179Elected = data.totalSection179Elected ?? 0;
  if (section179Elected > 0) {
    const totalSection179Cost = assets
      .filter(a => (a.section179Deduction ?? 0) > 0)
      .reduce((sum, a) => sum + a.cost, 0);

    items.push(lineItem('form4562.line1', SECTION_179_LIMIT_2025, 'Maximum Section 179 amount'));
    items.push(lineItem('form4562.line2', totalSection179Cost, 'Total cost of Section 179 property'));
    items.push(lineItem('form4562.line3', SECTION_179_THRESHOLD_2025, 'Threshold cost'));

    const reduction = Math.max(0, totalSection179Cost - SECTION_179_THRESHOLD_2025);
    items.push(lineItem('form4562.line4', reduction, 'Reduction in limitation'));

    // Line 6 table: Section 179 property (up to 2 rows)
    const sec179Assets = assets.filter(a => (a.section179Deduction ?? 0) > 0);
    for (let i = 0; i < Math.min(sec179Assets.length, 2); i++) {
      const a = sec179Assets[i];
      const row = i + 1;
      items.push(lineItem(`form4562.line6.r${row}.desc`, 0, a.description));
      items.push(lineItem(`form4562.line6.r${row}.cost`, a.cost, 'Cost'));
      items.push(lineItem(`form4562.line6.r${row}.elected`, a.section179Deduction!, 'Elected cost'));
    }

    const tentativeDeduction = Math.max(0, SECTION_179_LIMIT_2025 - reduction);
    const totalElected = sec179Assets.reduce((sum, a) => sum + (a.section179Deduction ?? 0), 0);
    items.push(lineItem('form4562.line8', totalElected, 'Total Section 179 elected'));
    items.push(lineItem('form4562.line9', Math.min(tentativeDeduction, totalElected), 'Tentative deduction'));

    const deduction = Math.min(tentativeDeduction, totalElected);
    items.push(lineItem('form4562.line12', deduction, 'Section 179 deduction'));
    totalDepreciation += deduction;
  }

  // Part II: Special Depreciation Allowance (Bonus)
  const specialAllowance = data.specialAllowance ?? 0;
  if (specialAllowance > 0) {
    items.push(lineItem('form4562.line14', specialAllowance, 'Special depreciation allowance'));
    totalDepreciation += specialAllowance;
  }

  // Part III, Section B: MACRS on current-year assets (lines 19a-19j)
  // Group assets by recovery period and place on appropriate lines
  const currentYearAssets = assets.filter(a =>
    a.datePlacedInService.includes('2025') && !a.isListedProperty,
  );

  // Group by recovery period
  const groupedByPeriod: Record<string, typeof currentYearAssets> = {};
  for (const a of currentYearAssets) {
    const period = a.recoveryPeriod ?? '7-year';
    if (!groupedByPeriod[period]) groupedByPeriod[period] = [];
    groupedByPeriod[period].push(a);
  }

  let macrsCurrentTotal = 0;
  for (const [period, periodAssets] of Object.entries(groupedByPeriod)) {
    const lineId = RECOVERY_PERIOD_TO_LINE[period];
    if (!lineId) continue;

    const totalCost = periodAssets.reduce((sum, a) => sum + a.cost, 0);
    const totalDepr = periodAssets.reduce((sum, a) => sum + (a.currentYearDepreciation ?? 0), 0);
    const convention = periodAssets[0]?.convention ?? 'HY';
    const method = periodAssets[0]?.depreciationMethod ?? 'MACRS-GDS';
    const datePlaced = periodAssets[0]?.datePlacedInService ?? '2025';

    items.push(lineItem(`form4562.line${lineId}.datePlaced`, 0, datePlaced));
    items.push(lineItem(`form4562.line${lineId}.cost`, totalCost, 'Cost'));
    items.push(lineItem(`form4562.line${lineId}.businessPct`, 0, '100%'));
    items.push(lineItem(`form4562.line${lineId}.recovery`, 0, period));
    items.push(lineItem(`form4562.line${lineId}.convention`, 0, convention));
    items.push(lineItem(`form4562.line${lineId}.deduction`, totalDepr, 'Depreciation'));

    macrsCurrentTotal += totalDepr;
  }

  // Part III, Section C: Prior-year assets (lines 20a-20e)
  const priorYearAssets = assets.filter(a =>
    !a.datePlacedInService.includes('2025') && !a.isListedProperty,
  );

  let macrsPriorTotal = 0;
  const priorLetters = ['a', 'b', 'c', 'd', 'e'];
  for (let i = 0; i < Math.min(priorYearAssets.length, 5); i++) {
    const a = priorYearAssets[i];
    const letter = priorLetters[i];
    const depr = a.currentYearDepreciation ?? 0;

    items.push(lineItem(`form4562.line20${letter}.classification`, 0, a.propertyType ?? a.recoveryPeriod ?? 'other'));
    items.push(lineItem(`form4562.line20${letter}.datePlaced`, 0, a.datePlacedInService));
    items.push(lineItem(`form4562.line20${letter}.cost`, a.cost, 'Cost'));
    items.push(lineItem(`form4562.line20${letter}.recovery`, 0, a.recoveryPeriod ?? ''));
    items.push(lineItem(`form4562.line20${letter}.convention`, 0, a.convention ?? 'HY'));
    items.push(lineItem(`form4562.line20${letter}.deduction`, depr, 'Depreciation'));

    macrsPriorTotal += depr;
  }
  // Include remaining prior year assets in total
  for (let i = 5; i < priorYearAssets.length; i++) {
    macrsPriorTotal += priorYearAssets[i].currentYearDepreciation ?? 0;
  }

  totalDepreciation += macrsCurrentTotal + macrsPriorTotal;

  // Part VI: Amortization (lines 42-44)
  let totalAmortization = 0;
  for (let i = 0; i < Math.min(amortizationItems.length, 2); i++) {
    const a = amortizationItems[i];
    const row = i + 1;
    items.push(lineItem(`form4562.line42.r${row}.desc`, 0, a.description));
    items.push(lineItem(`form4562.line42.r${row}.dateBegin`, 0, a.dateAmortizationBegins));
    items.push(lineItem(`form4562.line42.r${row}.amount`, a.amortizableAmount, 'Amortizable amount'));
    if (a.codeSection) items.push(lineItem(`form4562.line42.r${row}.code`, 0, a.codeSection));
    if (a.periodOrPercentage) items.push(lineItem(`form4562.line42.r${row}.period`, 0, a.periodOrPercentage));
    items.push(lineItem(`form4562.line42.r${row}.deduction`, a.currentYearAmortization, 'Amortization'));
    totalAmortization += a.currentYearAmortization;
  }
  for (let i = 2; i < amortizationItems.length; i++) {
    totalAmortization += amortizationItems[i].currentYearAmortization;
  }

  if (totalAmortization > 0) {
    items.push(lineItem('form4562.line43', totalAmortization, 'Amortization (current year)'));
    items.push(lineItem('form4562.line44', totalAmortization, 'Total amortization'));
    totalDepreciation += totalAmortization;
  }

  // Line 22: Total depreciation (all parts)
  items.push(lineItem('form4562.line22', totalDepreciation, 'Total depreciation and amortization'));

  return { formId: 'form4562', lineItems: items };
}
