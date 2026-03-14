import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import type { RentalProperty } from '../models/tax-documents.js';
import { lineItem } from './utils.js';

/**
 * Schedule E: Supplemental Income and Loss
 * Part I: Income or Loss From Rental Real Estate and Royalties
 * Parts II-V (partnerships, S corps, trusts, REMICs) not implemented.
 */
export function calculateScheduleE(profile: TaxpayerProfile): FormResult {
  const rentalProperties = profile.income.rentalProperties;
  if (!rentalProperties || rentalProperties.length === 0) {
    return { formId: 'scheduleE', lineItems: [] };
  }

  const items = [];

  // --- Part I: Income or Loss From Rental Real Estate and Royalties ---

  let totalRents = 0;
  let totalIncome = 0;
  let totalLosses = 0;

  for (let i = 0; i < rentalProperties.length; i++) {
    const prop = rentalProperties[i];
    const col = String.fromCharCode(65 + i); // A, B, C...
    const expenses = prop.expenses ?? {};

    // Line 3: Rents received
    const rents = prop.rentsReceived ?? 0;
    items.push(lineItem(`scheduleE.line3${col}`, rents, `Rents received (Property ${col})`));

    // Line 4: Royalties received
    const royalties = prop.royaltiesReceived ?? 0;
    if (royalties !== 0) {
      items.push(lineItem(`scheduleE.line4${col}`, royalties, `Royalties received (Property ${col})`));
    }

    // Lines 5-19: Individual expenses
    const advertising = expenses.advertising ?? 0;
    const auto = expenses.auto ?? 0;
    const cleaning = expenses.cleaning ?? 0;
    const commissions = expenses.commissions ?? 0;
    const insurance = expenses.insurance ?? 0;
    const legal = expenses.legal ?? 0;
    const management = expenses.management ?? 0;
    const mortgageInterest = expenses.mortgageInterest ?? 0;
    const otherInterest = expenses.otherInterest ?? 0;
    const repairs = expenses.repairs ?? 0;
    const supplies = expenses.supplies ?? 0;
    const taxes = expenses.taxes ?? 0;
    const utilities = expenses.utilities ?? 0;
    const depreciation = expenses.depreciation ?? 0;
    const other = expenses.other ?? 0;

    if (advertising !== 0) items.push(lineItem(`scheduleE.line5${col}`, advertising, `Advertising (Property ${col})`));
    if (auto !== 0) items.push(lineItem(`scheduleE.line6${col}`, auto, `Auto and travel (Property ${col})`));
    if (cleaning !== 0) items.push(lineItem(`scheduleE.line7${col}`, cleaning, `Cleaning and maintenance (Property ${col})`));
    if (commissions !== 0) items.push(lineItem(`scheduleE.line8${col}`, commissions, `Commissions (Property ${col})`));
    if (insurance !== 0) items.push(lineItem(`scheduleE.line9${col}`, insurance, `Insurance (Property ${col})`));
    if (legal !== 0) items.push(lineItem(`scheduleE.line10${col}`, legal, `Legal and professional fees (Property ${col})`));
    if (management !== 0) items.push(lineItem(`scheduleE.line11${col}`, management, `Management fees (Property ${col})`));
    if (mortgageInterest !== 0) items.push(lineItem(`scheduleE.line12${col}`, mortgageInterest, `Mortgage interest (Property ${col})`));
    if (otherInterest !== 0) items.push(lineItem(`scheduleE.line13${col}`, otherInterest, `Other interest (Property ${col})`));
    if (repairs !== 0) items.push(lineItem(`scheduleE.line14${col}`, repairs, `Repairs (Property ${col})`));
    if (supplies !== 0) items.push(lineItem(`scheduleE.line15${col}`, supplies, `Supplies (Property ${col})`));
    if (taxes !== 0) items.push(lineItem(`scheduleE.line16${col}`, taxes, `Taxes (Property ${col})`));
    if (utilities !== 0) items.push(lineItem(`scheduleE.line17${col}`, utilities, `Utilities (Property ${col})`));
    if (depreciation !== 0) items.push(lineItem(`scheduleE.line18${col}`, depreciation, `Depreciation (Property ${col})`));
    if (other !== 0) items.push(lineItem(`scheduleE.line19${col}`, other, `Other expenses (Property ${col})`));

    // Line 20: Total expenses
    const totalExpenses = advertising + auto + cleaning + commissions + insurance +
      legal + management + mortgageInterest + otherInterest + repairs +
      supplies + taxes + utilities + depreciation + other;
    items.push(lineItem(`scheduleE.line20${col}`, totalExpenses, `Total expenses (Property ${col})`));

    // Line 21: Income or loss (rents + royalties - expenses)
    const grossIncome = rents + royalties;
    const netIncome = grossIncome - totalExpenses;
    items.push(lineItem(`scheduleE.line21${col}`, netIncome, `Net income or loss (Property ${col})`, [`scheduleE.line3${col}`, `scheduleE.line20${col}`]));

    totalRents += rents;

    if (netIncome > 0) {
      totalIncome += netIncome;
    } else {
      totalLosses += netIncome; // negative value
    }
  }

  // Line 23a: Total rents for all properties
  items.push(lineItem('scheduleE.line23a', totalRents, 'Total rents received'));

  // Line 24: Income (positive amounts from line 21)
  items.push(lineItem('scheduleE.line24', totalIncome, 'Total rental income (positive amounts)'));

  // Line 25: Losses (negative amounts from line 21)
  items.push(lineItem('scheduleE.line25', totalLosses, 'Total rental losses (negative amounts)'));

  // Line 26: Total rental real estate and royalty income or loss
  const line26 = totalIncome + totalLosses;
  items.push(lineItem('scheduleE.line26', line26, 'Total rental real estate and royalty income or loss', ['scheduleE.line24', 'scheduleE.line25']));

  // Line 41: Total supplemental income or loss (simplified = line 26)
  items.push(lineItem('scheduleE.line41', line26, 'Total supplemental income or loss', ['scheduleE.line26']));

  return { formId: 'scheduleE', lineItems: items };
}
