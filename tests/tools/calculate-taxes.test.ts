import { describe, it, expect } from 'vitest';
import { runCalculation, buildFilingStatus, normalizeProfile } from '../../src/tools/calculate-taxes.js';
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

  it('tracks wages as Form 1040 line 1a in filing status', () => {
    const result = runCalculation(minimalProfile);
    const status = buildFilingStatus(result);
    const wagesLine = status.form1040.find(l => l.line === '1040.line1a');

    expect(wagesLine).toEqual({
      line: '1040.line1a',
      label: 'Wages, salaries, tips',
      status: 'filled',
      value: 75000,
    });
    expect(status.form1040.find(l => l.line === '1040.line1')).toBeUndefined();
  });
});

describe('normalizeProfile', () => {
  it('handles LLM-style ad-hoc profile with w2s and string filing status', () => {
    const llmProfile = {
      taxpayerInfo: {
        primaryTaxpayer: { name: 'John Doe', dateOfBirth: '1990-01-01' },
        spouse: { name: 'Jane Doe', dateOfBirth: '1991-05-15' },
      },
      dependents: [{ name: 'Kid Doe', dateOfBirth: '2020-10-20', relationship: 'daughter' }],
      filingStatus: 'Married Filing Jointly',
      w2s: [{
        employer: { name: 'Acme', ein: '12-3456789', address: '123 Main' },
        employee: { name: 'John Doe', address: '456 Oak' },
        wages: 100000, federalWithheld: 20000,
        socialSecurityWages: 100000, socialSecurityTax: 6200,
        medicareWages: 100000, medicareTax: 1450,
      }],
      estimatedTaxPayments: [
        { taxYear: 2025, quarter: 1, paymentAmount: 5000 },
        { taxYear: 2025, quarter: 2, paymentAmount: 5000 },
      ],
    };

    const profile = normalizeProfile(llmProfile);

    expect(profile.filingStatus).toBe('married-filing-jointly');
    expect(profile.income.wages).toHaveLength(1);
    expect(profile.income.wages[0].wages).toBe(100000);
    expect(profile.income.interest).toEqual([]);
    expect(profile.income.dividends).toEqual([]);
    expect(profile.taxpayer.firstName).toBe('John');
    expect(profile.taxpayer.lastName).toBe('Doe');
    expect(profile.spouse?.firstName).toBe('Jane');
    expect(profile.dependents).toHaveLength(1);
    expect(profile.dependents[0].firstName).toBe('Kid');
    expect(profile.estimatedPayments?.q1).toBe(5000);
    expect(profile.estimatedPayments?.q2).toBe(5000);
  });

  it('preserves Form 8606 data during normalization', () => {
    const profile = normalizeProfile({
      filingStatus: 'single',
      form8606: {
        nondeductibleTraditionalContributions: 7000,
        priorTraditionalIRABasis: 12000,
      },
    });

    expect(profile.form8606?.taxpayer?.nondeductibleTraditionalContributions).toBe(7000);
    expect(profile.form8606?.taxpayer?.priorTraditionalIRABasis).toBe(12000);
  });

  it('does not crash when income is completely missing', () => {
    const profile = normalizeProfile({ filingStatus: 'single' });

    expect(profile.income.wages).toEqual([]);
    expect(profile.income.interest).toEqual([]);
    expect(profile.income.dividends).toEqual([]);
    expect(profile.income.selfEmployment).toEqual([]);
    expect(profile.income.capitalGains).toEqual([]);
    expect(profile.income.otherIncome).toEqual([]);
  });

  it('runs the full calculator on LLM-style input without crashing', () => {
    const llmProfile = {
      filingStatus: 'Married Filing Jointly',
      taxpayerInfo: { primaryTaxpayer: { name: 'A B', dateOfBirth: '1989-01-01' } },
      dependents: [],
      w2s: [{
        employer: { name: 'Corp', ein: '11-1111111', address: '1 St' },
        employee: { name: 'A B', address: '2 St' },
        wages: 200000, federalWithheld: 40000,
        socialSecurityWages: 176100, socialSecurityTax: 10918,
        medicareWages: 200000, medicareTax: 2900,
      }],
    };

    const profile = normalizeProfile(llmProfile);
    const result = runCalculation(profile);
    expect(result.forms.some(f => f.formId === '1040')).toBe(true);
    expect(result.totalTax).toBeGreaterThan(0);
  });
});
