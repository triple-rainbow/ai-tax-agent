import { describe, it, expect } from 'vitest';
import { calculateForm2210 } from '../../src/calculator/form-2210.js';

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

    const result = calculateForm2210(profile, {
      currentYearTaxShown: 15000,
      totalWithheld: 9500,
    });

    expect(getLineValue(result, 'form2210.line5')).toBe(13500);
    expect(getLineValue(result, 'form2210.line8')).toBe(11000);
    expect(getLineValue(result, 'form2210.line9')).toBe(11000);
  });
});
