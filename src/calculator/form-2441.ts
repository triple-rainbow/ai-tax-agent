import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

/**
 * Credit percentage lookup table for Form 2441.
 * Starts at 35% for AGI ≤ $15,000, decreases by 1% per $2,000 of AGI,
 * down to a floor of 20% at AGI ≥ $43,000.
 */
function getCreditPercentage(agi: number): number {
  if (agi <= 15000) return 0.35;
  if (agi >= 43000) return 0.20;
  // Decreases by 1% per $2,000 above $15,000
  const steps = Math.floor((agi - 15000) / 2000);
  return Math.max(0.20, 0.35 - steps * 0.01);
}

/**
 * Format the decimal for display on the form (e.g., ".35", ".20")
 */
function formatDecimal(pct: number): string {
  return `.${Math.round(pct * 100).toString().padStart(2, '0')}`;
}

/**
 * Form 2441: Child and Dependent Care Expenses
 *
 * Part I: Care provider information
 * Part II: Credit calculation
 *   Line 3: Total qualified expenses (capped at $3,000/one, $6,000/two+)
 *   Lines 4-5: Earned income (you and spouse)
 *   Line 6: Smallest of 3, 4, 5
 *   Line 7: AGI
 *   Line 8: Decimal amount from table
 *   Line 9a: Credit = line 6 × line 8
 *   Line 10: Tax liability limit
 *   Line 11: Credit allowed (nonrefundable)
 *
 * Result flows to Schedule 3, line 2.
 */
export function calculateForm2441(
  profile: TaxpayerProfile,
  deps: { agi: number; taxLiabilityLimit: number },
): FormResult {
  const childCare = profile.childCare;
  if (!childCare || childCare.qualifyingPersons.length === 0) {
    return { formId: 'form2441', lineItems: [] };
  }

  const items = [];
  const numQualifying = childCare.qualifyingPersons.length;

  // Part I: Care providers (up to 3 rows)
  for (let i = 0; i < Math.min(childCare.providers.length, 3); i++) {
    const p = childCare.providers[i];
    const row = i + 1;
    items.push(lineItem(`form2441.prov${row}.name`, 0, p.name));
    if (p.address) items.push(lineItem(`form2441.prov${row}.address`, 0, p.address));
    if (p.ein) items.push(lineItem(`form2441.prov${row}.ein`, 0, p.ein));
    items.push(lineItem(`form2441.prov${row}.paid`, p.amountPaid, 'Amount paid'));
  }

  // Part II: Qualifying persons (up to 3 rows)
  let totalExpenses = 0;
  for (let i = 0; i < Math.min(numQualifying, 3); i++) {
    const qp = childCare.qualifyingPersons[i];
    const row = i + 1;
    items.push(lineItem(`form2441.qp${row}.name`, 0, qp.name));
    items.push(lineItem(`form2441.qp${row}.expenses`, qp.qualifiedExpenses, 'Qualified expenses'));
    totalExpenses += qp.qualifiedExpenses;
  }
  // Include expenses from additional qualifying persons beyond 3
  for (let i = 3; i < numQualifying; i++) {
    totalExpenses += childCare.qualifyingPersons[i].qualifiedExpenses;
  }

  // Line 3: Total qualified expenses, capped at $3,000 (one) or $6,000 (two+)
  const expenseCap = numQualifying >= 2 ? 6000 : 3000;

  // Subtract dependent care benefits that were excluded (Part III simplified)
  const dcBenefits = childCare.dependentCareBenefits ?? 0;
  const excludedBenefits = Math.min(dcBenefits, 5000); // $5,000 max exclusion ($2,500 MFS)

  const adjustedCap = Math.max(0, expenseCap - excludedBenefits);
  const qualifiedExpenses = Math.min(totalExpenses, adjustedCap);

  items.push(lineItem('form2441.line3', qualifiedExpenses, 'Qualified expenses (capped)'));

  // Lines 4-5: Earned income
  const wages = profile.income.wages.reduce((sum, w) => sum + w.wages, 0);
  const seIncome = profile.income.selfEmployment.reduce((sum, se) => sum + se.nonemployeeCompensation, 0);
  const yourEarnedIncome = wages + Math.max(0, seIncome);
  items.push(lineItem('form2441.line4', yourEarnedIncome, 'Your earned income'));

  // Spouse earned income (if MFJ, use spouse's earned income; otherwise same as yours)
  let spouseEarnedIncome = yourEarnedIncome; // default for single filers
  if (profile.filingStatus === 'married-filing-jointly' || profile.filingStatus === 'married-filing-separately') {
    // For simplicity, we use the same earned income — in practice the spouse's
    // W-2/SE income would be tracked separately. Use your income as proxy.
    spouseEarnedIncome = yourEarnedIncome;
  }
  if (profile.filingStatus === 'married-filing-jointly') {
    items.push(lineItem('form2441.line5', spouseEarnedIncome, "Spouse's earned income"));
  }

  // Line 6: Smallest of lines 3, 4, 5
  const line6 = profile.filingStatus === 'married-filing-jointly'
    ? Math.min(qualifiedExpenses, yourEarnedIncome, spouseEarnedIncome)
    : Math.min(qualifiedExpenses, yourEarnedIncome);
  items.push(lineItem('form2441.line6', line6, 'Smallest of lines 3, 4, 5'));

  if (line6 <= 0) {
    return { formId: 'form2441', lineItems: items };
  }

  // Line 7: AGI
  items.push(lineItem('form2441.line7', deps.agi, 'Adjusted gross income'));

  // Line 8: Decimal amount from table
  const creditPct = getCreditPercentage(deps.agi);
  items.push(lineItem('form2441.line8', 0, formatDecimal(creditPct)));

  // Line 9a: Credit
  const line9a = Math.round(line6 * creditPct * 100) / 100;
  items.push(lineItem('form2441.line9a', line9a, 'Credit (line 6 × line 8)'));

  // Line 9c: Total (no prior year credit for now)
  items.push(lineItem('form2441.line9c', line9a, 'Total credit'));

  // Line 10: Tax liability limit (from Credit Limit Worksheet)
  items.push(lineItem('form2441.line10', deps.taxLiabilityLimit, 'Tax liability limit'));

  // Line 11: Credit allowed (smaller of 9c or 10) — nonrefundable
  const credit = Math.min(line9a, deps.taxLiabilityLimit);
  items.push(lineItem('form2441.line11', credit, 'Credit for child and dependent care'));

  // Part III: Dependent care benefits (if applicable)
  if (dcBenefits > 0) {
    items.push(lineItem('form2441.line12', dcBenefits, 'Total dependent care benefits'));
    items.push(lineItem('form2441.line15', dcBenefits, 'Benefits to account for'));
    items.push(lineItem('form2441.line16', totalExpenses, 'Total qualified expenses incurred'));
    const line17 = Math.min(dcBenefits, totalExpenses);
    items.push(lineItem('form2441.line17', line17, 'Smaller of 15 or 16'));
    items.push(lineItem('form2441.line18', yourEarnedIncome, 'Your earned income'));
    if (profile.filingStatus === 'married-filing-jointly') {
      items.push(lineItem('form2441.line19', spouseEarnedIncome, "Spouse's earned income"));
    }
    const line20 = Math.min(line17, yourEarnedIncome, spouseEarnedIncome);
    items.push(lineItem('form2441.line20', line20, 'Smallest of 17, 18, 19'));
    const maxExclusion = profile.filingStatus === 'married-filing-separately' ? 2500 : 5000;
    items.push(lineItem('form2441.line21', maxExclusion, 'Maximum exclusion'));
    const excluded = Math.min(line20, maxExclusion);
    items.push(lineItem('form2441.line23', excluded, 'Excluded benefits'));
    const taxable = Math.max(0, dcBenefits - excluded);
    if (taxable > 0) {
      items.push(lineItem('form2441.line26', taxable, 'Taxable dependent care benefits'));
    }
  }

  return { formId: 'form2441', lineItems: items };
}
