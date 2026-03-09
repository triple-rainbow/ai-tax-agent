import { Annotation, MessagesAnnotation } from '@langchain/langgraph';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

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
  processed: boolean;
}

export const DEFAULT_TAX_SITUATIONS: TaxSituation[] = [
  { id: 'mortgage', label: 'Mortgage interest', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'donations', label: 'Charitable donations', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'salt', label: 'State/local tax payments (SALT)', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'medical', label: 'Medical expenses', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'student_loan', label: 'Student loan interest', relatedSchedule: 'Schedule 1', selected: false, processed: false },
  { id: 'educator', label: 'Educator expenses', relatedSchedule: 'Schedule 1', selected: false, processed: false },
  { id: 'hsa', label: 'HSA contributions', selected: false, processed: false },
  { id: 'ira_401k', label: 'IRA/401k contributions', selected: false, processed: false },
  { id: 'estimated_payments', label: 'Estimated tax payments', selected: false, processed: false },
  { id: 'child_care', label: 'Child care expenses', selected: false, processed: false },
  { id: 'home_office', label: 'Home office (self-employed)', relatedSchedule: 'Schedule C', selected: false, processed: false },
  { id: 'marketplace_insurance', label: 'Health insurance via marketplace', selected: false, processed: false },
];

export function allSituationsProcessed(situations: TaxSituation[]): boolean {
  return situations.filter(s => s.selected).every(s => s.processed);
}

export function isComplete(filingStatus: FilingFormStatus, taxSituations: TaxSituation[], pdfFilled: boolean): boolean {
  return (
    filingStatus.completionPct === 100 &&
    filingStatus.validationErrors.length === 0 &&
    allSituationsProcessed(taxSituations) &&
    pdfFilled
  );
}

export const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  taxpayerProfile: Annotation<Partial<TaxpayerProfile>>({
    default: () => ({}),
    reducer: (prev, next) => ({ ...prev, ...next }),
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
