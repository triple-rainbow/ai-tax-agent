import { describe, it, expect } from 'vitest';
import { compareFilingStatuses, compareDeductionStrategies } from '../../src/normalizer/optimizer.js';

describe('optimizer', () => {
  it('compares filing statuses and returns ranked options', () => {
    const partialProfile = {
      taxYear: 2025,
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      spouse: { firstName: 'John', lastName: 'Doe', ssn: '987-65-4321', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      dependents: [],
      income: { wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 80000, federalWithheld: 12000, socialSecurityWages: 80000, socialSecurityTax: 4960, medicareWages: 80000, medicareTax: 1160 }, { employer: { name: 'Beta', ein: '98-7654321', address: '789 Corp' }, employee: { name: 'John Doe', ssn: '987-65-4321', address: '123 Main' }, wages: 60000, federalWithheld: 8000, socialSecurityWages: 60000, socialSecurityTax: 3720, medicareWages: 60000, medicareTax: 870 }], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' as const },
    };
    const options = compareFilingStatuses(partialProfile as any, ['married-filing-jointly', 'married-filing-separately']);
    expect(options.length).toBe(2);
    expect(options[0].totalTax).toBeLessThanOrEqual(options[1].totalTax); // best first
    expect(options[0].filingStatus).toBeDefined();
  });

  it('compares standard vs itemized deductions', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single' as const,
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      dependents: [],
      income: { wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 100000, federalWithheld: 18000, socialSecurityWages: 100000, socialSecurityTax: 6200, medicareWages: 100000, medicareTax: 1450 }], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' as const, itemized: { stateAndLocalTaxes: 10000, mortgageInterest: 12000, charitableContributions: 3000 } },
    };
    const options = compareDeductionStrategies(profile as any);
    expect(options.length).toBe(2);
    expect(options[0].totalTax).toBeLessThanOrEqual(options[1].totalTax);
  });

  it('returns correct structure for each option', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single' as const,
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      dependents: [],
      income: { wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 75000, federalWithheld: 12000, socialSecurityWages: 75000, socialSecurityTax: 4650, medicareWages: 75000, medicareTax: 1087.50 }], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' as const },
    };
    const options = compareDeductionStrategies(profile as any);
    for (const option of options) {
      expect(option).toHaveProperty('strategy');
      expect(option).toHaveProperty('totalTax');
      expect(option).toHaveProperty('totalRefundOrOwed');
      expect(typeof option.totalTax).toBe('number');
    }
  });
});
