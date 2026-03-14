import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';
import taxRules from '../../tax-rules/2025.json' with { type: 'json' };

const SS_TAX_RATE = 0.124;       // 12.4% (employer + employee combined)
const MEDICARE_TAX_RATE = 0.029;  // 2.9% (employer + employee combined)
const ADDITIONAL_MEDICARE_RATE = 0.009; // 0.9%
const FUTA_RATE = 0.006;          // 0.6%
const FUTA_WAGE_LIMIT = 7000;     // Per employee FUTA wage limit

/**
 * Schedule H: Household Employment Taxes
 * Computes Social Security, Medicare, and FUTA taxes for household employees.
 */
export function calculateScheduleH(profile: TaxpayerProfile): FormResult {
  const employees = profile.householdEmployees;
  if (!employees || employees.length === 0) {
    return { formId: 'scheduleH', lineItems: [] };
  }

  const items = [];
  const ssWageBase = taxRules.socialSecurityWageBase;

  // --- Part I: Social Security, Medicare, and Federal Income Taxes ---

  // Line 1: Total cash wages subject to social security tax (capped at SS wage base)
  let totalSSWages = 0;
  for (const emp of employees) {
    const wages = emp.socialSecurityWages ?? emp.totalCashWages;
    totalSSWages += Math.min(wages, ssWageBase);
  }
  items.push(lineItem('scheduleH.line1', totalSSWages, 'Total cash wages subject to social security tax'));

  // Line 2: Social security tax (line 1 x 12.4%)
  const ssTax = totalSSWages * SS_TAX_RATE;
  items.push(lineItem('scheduleH.line2', ssTax, 'Social security tax', ['scheduleH.line1']));

  // Line 3: Total cash wages subject to Medicare tax
  let totalMedicareWages = 0;
  for (const emp of employees) {
    totalMedicareWages += emp.medicareWages ?? emp.totalCashWages;
  }
  items.push(lineItem('scheduleH.line3', totalMedicareWages, 'Total cash wages subject to Medicare tax'));

  // Line 4: Medicare tax (line 3 x 2.9%)
  const medicareTax = totalMedicareWages * MEDICARE_TAX_RATE;
  items.push(lineItem('scheduleH.line4', medicareTax, 'Medicare tax', ['scheduleH.line3']));

  // Line 5: Total cash wages subject to Additional Medicare Tax withholding
  // Additional Medicare Tax applies to wages over $200,000
  const additionalMedicareThreshold = 200000;
  let totalAdditionalMedicareWages = 0;
  for (const emp of employees) {
    const wages = emp.medicareWages ?? emp.totalCashWages;
    if (wages > additionalMedicareThreshold) {
      totalAdditionalMedicareWages += wages - additionalMedicareThreshold;
    }
  }
  items.push(lineItem('scheduleH.line5', totalAdditionalMedicareWages, 'Total cash wages subject to Additional Medicare Tax'));

  // Line 6: Additional Medicare Tax withholding (line 5 x 0.9%)
  const additionalMedicareTax = totalAdditionalMedicareWages * ADDITIONAL_MEDICARE_RATE;
  items.push(lineItem('scheduleH.line6', additionalMedicareTax, 'Additional Medicare Tax withholding', ['scheduleH.line5']));

  // Line 7: Federal income tax withheld
  let totalFederalWithheld = 0;
  for (const emp of employees) {
    totalFederalWithheld += emp.federalWithheld ?? 0;
  }
  items.push(lineItem('scheduleH.line7', totalFederalWithheld, 'Federal income tax withheld'));

  // Line 8: Total social security, Medicare, and income taxes (lines 2 + 4 + 6 + 7)
  const line8 = ssTax + medicareTax + additionalMedicareTax + totalFederalWithheld;
  items.push(lineItem('scheduleH.line8', line8, 'Total SS, Medicare, and income taxes', ['scheduleH.line2', 'scheduleH.line4', 'scheduleH.line6', 'scheduleH.line7']));

  // --- Part II: Federal Unemployment (FUTA) Tax ---

  // Line 15: FUTA wages (up to $7,000 per employee)
  let totalFUTAWages = 0;
  for (const emp of employees) {
    const wages = emp.futaWages ?? emp.totalCashWages;
    totalFUTAWages += Math.min(wages, FUTA_WAGE_LIMIT);
  }
  items.push(lineItem('scheduleH.line15', totalFUTAWages, 'Total FUTA wages'));

  // Line 16: FUTA tax (line 15 x 0.6%)
  const futaTax = totalFUTAWages * FUTA_RATE;
  items.push(lineItem('scheduleH.line16', futaTax, 'FUTA tax', ['scheduleH.line15']));

  // Line 24: FUTA tax (simplified, same as line 16)
  items.push(lineItem('scheduleH.line24', futaTax, 'Total FUTA tax', ['scheduleH.line16']));

  // --- Part III: Total Household Employment Taxes ---

  // Line 25: From line 8
  items.push(lineItem('scheduleH.line25', line8, 'Total SS, Medicare, and income taxes', ['scheduleH.line8']));

  // Line 26: Total household employment taxes (line 24 + line 25)
  const line26 = futaTax + line8;
  items.push(lineItem('scheduleH.line26', line26, 'Total household employment taxes', ['scheduleH.line24', 'scheduleH.line25']));

  return { formId: 'scheduleH', lineItems: items };
}
