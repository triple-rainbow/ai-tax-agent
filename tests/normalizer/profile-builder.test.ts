import { describe, it, expect } from 'vitest';
import { buildInitialProfile } from '../../src/normalizer/profile-builder.js';

describe('buildInitialProfile', () => {
  it('merges two W-2s into the income.wages array', () => {
    const parsedDocs = [
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 50000, federalWithheld: 7000 } },
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 25000, federalWithheld: 3000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.income.wages).toHaveLength(2);
    expect(profile.taxpayer?.firstName).toBe('Jane');
  });

  it('identifies missing fields that need user input', () => {
    const parsedDocs = [
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 50000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.missingFields).toContain('filingStatus');
    // SSN, address, and dateOfBirth are no longer tracked as missing fields
    expect(profile.missingFields).not.toContain('taxpayer.ssn');
    expect(profile.missingFields).not.toContain('taxpayer.address');
    expect(profile.missingFields).not.toContain('taxpayer.dateOfBirth');
  });

  it('handles 1099-INT documents', () => {
    const parsedDocs = [
      { documentType: '1099-INT', data: { payerName: 'Big Bank', interestIncome: 500 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.income.interest).toHaveLength(1);
    expect(profile.income.interest[0].interestIncome).toBe(500);
  });

  it('handles 1099-DIV documents', () => {
    const parsedDocs = [
      { documentType: '1099-DIV', data: { payerName: 'Vanguard', ordinaryDividends: 1200, qualifiedDividends: 800 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.income.dividends).toHaveLength(1);
    expect(profile.income.dividends[0].ordinaryDividends).toBe(1200);
  });

  it('handles 1099-NEC self-employment documents', () => {
    const parsedDocs = [
      { documentType: '1099-NEC', data: { payerName: 'Client Co', nonemployeeCompensation: 10000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.income.selfEmployment).toHaveLength(1);
  });

  it('extracts taxpayer info from W-2 with name string (not firstName/lastName)', () => {
    const parsedDocs = [
      {
        documentType: 'W-2',
        data: {
          employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' },
          employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main St' },
          wages: 50000,
          federalWithheld: 7000,
          socialSecurityWages: 50000,
          socialSecurityTax: 3100,
          medicareWages: 50000,
          medicareTax: 725,
        },
      },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.taxpayer?.firstName).toBe('Jane');
    expect(profile.taxpayer?.lastName).toBe('Doe');
    // SSN is no longer extracted from documents — it always comes from user input
    expect(profile.taxpayer?.ssn).toBeUndefined();
  });

  it('sets taxYear to current year', () => {
    const parsedDocs = [
      { documentType: 'W-2', data: { employee: { name: 'Jane Doe', ssn: '123-45-6789' }, wages: 50000, federalWithheld: 7000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.taxYear).toBe(2025);
  });
});
