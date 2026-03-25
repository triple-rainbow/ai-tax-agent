import { describe, it, expect } from 'vitest';
import { analyzeForm2210, calculateForm2210 } from '../../src/calculator/form-2210.js';

function makeProfile(overrides: Record<string, any> = {}) {
  return {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'Jane',
      lastName: 'Doe',
      ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' },
    },
    dependents: [],
    income: {
      wages: [],
      interest: [],
      dividends: [],
      selfEmployment: [],
      capitalGains: [],
      otherIncome: [],
    },
    deductions: { strategy: 'standard' },
    ...overrides,
  } as any;
}

function getLineValue(result: { lineItems: Array<{ line: string; value: number }> }, line: string): number | undefined {
  return result.lineItems.find((item) => item.line === line)?.value;
}

describe('Form 2210', () => {
  it('uses the 110% prior-year safe harbor for high-income taxpayers', () => {
    const profile = makeProfile({
      estimatedPayments: {
        priorYearTax: 10000,
        priorYearAGI: 200000,
        priorYearReturnWasFullYear: true,
      },
    });

    const analysis = analyzeForm2210(profile, {
      currentYearTaxAfterCredits: 15000,
      otherTaxes: 0,
      otherPaymentsAndRefundableCredits: 0,
      totalWithheld: 9500,
    });

    expect(analysis.line5).toBe(13500);
    expect(analysis.line8).toBe(11000);
    expect(analysis.line9).toBe(11000);
  });

  it('does not compute a penalty yet when current-year safe harbor is not met but prior-year info is missing', () => {
    const profile = makeProfile({
      estimatedPayments: {
        q1: 500,
      },
    });

    const result = calculateForm2210(profile, {
      currentYearTaxAfterCredits: 15000,
      otherTaxes: 0,
      otherPaymentsAndRefundableCredits: 0,
      totalWithheld: 4000,
    });

    expect(result.lineItems).toHaveLength(0);
  });

  it('fills Part I line 4 and computes a worksheet-backed penalty only when it is owed', () => {
    const profile = makeProfile({
      estimatedPayments: {
        priorYearReturnWasFullYear: false,
      },
    });

    const result = calculateForm2210(profile, {
      currentYearTaxAfterCredits: 8000,
      otherTaxes: 2000,
      otherPaymentsAndRefundableCredits: 1500,
      totalWithheld: 4000,
    });

    expect(getLineValue(result, 'form2210.line4')).toBe(8500);
    expect(getLineValue(result, 'form2210.line5')).toBe(7650);
    expect(getLineValue(result, 'form2210.secA.line17.q1')).toBeGreaterThan(0);
    expect(getLineValue(result, 'form2210.line19')).toBeGreaterThan(0);
  });

  it('does not file Form 2210 when Section A shows no underpayment', () => {
    const profile = makeProfile({
      estimatedPayments: {
        q1: 1000,
        q2: 1000,
        q3: 1000,
        q4: 1000,
        priorYearReturnWasFullYear: false,
      },
    });

    const result = calculateForm2210(profile, {
      currentYearTaxAfterCredits: 4000,
      otherTaxes: 0,
      otherPaymentsAndRefundableCredits: 0,
      totalWithheld: 0,
    });

    expect(result.lineItems).toHaveLength(0);
  });

  it('computes the 2025 worksheet penalty across all rate periods', () => {
    const profile = makeProfile({
      estimatedPayments: {
        priorYearReturnWasFullYear: false,
      },
    });

    const result = calculateForm2210(profile, {
      currentYearTaxAfterCredits: 4000,
      otherTaxes: 0,
      otherPaymentsAndRefundableCredits: 0,
      totalWithheld: 0,
    });

    expect(getLineValue(result, 'form2210.secA.line17.q1')).toBe(900);
    expect(getLineValue(result, 'form2210.secA.line17.q2')).toBe(900);
    expect(getLineValue(result, 'form2210.secA.line17.q3')).toBe(900);
    expect(getLineValue(result, 'form2210.secA.line17.q4')).toBe(900);
    expect(getLineValue(result, 'form2210.line19')).toBe(167.59);
  });
});
