import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Command, getCurrentTaskInput } from '@langchain/langgraph';
import type { RunnableConfig } from '@langchain/core/runnables';
import { calculateTaxReturn } from '../calculator/index.js';
import { analyzeForm2210 } from '../calculator/form-2210.js';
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

export type DeductionStrategy = 'standard' | 'itemized';

export interface DeductionComparisonSummary {
  strategy: DeductionStrategy;
  totalTax: number;
  totalRefundOrOwed: number;
  applicableForms: string[];
  summary: string;
}

export interface DeductionComparisonResult {
  standard: DeductionComparisonSummary;
  itemized: DeductionComparisonSummary;
  recommendedStrategy: DeductionStrategy;
}

export interface EstimatedTaxPenaltyAnalysis {
  status: 'no_follow_up_needed' | 'needs_estimated_payments' | 'needs_prior_year_info' | 'computed';
  currentYearTaxShown: number;
  currentYearSafeHarborTarget: number;
  recordedTimelyPayments: number;
  estimatedTaxPenalty: number;
  guidance: string;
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
    hasRequiredSSN: d.hasRequiredSSN,
    livedWithTaxpayerMoreThanHalfYear: d.livedWithTaxpayerMoreThanHalfYear,
    livedInUSMoreThanHalfYear: d.livedInUSMoreThanHalfYear,
    isFullTimeStudent: d.isFullTimeStudent,
    isPermanentlyTotallyDisabled: d.isPermanentlyTotallyDisabled,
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
  if (raw.priorYearTax != null || raw.priorYearAGI != null || raw.priorYearReturnWasFullYear != null) {
    estimatedPayments = {
      ...(estimatedPayments ?? {}),
      ...(raw.priorYearTax != null ? { priorYearTax: raw.priorYearTax } : {}),
      ...(raw.priorYearAGI != null ? { priorYearAGI: raw.priorYearAGI } : {}),
      ...(raw.priorYearReturnWasFullYear != null ? { priorYearReturnWasFullYear: raw.priorYearReturnWasFullYear } : {}),
    };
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
    adjustments: raw.adjustments,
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

function withDeductionStrategy(profile: TaxpayerProfile, strategy: DeductionStrategy): TaxpayerProfile {
  return {
    ...profile,
    deductions: strategy === 'standard'
      ? { strategy: 'standard' }
      : {
          strategy: 'itemized',
          itemized: profile.deductions.strategy === 'itemized' ? profile.deductions.itemized : {},
        },
  };
}

export function getApplicableForms(result: TaxResult): string[] {
  return [...new Set(result.forms.map((form) => form.formId))];
}

function getResultLine(result: TaxResult, formId: string, line: string): number {
  return result.forms.find((form) => form.formId === formId)?.lineItems.find((item) => item.line === line)?.value ?? 0;
}

function hasRecordedEstimatedPayments(profile: TaxpayerProfile): boolean {
  const est = profile.estimatedPayments;
  if (!est) return false;
  return est.q1 != null
    || est.q2 != null
    || est.q3 != null
    || est.q4 != null
    || est.priorYearOverpayment != null;
}

function hasSufficientPriorYearPenaltyInfo(profile: TaxpayerProfile): boolean {
  const est = profile.estimatedPayments;
  if (!est) return false;
  if (est.priorYearReturnWasFullYear === false) return true;
  if (est.priorYearReturnWasFullYear !== true) return false;
  if (est.priorYearTax == null) return false;
  if (est.priorYearTax === 0) return true;
  return est.priorYearAGI != null;
}

export function buildEstimatedTaxPenaltyAnalysis(
  profile: TaxpayerProfile,
  result: TaxResult,
): EstimatedTaxPenaltyAnalysis {
  const line22 = getResultLine(result, '1040', '1040.line22');
  const line23 = getResultLine(result, '1040', '1040.line23');
  const line25d = getResultLine(result, '1040', '1040.line25d');
  const line32 = getResultLine(result, '1040', '1040.line32');
  const form2210Analysis = analyzeForm2210(profile, {
    currentYearTaxAfterCredits: line22,
    otherTaxes: line23,
    otherPaymentsAndRefundableCredits: line32,
    totalWithheld: line25d,
  });
  const currentYearTaxShown = form2210Analysis.line4;
  const currentYearSafeHarborTarget = form2210Analysis.line5;
  const est = profile.estimatedPayments ?? {};
  const recordedEstimatedPayments = (est.q1 ?? 0) + (est.q2 ?? 0) + (est.q3 ?? 0) + (est.q4 ?? 0) + (est.priorYearOverpayment ?? 0);
  const recordedTimelyPayments = Math.round((line25d + recordedEstimatedPayments) * 100) / 100;
  const estimatedTaxPenalty = getResultLine(result, '1040', '1040.line38');

  if (form2210Analysis.noPenaltyReason || recordedTimelyPayments >= currentYearSafeHarborTarget) {
    return {
      status: 'no_follow_up_needed',
      currentYearTaxShown,
      currentYearSafeHarborTarget,
      recordedTimelyPayments,
      estimatedTaxPenalty,
      guidance: 'No additional estimated tax penalty follow-up is needed because the current Form 2210 thresholds or safe-harbor checks do not indicate a penalty.',
    };
  }

  if (!hasRecordedEstimatedPayments(profile)) {
    return {
      status: 'needs_estimated_payments',
      currentYearTaxShown,
      currentYearSafeHarborTarget,
      recordedTimelyPayments,
      estimatedTaxPenalty,
      guidance: 'Current-year safe harbor is not met from withholding alone. Ask whether the user made quarterly federal estimated tax payments or applied a prior-year overpayment before asking prior-year safe-harbor questions.',
    };
  }

  if (!form2210Analysis.hasSufficientPriorYearInfo && !hasSufficientPriorYearPenaltyInfo(profile)) {
    return {
      status: 'needs_prior_year_info',
      currentYearTaxShown,
      currentYearSafeHarborTarget,
      recordedTimelyPayments,
      estimatedTaxPenalty,
      guidance: 'Current-year safe harbor is still not met. Ask next for prior-year total tax, whether prior-year AGI exceeded the safe-harbor threshold, and whether the prior-year return covered a full 12-month year.',
    };
  }

  if (estimatedTaxPenalty > 0 || getApplicableForms(result).includes('form2210')) {
    return {
      status: 'computed',
      currentYearTaxShown,
      currentYearSafeHarborTarget,
      recordedTimelyPayments,
      estimatedTaxPenalty,
      guidance: estimatedTaxPenalty > 0
        ? 'The estimated tax penalty has been computed from the available data.'
        : 'The estimated tax penalty check is complete and no additional follow-up is needed.',
    };
  }

  return {
    status: 'no_follow_up_needed',
    currentYearTaxShown,
    currentYearSafeHarborTarget,
    recordedTimelyPayments,
    estimatedTaxPenalty,
    guidance: 'The estimated tax penalty check is complete and no additional follow-up is needed.',
  };
}

function buildComparisonSummary(strategy: DeductionStrategy, result: TaxResult): DeductionComparisonSummary {
  return {
    strategy,
    totalTax: result.totalTax,
    totalRefundOrOwed: result.totalRefundOrOwed,
    applicableForms: getApplicableForms(result),
    summary: result.summary,
  };
}

export function compareDeductionStrategies(profile: TaxpayerProfile): DeductionComparisonResult {
  const standardResult = runCalculation(withDeductionStrategy(profile, 'standard'));
  const itemizedResult = runCalculation(withDeductionStrategy(profile, 'itemized'));

  const standard = buildComparisonSummary('standard', standardResult);
  const itemized = buildComparisonSummary('itemized', itemizedResult);

  let recommendedStrategy: DeductionStrategy = 'standard';
  if (itemized.totalTax < standard.totalTax) {
    recommendedStrategy = 'itemized';
  } else if (itemized.totalTax === standard.totalTax && itemized.totalRefundOrOwed > standard.totalRefundOrOwed) {
    recommendedStrategy = 'itemized';
  }

  return {
    standard,
    itemized,
    recommendedStrategy,
  };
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

function buildCalculateTaxesResponse(params: {
  profile: TaxpayerProfile;
  result: TaxResult;
  filingStatus: FilingFormStatus;
  deductionComparison?: DeductionComparisonResult;
  usedDeductionStrategy: DeductionStrategy;
}) {
  return {
    summary: params.result.summary,
    totalTax: params.result.totalTax,
    totalWithheld: params.result.totalWithheld,
    totalRefundOrOwed: params.result.totalRefundOrOwed,
    filingStatus: params.filingStatus,
    applicableForms: getApplicableForms(params.result),
    usedDeductionStrategy: params.usedDeductionStrategy,
    recommendedDeductionStrategy: params.deductionComparison?.recommendedStrategy ?? params.usedDeductionStrategy,
    deductionComparison: params.deductionComparison,
    currentProfileDeductionStrategy: params.profile.deductions.strategy,
    estimatedTaxPenaltyAnalysis: buildEstimatedTaxPenaltyAnalysis(params.profile, params.result),
  };
}

export const calculateTaxesTool = tool(
  async ({ mode = 'default', deductionStrategyOverride }, config: RunnableConfig) => {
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
      const comparison = mode === 'compareDeductions'
        ? compareDeductionStrategies(profile)
        : undefined;
      const effectiveStrategy = deductionStrategyOverride
        ?? comparison?.recommendedStrategy
        ?? profile.deductions.strategy;
      const effectiveProfile = withDeductionStrategy(profile, effectiveStrategy);
      const result = runCalculation(effectiveProfile);
      const filingStatus = buildFilingStatus(result);
      const response = buildCalculateTaxesResponse({
        profile,
        result,
        filingStatus,
        deductionComparison: comparison,
        usedDeductionStrategy: effectiveStrategy,
      });

      return new Command({
        update: {
          filingStatus,
          conversationPhase: 'filing' as const,
          workflowStatus: {
            finalSummaryShown: false,
            awaitingPdfFillApproval: false,
            pdfFillApproved: false,
          },
          messages: [{
            role: 'tool' as const,
            content: JSON.stringify(response),
            tool_call_id: (config as any).toolCall?.id,
          }],
        },
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Tax calculation failed: ${err.message}` });
    }
  },
  {
    name: 'calculateTaxes',
    description:
      'Run the deterministic tax calculator on the current TaxpayerProfile (from state). ' +
      'Use compareDeductions mode to compare standard vs itemized deductions without mutating the profile. ' +
      'Returns a JSON object with the tax summary, totals, applicable forms, recommendation, and a FilingFormStatus tracking form completion.',
    schema: z.object({
      mode: z.enum(['default', 'compareDeductions']).optional().describe('Use compareDeductions to compare standard and itemized deduction outcomes before choosing one.'),
      deductionStrategyOverride: z.enum(['standard', 'itemized']).optional().describe('Optional deduction strategy to simulate for this calculation without changing the saved profile.'),
    }),
  },
);
