import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { FormResult } from '../models/tax-result.js';
import { lineItem } from './utils.js';

const PAYMENT_DUE_DATES = [
  '2025-04-15',
  '2025-06-15',
  '2025-09-15',
  '2026-01-15',
] as const;

const RATE_PERIODS = [
  { start: '2025-04-15', end: '2025-06-30', rate: 0.07 },
  { start: '2025-06-30', end: '2025-09-30', rate: 0.07 },
  { start: '2025-09-30', end: '2025-12-31', rate: 0.07 },
  { start: '2025-12-31', end: '2026-04-15', rate: 0.07 },
] as const;

const QUARTER_KEYS = ['q1', 'q2', 'q3', 'q4'] as const;

type QuarterKey = (typeof QUARTER_KEYS)[number];

export interface Form2210Deps {
  currentYearTaxAfterCredits: number;
  otherTaxes: number;
  otherPaymentsAndRefundableCredits: number;
  totalWithheld: number;
}

export interface Form2210Analysis {
  line1: number;
  line2: number;
  line3: number;
  line4: number;
  line5: number;
  line6: number;
  line7: number;
  line8?: number;
  line9: number;
  priorYearSafeHarbor?: number;
  hasSufficientPriorYearInfo: boolean;
  noPenaltyReason?: 'line4_below_1000' | 'line7_below_1000' | 'line6_covers_required_payment';
}

interface PaymentEvent {
  date: string;
  amount: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function toUtcDate(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function daysBetween(start: string, end: string): number {
  return Math.max(0, Math.round((toUtcDate(end) - toUtcDate(start)) / 86_400_000));
}

function splitEvenly(total: number, parts: number): number[] {
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / parts);
  let remainder = totalCents - (baseCents * parts);

  return Array.from({ length: parts }, () => {
    const extra = remainder > 0 ? 1 : 0;
    remainder -= extra;
    return (baseCents + extra) / 100;
  });
}

export function analyzeForm2210(
  profile: TaxpayerProfile,
  deps: Form2210Deps,
): Form2210Analysis {
  const est = profile.estimatedPayments ?? {};

  const line1 = roundCurrency(Math.max(0, deps.currentYearTaxAfterCredits));
  const line2 = roundCurrency(Math.max(0, deps.otherTaxes));
  const line3 = roundCurrency(Math.max(0, deps.otherPaymentsAndRefundableCredits));
  const line4 = roundCurrency(Math.max(0, line1 + line2 - line3));
  const line5 = roundCurrency(line4 * 0.9);
  const line6 = roundCurrency(Math.max(0, deps.totalWithheld));
  const line7 = roundCurrency(Math.max(0, line4 - line6));

  const priorYearTax = est.priorYearTax;
  const priorYearReturnWasFullYear = est.priorYearReturnWasFullYear;
  const highIncomeThreshold = profile.filingStatus === 'married-filing-separately' ? 75_000 : 150_000;
  const hasSufficientPriorYearInfo = priorYearReturnWasFullYear === false
    || (
      priorYearReturnWasFullYear === true
      && priorYearTax != null
      && (priorYearTax === 0 || est.priorYearAGI != null)
    );

  const priorYearSafeHarbor = !hasSufficientPriorYearInfo || priorYearReturnWasFullYear === false || priorYearTax == null
    ? undefined
    : roundCurrency(priorYearTax * ((est.priorYearAGI ?? 0) > highIncomeThreshold ? 1.1 : 1));

  const line8 = priorYearSafeHarbor;
  const line9 = roundCurrency(priorYearSafeHarbor == null ? line5 : Math.min(line5, priorYearSafeHarbor));

  let noPenaltyReason: Form2210Analysis['noPenaltyReason'];
  if (line4 < 1000) {
    noPenaltyReason = 'line4_below_1000';
  } else if (line7 < 1000) {
    noPenaltyReason = 'line7_below_1000';
  } else if (line6 >= line9) {
    noPenaltyReason = 'line6_covers_required_payment';
  }

  return {
    line1,
    line2,
    line3,
    line4,
    line5,
    line6,
    line7,
    line8,
    line9,
    priorYearSafeHarbor,
    hasSufficientPriorYearInfo,
    noPenaltyReason,
  };
}

function calculateSectionA(
  profile: TaxpayerProfile,
  line9: number,
  totalWithheld: number,
) {
  const est = profile.estimatedPayments ?? {};
  const requiredInstallment = roundCurrency(line9 * 0.25);
  const quarterlyWithholding = splitEvenly(totalWithheld, 4);
  const periodPayments = [
    roundCurrency((est.priorYearOverpayment ?? 0) + (est.q1 ?? 0) + quarterlyWithholding[0]),
    roundCurrency((est.q2 ?? 0) + quarterlyWithholding[1]),
    roundCurrency((est.q3 ?? 0) + quarterlyWithholding[2]),
    roundCurrency((est.q4 ?? 0) + quarterlyWithholding[3]),
  ];

  const line10: number[] = [];
  const line11: number[] = [];
  const line12: number[] = [];
  const line13: number[] = [];
  const line14: number[] = [];
  const line15: number[] = [];
  const line16: number[] = [];
  const line17: number[] = [];
  const line18: number[] = [];

  for (let index = 0; index < 4; index++) {
    line10[index] = requiredInstallment;
    line11[index] = periodPayments[index];
    line12[index] = index === 0 ? 0 : line18[index - 1];
    line13[index] = roundCurrency(line11[index] + line12[index]);
    line14[index] = index === 0 ? 0 : roundCurrency(line16[index - 1] + line17[index - 1]);
    line15[index] = roundCurrency(Math.max(0, line13[index] - line14[index]));
    line16[index] = line15[index] === 0 ? roundCurrency(Math.max(0, line14[index] - line13[index])) : 0;
    line17[index] = roundCurrency(Math.max(0, line10[index] - line15[index]));
    line18[index] = roundCurrency(Math.max(0, line15[index] - line10[index]));
  }

  return {
    line10,
    line11,
    line12,
    line13,
    line14,
    line15,
    line16,
    line17,
    line18,
  };
}

function buildLaterPaymentEvents(profile: TaxpayerProfile): PaymentEvent[] {
  const est = profile.estimatedPayments ?? {};
  return [
    { date: PAYMENT_DUE_DATES[1], amount: roundCurrency(est.q2 ?? 0) },
    { date: PAYMENT_DUE_DATES[2], amount: roundCurrency(est.q3 ?? 0) },
    { date: PAYMENT_DUE_DATES[3], amount: roundCurrency(est.q4 ?? 0) },
  ].filter((event) => event.amount > 0);
}

function rateForDate(date: string): number {
  const timestamp = toUtcDate(date);
  const period = RATE_PERIODS.find((candidate) => (
    timestamp >= toUtcDate(candidate.start) && timestamp < toUtcDate(candidate.end)
  ));
  return period?.rate ?? RATE_PERIODS.at(-1)!.rate;
}

function computeInstallmentPenalty(
  underpayment: number,
  dueDate: string,
  allocations: PaymentEvent[],
): number {
  if (underpayment <= 0) return 0;

  const checkpoints = new Set<string>([
    dueDate,
    ...RATE_PERIODS.map((period) => period.start),
    ...RATE_PERIODS.map((period) => period.end),
    ...allocations.map((allocation) => allocation.date),
    '2026-04-15',
  ]);

  const orderedCheckpoints = [...checkpoints]
    .filter((date) => toUtcDate(date) >= toUtcDate(dueDate) && toUtcDate(date) <= toUtcDate('2026-04-15'))
    .sort((left, right) => toUtcDate(left) - toUtcDate(right));

  let outstanding = underpayment;
  let penalty = 0;

  for (let index = 0; index < orderedCheckpoints.length - 1 && outstanding > 0; index++) {
    const start = orderedCheckpoints[index];
    const end = orderedCheckpoints[index + 1];
    const days = daysBetween(start, end);
    if (days > 0) {
      penalty += outstanding * days * rateForDate(start) / 365;
    }

    const paidOnEndDate = allocations
      .filter((allocation) => allocation.date === end)
      .reduce((sum, allocation) => sum + allocation.amount, 0);
    if (paidOnEndDate > 0) {
      outstanding = roundCurrency(Math.max(0, outstanding - paidOnEndDate));
    }
  }

  return roundCurrency(penalty);
}

function calculatePenaltyFromWorksheet(
  profile: TaxpayerProfile,
  underpayments: number[],
): number {
  const remainingEvents = buildLaterPaymentEvents(profile).map((event) => ({ ...event }));
  let totalPenalty = 0;

  for (let index = 0; index < underpayments.length; index++) {
    let remainingUnderpayment = roundCurrency(underpayments[index]);
    if (remainingUnderpayment <= 0) continue;

    const allocations: PaymentEvent[] = [];
    for (const event of remainingEvents) {
      if (toUtcDate(event.date) <= toUtcDate(PAYMENT_DUE_DATES[index]) || event.amount <= 0) {
        continue;
      }

      const appliedAmount = roundCurrency(Math.min(remainingUnderpayment, event.amount));
      if (appliedAmount <= 0) continue;

      allocations.push({ date: event.date, amount: appliedAmount });
      event.amount = roundCurrency(event.amount - appliedAmount);
      remainingUnderpayment = roundCurrency(remainingUnderpayment - appliedAmount);

      if (remainingUnderpayment <= 0) break;
    }

    totalPenalty += computeInstallmentPenalty(underpayments[index], PAYMENT_DUE_DATES[index], allocations);
  }

  return roundCurrency(totalPenalty);
}

/**
 * Form 2210: Underpayment of Estimated Tax by Individuals
 *
 * This calculator supports the standard 2025 Part I and Part III, Section A
 * flow with the worksheet penalty computation from the bundled instructions.
 * Schedule AI and the special Part II filing boxes are not yet modeled.
 */
export function calculateForm2210(
  profile: TaxpayerProfile,
  deps: Form2210Deps,
): FormResult {
  const analysis = analyzeForm2210(profile, deps);
  if (analysis.noPenaltyReason || !analysis.hasSufficientPriorYearInfo) {
    return { formId: 'form2210', lineItems: [] };
  }

  const sectionA = calculateSectionA(profile, analysis.line9, analysis.line6);
  if (sectionA.line17.every((value) => value === 0)) {
    return { formId: 'form2210', lineItems: [] };
  }

  const totalPenalty = calculatePenaltyFromWorksheet(profile, sectionA.line17);
  if (totalPenalty <= 0) {
    return { formId: 'form2210', lineItems: [] };
  }

  const items = [
    lineItem('form2210.line1', analysis.line1, '2025 tax after credits'),
    lineItem('form2210.line2', analysis.line2, 'Other taxes'),
    lineItem('form2210.line3', analysis.line3, 'Other payments and refundable credits'),
    lineItem('form2210.line4', analysis.line4, 'Current year tax'),
    lineItem('form2210.line5', analysis.line5, '90% of current year tax'),
    lineItem('form2210.line6', analysis.line6, 'Withholding taxes'),
    lineItem('form2210.line7', analysis.line7, 'Current year tax minus withholding'),
    ...(analysis.line8 != null ? [lineItem('form2210.line8', analysis.line8, 'Maximum required annual payment based on prior year tax')] : []),
    lineItem('form2210.line9', analysis.line9, 'Required annual payment'),
  ];

  for (let index = 0; index < QUARTER_KEYS.length; index++) {
    const quarterKey = QUARTER_KEYS[index];
    items.push(lineItem(`form2210.secA.line10.${quarterKey}`, sectionA.line10[index], `Required installment ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line11.${quarterKey}`, sectionA.line11[index], `Estimated tax paid and withholding ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line12.${quarterKey}`, sectionA.line12[index], `Carryforward overpayment ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line13.${quarterKey}`, sectionA.line13[index], `Available payments ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line14.${quarterKey}`, sectionA.line14[index], `Carryforward underpayment ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line15.${quarterKey}`, sectionA.line15[index], `Payments available after prior underpayments ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line16.${quarterKey}`, sectionA.line16[index], `Unpaid prior underpayment ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line17.${quarterKey}`, sectionA.line17[index], `Underpayment ${quarterKey.toUpperCase()}`));
    items.push(lineItem(`form2210.secA.line18.${quarterKey}`, sectionA.line18[index], `Overpayment ${quarterKey.toUpperCase()}`));
  }

  items.push(lineItem('form2210.line19', totalPenalty, 'Estimated tax penalty'));

  return { formId: 'form2210', lineItems: items };
}
