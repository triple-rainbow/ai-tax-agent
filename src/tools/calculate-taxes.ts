import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getCurrentTaskInput } from '@langchain/langgraph';
import { calculateTaxReturn } from '../calculator/index.js';
import type { TaxpayerProfile, Income, FilingStatus } from '../models/taxpayer-profile.js';
import type { TaxResult } from '../models/tax-result.js';
import type { FilingFormStatus, LineStatus } from '../agent/state.js';

const REQUIRED_1040_LINES = [
  '1040.line1a', '1040.line9', '1040.line11', '1040.line12',
  '1040.line15', '1040.line16', '1040.line24', '1040.line33', '1040.line37',
];

/** Map of accepted filing-status aliases → canonical values */
const FILING_STATUS_MAP: Record<string, FilingStatus> = {
  'single': 'single',
  'married filing jointly': 'married-filing-jointly',
  'married-filing-jointly': 'married-filing-jointly',
  'marriedfilingjointly': 'married-filing-jointly',
  'mfj': 'married-filing-jointly',
  'married filing separately': 'married-filing-separately',
  'married-filing-separately': 'married-filing-separately',
  'marriedfilingseparately': 'married-filing-separately',
  'mfs': 'married-filing-separately',
  'head of household': 'head-of-household',
  'head-of-household': 'head-of-household',
  'headofhousehold': 'head-of-household',
  'hoh': 'head-of-household',
  'qualifying surviving spouse': 'qualifying-surviving-spouse',
  'qualifying-surviving-spouse': 'qualifying-surviving-spouse',
  'qualifyingsurvivingspouse': 'qualifying-surviving-spouse',
  'qss': 'qualifying-surviving-spouse',
};

function normalizeFilingStatus(raw: string | undefined): FilingStatus {
  if (!raw) return 'single';
  const key = raw.toLowerCase().trim();
  return FILING_STATUS_MAP[key] ?? 'single';
}

function normalizeForm8606(raw: Record<string, any> | undefined) {
  if (!raw) return undefined;
  if ('taxpayer' in raw || 'spouse' in raw) {
    return {
      taxpayer: raw.taxpayer,
      spouse: raw.spouse,
    };
  }
  return { taxpayer: raw };
}

/**
 * Normalize an LLM-provided profile object into the TaxpayerProfile shape
 * expected by the calculator. The LLM may use ad-hoc key names (e.g. "w2s"
 * instead of "income.wages"), so we map common variants and default all
 * required arrays.
 */
export function normalizeProfile(raw: Record<string, any>): TaxpayerProfile {
  // --- Income ---
  // Accept either the canonical "income" object or top-level "w2s", etc.
  const rawIncome = raw.income ?? {};
  const income: Income = {
    wages: rawIncome.wages ?? raw.w2s ?? raw.wages ?? [],
    interest: rawIncome.interest ?? raw.interest ?? [],
    dividends: rawIncome.dividends ?? raw.dividends ?? [],
    selfEmployment: rawIncome.selfEmployment ?? raw.selfEmployment ?? [],
    capitalGains: rawIncome.capitalGains ?? raw.capitalGains ?? [],
    iraDistributions: rawIncome.iraDistributions ?? raw.iraDistributions ?? undefined,
    pensionAnnuities: rawIncome.pensionAnnuities ?? raw.pensionAnnuities ?? undefined,
    socialSecurity: rawIncome.socialSecurity ?? raw.socialSecurity ?? undefined,
    otherIncome: rawIncome.otherIncome ?? raw.otherIncome ?? [],
  };

  // --- Filing status ---
  const filingStatus = normalizeFilingStatus(raw.filingStatus);

  // --- Taxpayer info ---
  const rawTaxpayer = raw.taxpayer ?? raw.taxpayerInfo?.primaryTaxpayer ?? raw.taxpayerInfo ?? {};
  const taxpayer = {
    firstName: rawTaxpayer.firstName ?? rawTaxpayer.name?.split(' ')[0] ?? '',
    lastName: rawTaxpayer.lastName ?? rawTaxpayer.name?.split(' ').slice(1).join(' ') ?? '',
    dateOfBirth: rawTaxpayer.dateOfBirth ?? '1990-01-01',
    address: rawTaxpayer.address ?? { street: '', city: '', state: '', zip: '' },
    ssn: rawTaxpayer.ssn,
    isOver65: rawTaxpayer.isOver65,
    isBlind: rawTaxpayer.isBlind,
  };

  // --- Spouse ---
  const rawSpouse = raw.spouse ?? raw.taxpayerInfo?.spouse ?? undefined;
  let spouse;
  if (rawSpouse) {
    spouse = {
      firstName: rawSpouse.firstName ?? rawSpouse.name?.split(' ')[0] ?? '',
      lastName: rawSpouse.lastName ?? rawSpouse.name?.split(' ').slice(1).join(' ') ?? '',
      dateOfBirth: rawSpouse.dateOfBirth ?? '1990-01-01',
      address: rawSpouse.address ?? taxpayer.address,
      ssn: rawSpouse.ssn,
      isOver65: rawSpouse.isOver65,
      isBlind: rawSpouse.isBlind,
    };
  }

  // --- Dependents ---
  const dependents = (raw.dependents ?? []).map((d: any) => ({
    firstName: d.firstName ?? d.name?.split(' ')[0] ?? '',
    lastName: d.lastName ?? d.name?.split(' ').slice(1).join(' ') ?? '',
    dateOfBirth: d.dateOfBirth ?? '2020-01-01',
    relationship: d.relationship ?? 'child',
    ssn: d.ssn,
  }));

  // --- Deductions ---
  const deductions = raw.deductions ?? { strategy: 'standard' };

  // --- Estimated payments ---
  let estimatedPayments = raw.estimatedPayments;
  // Handle array-of-objects format from parsed 1040-ES documents
  if (Array.isArray(raw.estimatedTaxPayments)) {
    estimatedPayments = {};
    for (const ep of raw.estimatedTaxPayments) {
      const qKey = `q${ep.quarter}` as 'q1' | 'q2' | 'q3' | 'q4';
      estimatedPayments[qKey] = (estimatedPayments[qKey] ?? 0) + (ep.paymentAmount ?? ep.amount ?? 0);
    }
  }

  return {
    taxYear: raw.taxYear ?? 2025,
    filingStatus,
    taxpayer,
    spouse,
    dependents,
    income,
    deductions,
    estimatedPayments,
    educationExpenses: raw.educationExpenses,
    schedule1A: raw.schedule1A,
    form8606: normalizeForm8606(raw.form8606),
  } as TaxpayerProfile;
}

/**
 * Runs the deterministic tax calculator on a TaxpayerProfile.
 */
export function runCalculation(profile: TaxpayerProfile): TaxResult {
  return calculateTaxReturn(profile);
}

/**
 * Converts a TaxResult into a FilingFormStatus tracking form completion.
 */
export function buildFilingStatus(result: TaxResult): FilingFormStatus {
  const form1040 = result.forms.find(f => f.formId === '1040');
  const form1040Lines: LineStatus[] = [];
  let filledCount = 0;

  for (const reqLine of REQUIRED_1040_LINES) {
    const lineItem = form1040?.lineItems.find(l => l.line === reqLine);
    if (lineItem) {
      form1040Lines.push({
        line: reqLine,
        label: lineItem.label,
        status: 'filled',
        value: lineItem.value,
      });
      filledCount++;
    } else {
      form1040Lines.push({
        line: reqLine,
        label: reqLine,
        status: 'missing',
      });
    }
  }

  const completionPct = Math.round((filledCount / REQUIRED_1040_LINES.length) * 100);

  // Validation: AGI should not exceed total income
  const validationErrors: string[] = [];
  const agi = form1040?.lineItems.find(l => l.line === '1040.line11')?.value ?? 0;
  const totalIncome = form1040?.lineItems.find(l => l.line === '1040.line9')?.value ?? 0;
  if (agi > totalIncome) {
    validationErrors.push(`AGI ($${agi}) exceeds total income ($${totalIncome})`);
  }

  // Collect schedule info
  const schedules: Record<string, LineStatus[]> = {};
  for (const form of result.forms) {
    if (form.formId !== '1040') {
      const scheduleKey = form.instanceKey ? `${form.formId}:${form.instanceKey}` : form.formId;
      schedules[scheduleKey] = form.lineItems.map(li => ({
        line: li.line,
        label: li.label,
        status: 'filled' as const,
        value: li.value,
      }));
    }
  }

  return {
    form1040: form1040Lines,
    schedules,
    completionPct,
    validationErrors,
  };
}

export const calculateTaxesTool = tool(
  async (): Promise<string> => {
    try {
      // Read the taxpayer profile from agent state (populated by updateProfile)
      const state = getCurrentTaskInput<{ taxpayerProfile: Partial<TaxpayerProfile> }>();
      const rawProfile = state?.taxpayerProfile;

      if (!rawProfile || Object.keys(rawProfile).length === 0) {
        return JSON.stringify({
          error: 'No taxpayer profile found in state. Use updateProfile to add data first.',
        });
      }

      const profile = normalizeProfile(rawProfile as Record<string, any>);
      const result = runCalculation(profile);
      const filingStatus = buildFilingStatus(result);

      return JSON.stringify({
        summary: result.summary,
        totalTax: result.totalTax,
        totalWithheld: result.totalWithheld,
        totalRefundOrOwed: result.totalRefundOrOwed,
        filingStatus,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Tax calculation failed: ${err.message}` });
    }
  },
  {
    name: 'calculateTaxes',
    description:
      'Run the deterministic tax calculator on the current TaxpayerProfile (from state). ' +
      'No arguments needed — reads the profile built up by updateProfile calls. ' +
      'Returns a JSON object with the tax summary, totals, and a FilingFormStatus tracking form completion.',
    schema: z.object({}),
  },
);
