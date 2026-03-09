import { describe, it, expect } from 'vitest';
import { mergeProfileData } from '../../src/tools/update-profile.js';
import type { TaxpayerProfile } from '../../src/models/taxpayer-profile.js';

describe('mergeProfileData', () => {
  it('merges W-2 data into empty profile', () => {
    const profile: Partial<TaxpayerProfile> = {};
    const w2Data = {
      employer: { name: 'Acme', ein: '12-3456789', address: '123 Main St' },
      employee: { name: 'John Doe', address: '456 Oak Ave' },
      wages: 50000, federalWithheld: 5000,
      socialSecurityWages: 50000, socialSecurityTax: 3100,
      medicareWages: 50000, medicareTax: 725,
    };
    const result = mergeProfileData(profile, 'W-2', w2Data);
    expect(result.income?.wages).toHaveLength(1);
    expect(result.income?.wages[0].wages).toBe(50000);
  });

  it('appends second W-2 to existing wages', () => {
    const profile: Partial<TaxpayerProfile> = {
      income: {
        wages: [{ employer: { name: 'A', ein: '1', address: '' }, employee: { name: 'J', address: '' }, wages: 10000, federalWithheld: 1000, socialSecurityWages: 10000, socialSecurityTax: 620, medicareWages: 10000, medicareTax: 145 }],
        interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
      },
    };
    const w2Data = { employer: { name: 'B', ein: '2', address: '' }, employee: { name: 'J', address: '' }, wages: 20000, federalWithheld: 2000, socialSecurityWages: 20000, socialSecurityTax: 1240, medicareWages: 20000, medicareTax: 290 };
    const result = mergeProfileData(profile, 'W-2', w2Data);
    expect(result.income?.wages).toHaveLength(2);
  });

  it('merges filing status', () => {
    const result = mergeProfileData({}, 'filingStatus', { filingStatus: 'single' });
    expect(result.filingStatus).toBe('single');
  });

  it('merges 1099-INT data', () => {
    const result = mergeProfileData({}, '1099-INT', { payerName: 'Bank', interestIncome: 500 });
    expect(result.income?.interest).toHaveLength(1);
  });

  it('merges 1099-R IRA data', () => {
    const result = mergeProfileData({}, '1099-R', { payerName: 'Fidelity', grossDistribution: 5000, isIRA: true });
    expect(result.income?.iraDistributions).toHaveLength(1);
  });

  it('merges 1099-R pension data', () => {
    const result = mergeProfileData({}, '1099-R', { payerName: 'Pension Fund', grossDistribution: 3000, isIRA: false });
    expect(result.income?.pensionAnnuities).toHaveLength(1);
  });

  it('merges deductions', () => {
    const result = mergeProfileData({}, 'deductions', { strategy: 'itemized', itemized: { mortgageInterest: 12000 } });
    expect(result.deductions).toEqual({ strategy: 'itemized', itemized: { mortgageInterest: 12000 } });
  });
});
