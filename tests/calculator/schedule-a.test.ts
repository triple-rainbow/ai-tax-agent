import { describe, it, expect } from 'vitest';
import { calculateScheduleA } from '../../src/calculator/schedule-a.js';
import type { TaxpayerProfile } from '../../src/models/taxpayer-profile.js';
import type { Mortgage1098Data } from '../../src/models/tax-documents.js';

function buildItemizedProfile(mortgages: Mortgage1098Data[]): TaxpayerProfile {
  return {
    taxYear: 2025,
    filingStatus: 'married-filing-jointly',
    taxpayer: {
      firstName: 'Test',
      lastName: 'Taxpayer',
      dateOfBirth: '1985-01-01',
      address: {
        street: '123 Main St',
        city: 'San Jose',
        state: 'CA',
        zip: '95112',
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
    deductions: {
      strategy: 'itemized',
      itemized: {
        mortgages,
      },
    },
  };
}

function getLineValue(profile: TaxpayerProfile, line: string): number | undefined {
  return calculateScheduleA(profile, 0).lineItems.find(item => item.line === line)?.value;
}

describe('calculateScheduleA mortgage interest', () => {
  it('keeps a pre-December 16, 2017 acquisition bucket for a later refinance when prior-loan metadata is provided', () => {
    const profile = buildItemizedProfile([
      {
        lenderName: 'PNC',
        mortgageInterestReceived: 30000,
        outstandingPrincipal: 900000,
        originationDate: '2020-09-23',
        isRefinance: true,
        refinancedFromOriginationDate: '2017-11-07',
        refinancedFromOutstandingPrincipal: 950000,
      },
    ]);

    expect(getLineValue(profile, 'scheduleA.line8a')).toBe(30000);
    expect(getLineValue(profile, 'scheduleA.line8a.note')).toBeUndefined();
  });

  it('limits a cash-out refinance to the carried-over pre-2017 balance when excess proceeds were not used to improve the home', () => {
    const profile = buildItemizedProfile([
      {
        lenderName: 'PNC',
        mortgageInterestReceived: 42000,
        outstandingPrincipal: 1050000,
        originationDate: '2020-09-23',
        isRefinance: true,
        refinancedFromOriginationDate: '2017-11-07',
        refinancedFromOutstandingPrincipal: 980000,
        loanProceedsUsedToBuyBuildImprove: false,
      },
    ]);

    expect(getLineValue(profile, 'scheduleA.line8a')).toBe(39200);
    expect(getLineValue(profile, 'scheduleA.line8a.note')).toBe(2800);
  });
});
