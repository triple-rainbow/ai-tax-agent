import { Annotation, MessagesAnnotation } from '@langchain/langgraph';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

/** Merge two possibly-undefined arrays by concatenating unique entries (by reference). */
function mergeArrays<T>(a: T[] | undefined, b: T[] | undefined): T[] | undefined {
  if (!a) return b;
  if (!b) return a;
  // b may contain items already in a (when both sides started from the same
  // base state). Deduplicate by keeping everything from a, then appending
  // items from b that aren't already present.
  const set = new Set(a);
  return [...a, ...b.filter(item => !set.has(item))];
}

/**
 * Deep-merge two partial TaxpayerProfile objects. Income arrays are
 * concatenated (with dedup) so that parallel tool calls in the same
 * LangGraph step accumulate entries instead of overwriting each other.
 */
export function mergeProfiles(
  prev: Partial<TaxpayerProfile>,
  next: Partial<TaxpayerProfile>,
): Partial<TaxpayerProfile> {
  const merged = { ...prev, ...next };
  if (prev.taxpayer || next.taxpayer) {
    merged.taxpayer = {
      ...(prev.taxpayer ?? {}),
      ...(next.taxpayer ?? {}),
      address: {
        ...(prev.taxpayer?.address ?? {}),
        ...(next.taxpayer?.address ?? {}),
      },
    } as TaxpayerProfile['taxpayer'];
  }
  if (prev.spouse || next.spouse) {
    merged.spouse = {
      ...(prev.spouse ?? {}),
      ...(next.spouse ?? {}),
      address: {
        ...(prev.spouse?.address ?? {}),
        ...(next.spouse?.address ?? {}),
      },
    } as TaxpayerProfile['spouse'];
  }
  if (prev.deductions || next.deductions) {
    if (prev.deductions?.strategy === 'itemized' || next.deductions?.strategy === 'itemized') {
      const prevItemized = prev.deductions?.strategy === 'itemized' ? prev.deductions.itemized : {};
      const nextItemized = next.deductions?.strategy === 'itemized' ? next.deductions.itemized : {};
      merged.deductions = {
        strategy: 'itemized',
        itemized: {
          ...prevItemized,
          ...nextItemized,
        },
      };
    } else if (next.deductions) {
      merged.deductions = next.deductions;
    } else if (prev.deductions) {
      merged.deductions = prev.deductions;
    }
  }
  if (prev.adjustments || next.adjustments) {
    merged.adjustments = {
      ...(prev.adjustments ?? {}),
      ...(next.adjustments ?? {}),
    };
  }
  if (prev.schedule1A || next.schedule1A) {
    merged.schedule1A = {
      ...(prev.schedule1A ?? {}),
      ...(next.schedule1A ?? {}),
    };
  }
  if (prev.estimatedPayments || next.estimatedPayments) {
    merged.estimatedPayments = {
      ...(prev.estimatedPayments ?? {}),
      ...(next.estimatedPayments ?? {}),
    };
  }
  if (prev.form8606 || next.form8606) {
    const taxpayer = {
      ...(prev.form8606?.taxpayer ?? {}),
      ...(next.form8606?.taxpayer ?? {}),
    };
    const spouse = {
      ...(prev.form8606?.spouse ?? {}),
      ...(next.form8606?.spouse ?? {}),
    };

    merged.form8606 = {
      ...(Object.keys(taxpayer).length > 0 ? { taxpayer } : {}),
      ...(Object.keys(spouse).length > 0 ? { spouse } : {}),
    };
  }
  if (prev.income && next.income) {
    const p = prev.income;
    const n = next.income;
    merged.income = {
      ...p,
      ...n,
      wages: mergeArrays(p.wages, n.wages) ?? [],
      interest: mergeArrays(p.interest, n.interest) ?? [],
      dividends: mergeArrays(p.dividends, n.dividends) ?? [],
      selfEmployment: mergeArrays(p.selfEmployment, n.selfEmployment) ?? [],
      capitalGains: mergeArrays(p.capitalGains, n.capitalGains) ?? [],
      otherIncome: mergeArrays(p.otherIncome, n.otherIncome) ?? [],
      iraDistributions: mergeArrays(p.iraDistributions, n.iraDistributions),
      pensionAnnuities: mergeArrays(p.pensionAnnuities, n.pensionAnnuities),
      socialSecurity: mergeArrays(p.socialSecurity, n.socialSecurity),
      rentalProperties: mergeArrays(p.rentalProperties, n.rentalProperties),
      farmIncome: mergeArrays(p.farmIncome, n.farmIncome),
    };
  }
  return merged;
}

export interface LineStatus {
  line: string;
  label: string;
  status: 'filled' | 'missing' | 'error';
  value?: number;
  error?: string;
}

export interface FilingFormStatus {
  form1040: LineStatus[];
  schedules: Record<string, LineStatus[]>;
  completionPct: number;
  validationErrors: string[];
}

export interface WorkflowStatus {
  finalSummaryShown: boolean;
  awaitingPdfFillApproval: boolean;
  pdfFillApproved: boolean;
}

export type ConversationPhase =
  | 'intake'
  | 'filing'
  | 'awaiting_pdf_fill_approval'
  | 'post_fill_qa';

export function createInitialFilingStatus(): FilingFormStatus {
  return { form1040: [], schedules: {}, completionPct: 0, validationErrors: [] };
}

export function createInitialWorkflowStatus(): WorkflowStatus {
  return {
    finalSummaryShown: false,
    awaitingPdfFillApproval: false,
    pdfFillApproved: false,
  };
}

export function createInitialConversationPhase(): ConversationPhase {
  return 'intake';
}

export interface TaxSituation {
  id: string;
  label: string;
  relatedSchedule?: string;
  selected: boolean;
}

export const DEFAULT_TAX_SITUATIONS: TaxSituation[] = [
  { id: 'mortgage', label: 'Mortgage interest', relatedSchedule: 'Schedule A', selected: false },
  { id: 'donations', label: 'Charitable donations', relatedSchedule: 'Schedule A', selected: false },
  { id: 'salt', label: 'State/local tax payments (SALT)', relatedSchedule: 'Schedule A', selected: false },
  { id: 'medical', label: 'Medical expenses', relatedSchedule: 'Schedule A', selected: false },
  { id: 'student_loan', label: 'Student loan interest', relatedSchedule: 'Schedule 1', selected: false },
  { id: 'educator', label: 'Educator expenses', relatedSchedule: 'Schedule 1', selected: false },
  { id: 'hsa', label: 'HSA contributions', selected: false },
  { id: 'ira_401k', label: 'IRA basis / Roth conversions / Roth distributions (Form 8606)', selected: false },
  { id: 'estimated_payments', label: 'Estimated tax payments', selected: false },
  { id: 'child_care', label: 'Child care expenses', selected: false },
  { id: 'home_office', label: 'Home office (self-employed)', relatedSchedule: 'Schedule C', selected: false },
  { id: 'capital_gains', label: 'Capital gains / stock sales', relatedSchedule: 'Schedule D', selected: false },
  { id: 'section1256', label: 'Section 1256 contracts', relatedSchedule: 'Form 6781', selected: false },
  { id: 'digital_assets', label: 'Digital asset transactions', relatedSchedule: 'Form 8949', selected: false },
  { id: 'depreciation', label: 'Business asset depreciation / Section 179', relatedSchedule: 'Form 4562', selected: false },
  { id: 'se_health_insurance', label: 'Self-employed health insurance', relatedSchedule: 'Form 7206', selected: false },
  { id: 'education', label: 'Education expenses / credits', relatedSchedule: 'Form 8863', selected: false },
  { id: 'rental', label: 'Rental property income / expenses', relatedSchedule: 'Schedule E', selected: false },
  { id: 'farm', label: 'Farm income / expenses', relatedSchedule: 'Schedule F', selected: false },
  { id: 'household_employee', label: 'Household employee / nanny taxes', relatedSchedule: 'Schedule H', selected: false },
  { id: 'schedule1a', label: 'Special 2025 Schedule 1-A deductions', relatedSchedule: 'Schedule 1-A', selected: false },
];

export function isComplete(filingStatus: FilingFormStatus, pdfFilled: boolean): boolean {
  return (
    filingStatus.completionPct === 100 &&
    filingStatus.validationErrors.length === 0 &&
    pdfFilled
  );
}

export const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  taxpayerProfile: Annotation<Partial<TaxpayerProfile>>({
    default: () => ({}),
    reducer: mergeProfiles,
  }),
  filingStatus: Annotation<FilingFormStatus>({
    default: createInitialFilingStatus,
    reducer: (_prev, next) => next,
  }),
  taxSituations: Annotation<TaxSituation[]>({
    default: () => [...DEFAULT_TAX_SITUATIONS],
    reducer: (_prev, next) => next,
  }),
  workflowStatus: Annotation<WorkflowStatus>({
    default: createInitialWorkflowStatus,
    reducer: (_prev, next) => next,
  }),
  conversationPhase: Annotation<ConversationPhase>({
    default: createInitialConversationPhase,
    reducer: (_prev, next) => next,
  }),
  pdfFilled: Annotation<boolean>({
    default: () => false,
    reducer: (_prev, next) => next,
  }),
});
