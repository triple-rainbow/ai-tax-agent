import { describe, it, expect } from 'vitest';
import { validateProfileData } from '../../src/tools/validate-profile.js';
import type { TaxpayerProfile } from '../../src/models/taxpayer-profile.js';

describe('validateProfileData', () => {
  const baseProfile: Partial<TaxpayerProfile> = {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'John', lastName: 'Doe', ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    },
    dependents: [],
    income: { wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
    deductions: { strategy: 'standard' },
  };

  it('returns no errors for a valid profile', () => {
    expect(validateProfileData(baseProfile)).toEqual([]);
  });

  it('reports missing filing status', () => {
    const errors = validateProfileData({ ...baseProfile, filingStatus: undefined });
    expect(errors).toContain('Missing filing status');
  });

  it('reports missing taxpayer info', () => {
    const errors = validateProfileData({ ...baseProfile, taxpayer: undefined });
    expect(errors.some(e => e.includes('taxpayer'))).toBe(true);
  });

  it('reports missing spouse for MFJ', () => {
    const errors = validateProfileData({ ...baseProfile, filingStatus: 'married-filing-jointly', spouse: undefined });
    expect(errors).toContain('Filing status is married-filing-jointly but no spouse information provided');
  });

  it('reports W-2 withholding exceeding wages', () => {
    const profile = {
      ...baseProfile,
      income: {
        ...baseProfile.income!,
        wages: [{ employer: { name: 'Acme', ein: '1', address: '' }, employee: { name: 'J', address: '' }, wages: 1000, federalWithheld: 2000, socialSecurityWages: 1000, socialSecurityTax: 62, medicareWages: 1000, medicareTax: 14.5 }],
      },
    };
    const errors = validateProfileData(profile);
    expect(errors.some(e => e.includes('withholding') && e.includes('exceeds'))).toBe(true);
  });
});
