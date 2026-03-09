import { describe, it, expect } from 'vitest';
import { runCalculation, buildFilingStatus } from '../../src/tools/calculate-taxes.js';
import type { TaxpayerProfile } from '../../src/models/taxpayer-profile.js';

describe('calculateTaxes', () => {
  const minimalProfile: TaxpayerProfile = {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'John', lastName: 'Doe', ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    },
    dependents: [],
    income: {
      wages: [{
        employer: { name: 'Acme', ein: '12-3456789', address: '123 Main' },
        employee: { name: 'John Doe', address: '456 Oak' },
        wages: 75000, federalWithheld: 10000,
        socialSecurityWages: 75000, socialSecurityTax: 4650,
        medicareWages: 75000, medicareTax: 1087.50,
      }],
      interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
    },
    deductions: { strategy: 'standard' },
  };

  it('produces a TaxResult with form 1040', () => {
    const result = runCalculation(minimalProfile);
    expect(result.forms.some(f => f.formId === '1040')).toBe(true);
    expect(result.totalTax).toBeGreaterThan(0);
  });

  it('buildFilingStatus produces status with completion percentage', () => {
    const result = runCalculation(minimalProfile);
    const status = buildFilingStatus(result);
    expect(status.completionPct).toBeGreaterThan(0);
    expect(status.form1040.length).toBeGreaterThan(0);
  });

  it('marks filled lines correctly', () => {
    const result = runCalculation(minimalProfile);
    const status = buildFilingStatus(result);
    const filledLines = status.form1040.filter(l => l.status === 'filled');
    expect(filledLines.length).toBeGreaterThan(0);
  });
});
