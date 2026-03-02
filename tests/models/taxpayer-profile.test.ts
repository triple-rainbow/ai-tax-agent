import { describe, it, expect } from 'vitest';
import { TaxpayerProfileSchema } from '../../src/models/taxpayer-profile.js';

describe('TaxpayerProfile schema validation', () => {
  it('accepts a valid minimal single filer profile', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-15',
        address: {
          street: '123 Main St',
          city: 'Springfield',
          state: 'IL',
          zip: '62701',
        },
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
    };
    const result = TaxpayerProfileSchema.safeParse(profile);
    expect(result.success).toBe(true);
  });

  it('rejects an invalid filing status', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'invalid-status',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-15',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      dependents: [],
      income: { wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' },
    };
    const result = TaxpayerProfileSchema.safeParse(profile);
    expect(result.success).toBe(false);
  });
});
