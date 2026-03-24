import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getCurrentTaskInput } from '@langchain/langgraph';
import type { TaxpayerProfile, Income } from '../models/taxpayer-profile.js';

function ensureIncome(profile: Partial<TaxpayerProfile>): Income {
  return profile.income ?? {
    wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
  };
}

// ---------------------------------------------------------------------------
// Normalization helpers — the LLM sends data in many shapes; these convert
// whatever arrives into the canonical schema format.
// ---------------------------------------------------------------------------

/** Normalize a filing status string to the schema's hyphenated, lowercase form. */
export function normalizeFilingStatus(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  // "Married Filing Jointly" → "married-filing-jointly"
  // "married_filing_jointly" → "married-filing-jointly"
  return raw.trim().toLowerCase().replace(/[\s_]+/g, '-');
}

/**
 * Normalize person info.
 * Handles: { name: "First Last" }, { firstName, lastName }, { name, firstName },
 * or a nested wrapper like { primaryTaxpayer: {...} }.
 */
export function normalizePersonInfo(data: Record<string, any>): Record<string, any> {
  const result = { ...data };
  // Split "name" into firstName / lastName when individual fields are missing
  if (result.name && !result.firstName) {
    const parts = String(result.name).trim().split(/\s+/);
    result.firstName = parts[0];
    result.lastName = parts.slice(1).join(' ') || parts[0];
    delete result.name;
  }
  return result;
}

/**
 * Map of common LLM field-name variations → canonical ItemizedDeductions field.
 * The canonical field names come from ItemizedDeductionsSchema:
 *   medicalExpenses, stateAndLocalTaxes, mortgageInterest,
 *   charitableContributions, otherDeductions
 */
const ITEMIZED_FIELD_ALIASES: Record<string, string> = {
  // charitableContributions aliases
  charitableNonCash: 'charitableContributions',
  charitableCash: 'charitableContributions',
  charitableDonations: 'charitableContributions',
  donations: 'charitableContributions',
  charitable: 'charitableContributions',
  // stateAndLocalTaxes aliases
  propertyTaxes: 'stateAndLocalTaxes',
  stateTaxes: 'stateAndLocalTaxes',
  localTaxes: 'stateAndLocalTaxes',
  salt: 'stateAndLocalTaxes',
  // medicalExpenses aliases
  medical: 'medicalExpenses',
  dentalExpenses: 'medicalExpenses',
  // mortgageInterest aliases
  mortgage: 'mortgageInterest',
  homeInterest: 'mortgageInterest',
};

/** Canonical field names that need no aliasing */
const CANONICAL_ITEMIZED_FIELDS = new Set([
  'medicalExpenses', 'stateAndLocalTaxes', 'mortgageInterest',
  'charitableContributions', 'otherDeductions',
]);

/**
 * Normalize itemized deduction data.
 * - Unwraps nested structures: { deductions: { itemized: {...} } } → {...}
 * - Maps LLM field-name variants to canonical schema names
 * - Accumulates values when an alias maps to an already-set canonical field
 */
export function normalizeItemizedFields(data: Record<string, any>): Record<string, any> {
  // Unwrap nested wrappers the model likes to add
  let flat = data;
  if (flat.deductions) flat = flat.deductions;
  if (flat.itemized) flat = flat.itemized;

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (typeof value !== 'number') continue;
    const canonical = CANONICAL_ITEMIZED_FIELDS.has(key) ? key : ITEMIZED_FIELD_ALIASES[key];
    if (canonical) {
      // Accumulate: e.g. charitableNonCash + charitableCash → charitableContributions
      result[canonical] = (result[canonical] ?? 0) + value;
    } else {
      // Keep unknown numeric fields in case they're useful downstream
      result[key] = value;
    }
  }
  return result;
}

export function mergeProfileData(
  profile: Partial<TaxpayerProfile>,
  documentType: string,
  data: Record<string, any>,
): Partial<TaxpayerProfile> {
  const updated = { ...profile };
  const income = ensureIncome(updated);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- data comes from LLM tool calls as untyped JSON
  const entry = data as any;

  switch (documentType) {
    case 'W-2':
      income.wages = [...income.wages, entry];
      break;
    case '1099-INT':
      income.interest = [...income.interest, entry];
      break;
    case '1099-DIV':
      income.dividends = [...income.dividends, entry];
      break;
    case '1099-NEC':
      income.selfEmployment = [...income.selfEmployment, entry];
      break;
    case '1099-B':
      income.capitalGains = [...income.capitalGains, entry];
      break;
    case '1099-R':
      if (data.isIRA) {
        income.iraDistributions = [...(income.iraDistributions ?? []), entry];
      } else {
        income.pensionAnnuities = [...(income.pensionAnnuities ?? []), entry];
      }
      break;
    case 'SSA-1099':
      income.socialSecurity = [...(income.socialSecurity ?? []), entry];
      break;
    case 'filingStatus': {
      // Model may send { filingStatus: "..." }, { status: "..." }, or a bare string
      const raw = data.filingStatus ?? data.status ?? (typeof data === 'string' ? data : undefined);
      updated.filingStatus = normalizeFilingStatus(raw) as any;
      return updated;
    }
    case 'taxpayerInfo': {
      // Model sends various shapes:
      //   { primaryTaxpayer: {...}, spouse: {...} }
      //   { taxpayer: {...}, spouse: {...} }
      //   { firstName, lastName, ... }           (flat — primary taxpayer only)
      //   { name: "First Last", ... }            (flat — primary taxpayer only)
      const primaryData = data.primaryTaxpayer ?? data.taxpayer;
      const spouseData = data.spouse;
      if (primaryData) {
        // Nested shape — extract primary and optionally spouse
        updated.taxpayer = { ...updated.taxpayer, ...normalizePersonInfo(primaryData) } as any;
        if (spouseData) {
          updated.spouse = { ...updated.spouse, ...normalizePersonInfo(spouseData) } as any;
        }
      } else {
        // Flat shape — all fields are for the primary taxpayer
        updated.taxpayer = { ...updated.taxpayer, ...normalizePersonInfo(data) } as any;
      }
      return updated;
    }
    case 'spouseInfo':
      updated.spouse = { ...updated.spouse, ...normalizePersonInfo(data) } as any;
      return updated;
    case 'dependents':
      updated.dependents = data.dependents ?? (Array.isArray(data) ? data : []);
      return updated;
    case 'deductions': {
      // Normalize itemized field names if present
      if (data.strategy === 'itemized' && data.itemized) {
        updated.deductions = {
          strategy: 'itemized',
          itemized: normalizeItemizedFields(data.itemized),
        } as any;
      } else {
        updated.deductions = data as any;
      }
      return updated;
    }
    case 'estimatedPayments':
      updated.estimatedPayments = data as any;
      return updated;
    case '8606':
    case 'form8606':
      if ((data as any)?.taxpayer || (data as any)?.spouse) {
        updated.form8606 = {
          taxpayer: (data as any).taxpayer
            ? { ...(updated.form8606?.taxpayer ?? {}), ...(data as any).taxpayer }
            : updated.form8606?.taxpayer,
          spouse: (data as any).spouse
            ? { ...(updated.form8606?.spouse ?? {}), ...(data as any).spouse }
            : updated.form8606?.spouse,
        } as any;
      } else {
        updated.form8606 = {
          ...(updated.form8606 ?? {}),
          taxpayer: { ...(updated.form8606?.taxpayer ?? {}), ...data },
        } as any;
      }
      return updated;
    case '1040-ES': {
      // Model sends individual { quarter, paymentAmount } or an array of them.
      // Also handle nested { estimatedPayments: { q2: 29000 } } shape.
      if (data.estimatedPayments) {
        updated.estimatedPayments = { ...(updated.estimatedPayments ?? {}), ...data.estimatedPayments } as any;
        return updated;
      }
      const payments = { ...(updated.estimatedPayments ?? {}) } as Record<string, unknown>;
      const items = Array.isArray(data) ? data : [data];
      for (const p of items) {
        if (p.quarter != null && p.paymentAmount != null) {
          payments[`q${p.quarter}`] = p.paymentAmount;
        }
      }
      updated.estimatedPayments = payments as any;
      return updated;
    }
    case 'Schedule A':
    case 'scheduleA': {
      // Merge itemized deduction fields. Normalizes field names and unwraps
      // nested wrappers like { deductions: { itemized: {...} } }.
      const existing = (updated.deductions as any)?.itemized ?? {};
      const normalized = normalizeItemizedFields(data);
      updated.deductions = { strategy: 'itemized', itemized: { ...existing, ...normalized } } as any;
      return updated;
    }
    default:
      // For document types not explicitly handled (IRA_401k, 1040,
      // ChildAndDependentCareCredit, etc.), merge data into the profile
      // so it is available for downstream tax calculations.
      (updated as any)[documentType] = data;
      break;
  }

  updated.income = income;
  return updated;
}

export const updateProfileTool = tool(
  async ({ documentType, data }): Promise<string> => {
    // Read current profile from agent state
    const state = getCurrentTaskInput<{ taxpayerProfile: Partial<TaxpayerProfile> }>();
    const currentProfile = state?.taxpayerProfile ?? {};

    // Apply the merge
    const updatedProfile = mergeProfileData(currentProfile, documentType, data);

    // Return the merged profile as JSON — the graph's processToolResults node
    // will apply it to state. Returning a string (not Command) ensures the
    // ToolNode wraps this in a ToolMessage so the model gets a proper response.
    return JSON.stringify({
      __profileUpdate: true,
      taxpayerProfile: updatedProfile,
    });
  },
  {
    name: 'updateProfile',
    description: 'Merge extracted data into the TaxpayerProfile. Specify the documentType (W-2, 1099-INT, filingStatus, taxpayerInfo, etc.) and the data object to merge.',
    schema: z.object({
      documentType: z.string().describe('The type of data being merged (W-2, 1099-INT, filingStatus, taxpayerInfo, etc.)'),
      data: z.any().describe('The data object to merge into the profile (JSON object with key-value pairs)'),
    }),
  },
);
