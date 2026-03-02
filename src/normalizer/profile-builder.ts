import type { TaxpayerProfile, Income, PersonInfo } from '../models/taxpayer-profile.js';
import type { W2Data } from '../models/tax-documents.js';

export interface ParsedDocument {
  documentType: string;
  data: Record<string, any>;
  validationErrors?: string[];
}

export interface PartialProfile {
  taxYear: number;
  filingStatus?: string;
  taxpayer?: Partial<PersonInfo>;
  spouse?: Partial<PersonInfo>;
  dependents: any[];
  income: Income;
  deductions: { strategy: 'standard' };
  missingFields: string[];
}

/**
 * Splits a full name string into firstName and lastName.
 * Handles "First Last" and "First Middle Last" formats.
 */
function splitName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

/**
 * Extracts taxpayer info from a W-2 data object.
 * Handles both {name: string} and {firstName, lastName} formats on employee.
 */
function extractTaxpayerFromW2(data: Record<string, any>): Partial<PersonInfo> | undefined {
  const employee = data.employee;
  if (!employee) return undefined;

  let firstName: string | undefined;
  let lastName: string | undefined;

  if (employee.firstName && employee.lastName) {
    firstName = employee.firstName;
    lastName = employee.lastName;
  } else if (employee.name) {
    const split = splitName(employee.name);
    firstName = split.firstName;
    lastName = split.lastName;
  }

  const result: Partial<PersonInfo> = {};
  if (firstName) result.firstName = firstName;
  if (lastName) result.lastName = lastName;
  if (employee.ssn) result.ssn = employee.ssn;

  // If the employee has an address string, we can't fully parse it into Address fields,
  // so we leave address missing (it will show up in missingFields).
  // If it's already an object, use it.
  if (employee.address && typeof employee.address === 'object') {
    result.address = employee.address;
  }

  return result;
}

/**
 * Builds an initial (partial) TaxpayerProfile from parsed documents.
 * Returns a profile with a `missingFields` array listing what still needs user input.
 */
export function buildInitialProfile(parsedDocs: ParsedDocument[]): PartialProfile {
  const income: Income = {
    wages: [],
    interest: [],
    dividends: [],
    selfEmployment: [],
    capitalGains: [],
    otherIncome: [],
  };

  let taxpayer: Partial<PersonInfo> | undefined;

  for (const doc of parsedDocs) {
    const data = doc.data;
    if (!data) continue;

    switch (doc.documentType) {
      case 'W-2': {
        // Add the raw W2 data to wages
        income.wages.push(data as W2Data);

        // Extract taxpayer info from the first W-2 if not yet set
        if (!taxpayer) {
          taxpayer = extractTaxpayerFromW2(data);
        }
        break;
      }
      case '1099-INT': {
        income.interest.push(data as any);
        break;
      }
      case '1099-DIV': {
        income.dividends.push(data as any);
        break;
      }
      case '1099-NEC': {
        income.selfEmployment.push(data as any);
        break;
      }
      case '1099-B': {
        income.capitalGains.push(data as any);
        break;
      }
      default:
        break;
    }
  }

  // Determine missing fields
  const missingFields: string[] = [];

  // Filing status is never on a document
  missingFields.push('filingStatus');

  // Check taxpayer fields
  if (!taxpayer) {
    missingFields.push('taxpayer');
  } else {
    if (!taxpayer.firstName) missingFields.push('taxpayer.firstName');
    if (!taxpayer.lastName) missingFields.push('taxpayer.lastName');
    if (!taxpayer.ssn) missingFields.push('taxpayer.ssn');
    if (!taxpayer.dateOfBirth) missingFields.push('taxpayer.dateOfBirth');
    if (!taxpayer.address) missingFields.push('taxpayer.address');
  }

  return {
    taxYear: 2025,
    taxpayer,
    dependents: [],
    income,
    deductions: { strategy: 'standard' },
    missingFields,
  };
}
