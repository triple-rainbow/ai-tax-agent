import { describe, it, expect } from 'vitest';
import {
  mergeProfileData,
  normalizeFilingStatus,
  normalizePersonInfo,
  normalizeItemizedFields,
} from '../../src/tools/update-profile.js';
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

// ---------------------------------------------------------------------------
// normalizeFilingStatus
// ---------------------------------------------------------------------------

describe('normalizeFilingStatus', () => {
  it('normalizes underscored format', () => {
    expect(normalizeFilingStatus('married_filing_jointly')).toBe('married-filing-jointly');
  });

  it('normalizes spaced title-case format', () => {
    expect(normalizeFilingStatus('Married Filing Jointly')).toBe('married-filing-jointly');
  });

  it('passes through already-correct format', () => {
    expect(normalizeFilingStatus('single')).toBe('single');
    expect(normalizeFilingStatus('head-of-household')).toBe('head-of-household');
  });

  it('returns undefined for non-string input', () => {
    expect(normalizeFilingStatus(undefined)).toBeUndefined();
    expect(normalizeFilingStatus(123)).toBeUndefined();
  });

  it('handles extra whitespace', () => {
    expect(normalizeFilingStatus('  single  ')).toBe('single');
  });
});

// ---------------------------------------------------------------------------
// normalizePersonInfo
// ---------------------------------------------------------------------------

describe('normalizePersonInfo', () => {
  it('splits "name" into firstName and lastName', () => {
    const result = normalizePersonInfo({ name: 'John Doe', dateOfBirth: '1990-01-01' });
    expect(result.firstName).toBe('John');
    expect(result.lastName).toBe('Doe');
    expect(result.name).toBeUndefined();
    expect(result.dateOfBirth).toBe('1990-01-01');
  });

  it('handles multi-part last names', () => {
    const result = normalizePersonInfo({ name: 'Mary Jane Watson' });
    expect(result.firstName).toBe('Mary');
    expect(result.lastName).toBe('Jane Watson');
  });

  it('handles single name', () => {
    const result = normalizePersonInfo({ name: 'Cher' });
    expect(result.firstName).toBe('Cher');
    expect(result.lastName).toBe('Cher');
  });

  it('preserves existing firstName/lastName when present', () => {
    const result = normalizePersonInfo({ firstName: 'John', lastName: 'Doe', name: 'Johnny Doe' });
    expect(result.firstName).toBe('John');
    expect(result.lastName).toBe('Doe');
  });

  it('passes through data without name field unchanged', () => {
    const input = { firstName: 'Jane', lastName: 'Smith', dateOfBirth: '1985-03-15' };
    const result = normalizePersonInfo(input);
    expect(result).toEqual(input);
  });
});

// ---------------------------------------------------------------------------
// normalizeItemizedFields
// ---------------------------------------------------------------------------

describe('normalizeItemizedFields', () => {
  it('maps charitableNonCash to charitableContributions', () => {
    const result = normalizeItemizedFields({ charitableNonCash: 500 });
    expect(result.charitableContributions).toBe(500);
    expect(result.charitableNonCash).toBeUndefined();
  });

  it('maps propertyTaxes to stateAndLocalTaxes', () => {
    const result = normalizeItemizedFields({ propertyTaxes: 20000 });
    expect(result.stateAndLocalTaxes).toBe(20000);
  });

  it('accumulates multiple aliases into one canonical field', () => {
    const result = normalizeItemizedFields({ charitableNonCash: 500, charitableCash: 1000 });
    expect(result.charitableContributions).toBe(1500);
  });

  it('preserves canonical field names', () => {
    const result = normalizeItemizedFields({
      mortgageInterest: 28000,
      stateAndLocalTaxes: 10000,
      charitableContributions: 500,
    });
    expect(result).toEqual({
      mortgageInterest: 28000,
      stateAndLocalTaxes: 10000,
      charitableContributions: 500,
    });
  });

  it('unwraps { deductions: { itemized: {...} } } nesting', () => {
    const result = normalizeItemizedFields({
      deductions: { itemized: { mortgageInterest: 28000, charitableNonCash: 500 } },
    });
    expect(result.mortgageInterest).toBe(28000);
    expect(result.charitableContributions).toBe(500);
  });

  it('unwraps { itemized: {...} } nesting', () => {
    const result = normalizeItemizedFields({
      itemized: { stateAndLocalTaxes: 10000 },
    });
    expect(result.stateAndLocalTaxes).toBe(10000);
  });

  it('ignores non-numeric values', () => {
    const result = normalizeItemizedFields({
      mortgageInterest: 28000,
      strategy: 'itemized',
      notes: 'test',
    });
    expect(result).toEqual({ mortgageInterest: 28000 });
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — filingStatus normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — filingStatus normalization', () => {
  it('normalizes underscored filing status from model', () => {
    const result = mergeProfileData({}, 'filingStatus', { filingStatus: 'married_filing_jointly' });
    expect(result.filingStatus).toBe('married-filing-jointly');
  });

  it('normalizes title-case filing status', () => {
    const result = mergeProfileData({}, 'filingStatus', { status: 'Head Of Household' });
    expect(result.filingStatus).toBe('head-of-household');
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — taxpayerInfo normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — taxpayerInfo normalization', () => {
  it('extracts primaryTaxpayer and spouse from nested structure', () => {
    const result = mergeProfileData({}, 'taxpayerInfo', {
      primaryTaxpayer: {
        name: 'Yingzhe Li',
        dateOfBirth: '1989-09-01',
        address: { street: '194 Athena Ct', city: 'Mountain View', state: 'CA', zip: '94043' },
      },
      spouse: {
        name: 'Jiaxin Zhang',
        dateOfBirth: '1989-11-18',
        address: { street: '194 Athena Ct', city: 'Mountain View', state: 'CA', zip: '94043' },
      },
    });

    expect(result.taxpayer?.firstName).toBe('Yingzhe');
    expect(result.taxpayer?.lastName).toBe('Li');
    expect(result.taxpayer?.dateOfBirth).toBe('1989-09-01');
    expect(result.taxpayer?.address?.street).toBe('194 Athena Ct');
    expect(result.spouse?.firstName).toBe('Jiaxin');
    expect(result.spouse?.lastName).toBe('Zhang');
  });

  it('handles flat structure with firstName/lastName', () => {
    const result = mergeProfileData({}, 'taxpayerInfo', {
      firstName: 'John',
      lastName: 'Doe',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    });

    expect(result.taxpayer?.firstName).toBe('John');
    expect(result.taxpayer?.lastName).toBe('Doe');
  });

  it('handles flat structure with name field', () => {
    const result = mergeProfileData({}, 'taxpayerInfo', {
      name: 'John Doe',
      dateOfBirth: '1990-01-01',
    });

    expect(result.taxpayer?.firstName).toBe('John');
    expect(result.taxpayer?.lastName).toBe('Doe');
  });

  it('uses "taxpayer" key as nested primary when present', () => {
    const result = mergeProfileData({}, 'taxpayerInfo', {
      taxpayer: { firstName: 'Jane', lastName: 'Smith', dateOfBirth: '1985-05-05' },
    });
    expect(result.taxpayer?.firstName).toBe('Jane');
    expect(result.taxpayer?.lastName).toBe('Smith');
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — Schedule A normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — Schedule A normalization', () => {
  it('normalizes field names in Schedule A data', () => {
    const result = mergeProfileData({}, 'Schedule A', {
      mortgageInterest: 28597.08,
      charitableNonCash: 500,
      propertyTaxes: 20495.10,
    });

    const deductions = result.deductions as any;
    expect(deductions.strategy).toBe('itemized');
    expect(deductions.itemized.mortgageInterest).toBe(28597.08);
    expect(deductions.itemized.charitableContributions).toBe(500);
    expect(deductions.itemized.stateAndLocalTaxes).toBe(20495.10);
  });

  it('unwraps nested { deductions: { itemized: {...} } } from model', () => {
    const result = mergeProfileData({}, 'Schedule A', {
      deductions: {
        itemized: {
          mortgageInterest: 28597.08,
          charitableNonCash: 500,
          stateAndLocalTaxes: 10000,
        },
      },
    });

    const deductions = result.deductions as any;
    expect(deductions.itemized.mortgageInterest).toBe(28597.08);
    expect(deductions.itemized.charitableContributions).toBe(500);
    expect(deductions.itemized.stateAndLocalTaxes).toBe(10000);
  });

  it('merges with existing itemized deductions', () => {
    const profile: Partial<TaxpayerProfile> = {
      deductions: { strategy: 'itemized', itemized: { mortgageInterest: 28000 } },
    };
    const result = mergeProfileData(profile, 'Schedule A', { charitableNonCash: 500 });

    const deductions = result.deductions as any;
    expect(deductions.itemized.mortgageInterest).toBe(28000);
    expect(deductions.itemized.charitableContributions).toBe(500);
  });

  it('handles lowercase "scheduleA" document type', () => {
    const result = mergeProfileData({}, 'scheduleA', { mortgageInterest: 15000 });
    const deductions = result.deductions as any;
    expect(deductions.itemized.mortgageInterest).toBe(15000);
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — deductions normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — deductions normalization', () => {
  it('normalizes itemized field names in deductions', () => {
    const result = mergeProfileData({}, 'deductions', {
      strategy: 'itemized',
      itemized: { charitableNonCash: 500, propertyTaxes: 10000 },
    });

    const deductions = result.deductions as any;
    expect(deductions.itemized.charitableContributions).toBe(500);
    expect(deductions.itemized.stateAndLocalTaxes).toBe(10000);
  });

  it('passes through standard deduction unchanged', () => {
    const result = mergeProfileData({}, 'deductions', { strategy: 'standard' });
    expect(result.deductions).toEqual({ strategy: 'standard' });
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — Form 8606 normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — Form 8606 normalization', () => {
  it('deep-merges nested taxpayer and spouse Form 8606 records', () => {
    const profile: Partial<TaxpayerProfile> = {
      form8606: {
        taxpayer: {
          priorTraditionalIRABasis: 0,
          traditionalToRothConversions: 6997.92,
        },
      },
    };

    const result = mergeProfileData(profile, 'form8606', {
      taxpayer: {
        nondeductibleTraditionalContributions: 7000,
        yearEndTraditionalIRAValue: 0,
      },
      spouse: {
        nondeductibleTraditionalContributions: 7000,
        priorTraditionalIRABasis: 0,
      },
    });

    expect(result.form8606?.taxpayer).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
      yearEndTraditionalIRAValue: 0,
      traditionalToRothConversions: 6997.92,
    });
    expect(result.form8606?.spouse).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
    });
  });

  it('merges flat taxpayer Form 8606 updates with existing taxpayer data', () => {
    const profile: Partial<TaxpayerProfile> = {
      form8606: {
        taxpayer: {
          priorTraditionalIRABasis: 0,
          traditionalIRADistributions: 6997.92,
          traditionalToRothConversions: 6997.92,
        },
      },
    };

    const result = mergeProfileData(profile, 'form8606', {
      nondeductibleTraditionalContributions: 7000,
      yearEndTraditionalIRAValue: 0,
    });

    expect(result.form8606?.taxpayer).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
      yearEndTraditionalIRAValue: 0,
      traditionalIRADistributions: 6997.92,
      traditionalToRothConversions: 6997.92,
    });
  });
});

// ---------------------------------------------------------------------------
// mergeProfileData — 1040-ES normalization
// ---------------------------------------------------------------------------

describe('mergeProfileData — 1040-ES normalization', () => {
  it('handles nested estimatedPayments object', () => {
    const result = mergeProfileData({}, '1040-ES', { estimatedPayments: { q2: 29000 } });
    expect((result.estimatedPayments as any)?.q2).toBe(29000);
  });

  it('merges nested estimatedPayments with existing', () => {
    const profile: Partial<TaxpayerProfile> = {
      estimatedPayments: { q1: 10000 } as any,
    };
    const result = mergeProfileData(profile, '1040-ES', { estimatedPayments: { q2: 29000 } });
    expect((result.estimatedPayments as any)?.q1).toBe(10000);
    expect((result.estimatedPayments as any)?.q2).toBe(29000);
  });
});
