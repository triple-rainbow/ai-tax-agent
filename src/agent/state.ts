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
  if (prev.form8606 || next.form8606) {
    merged.form8606 = {
      ...(prev.form8606 ?? {}),
      ...(next.form8606 ?? {}),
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

export function createInitialFilingStatus(): FilingFormStatus {
  return { form1040: [], schedules: {}, completionPct: 0, validationErrors: [] };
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
  { id: 'marketplace_insurance', label: 'Health insurance via marketplace', selected: false },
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
  pdfFilled: Annotation<boolean>({
    default: () => false,
    reducer: (_prev, next) => next,
  }),
});
