import { describe, it, expect } from 'vitest';
import {
  type FilingFormStatus,
  DEFAULT_TAX_SITUATIONS,
  createInitialConversationPhase,
  createInitialFilingStatus,
  createInitialWorkflowStatus,
  isComplete,
  mergeProfiles,
} from '../../src/agent/state.js';
import type { TaxpayerProfile, Income } from '../../src/models/taxpayer-profile.js';

describe('TaxSituation', () => {
  it('DEFAULT_TAX_SITUATIONS has all situations unselected', () => {
    for (const s of DEFAULT_TAX_SITUATIONS) {
      expect(s.selected).toBe(false);
      expect(s.id).toBeTruthy();
      expect(s.label).toBeTruthy();
    }
  });

  it('includes the implemented-only situation IDs', () => {
    const ids = DEFAULT_TAX_SITUATIONS.map(s => s.id);
    expect(ids).toContain('mortgage');
    expect(ids).toContain('donations');
    expect(ids).toContain('salt');
    expect(ids).toContain('medical');
    expect(ids).toContain('student_loan');
    expect(ids).toContain('educator');
    expect(ids).toContain('hsa');
    expect(ids).toContain('ira_401k');
    expect(ids).toContain('estimated_payments');
    expect(ids).toContain('child_care');
    expect(ids).toContain('home_office');
    expect(ids).toContain('capital_gains');
    expect(ids).toContain('section1256');
    expect(ids).toContain('digital_assets');
    expect(ids).toContain('depreciation');
    expect(ids).toContain('se_health_insurance');
    expect(ids).toContain('education');
    expect(ids).toContain('rental');
    expect(ids).toContain('farm');
    expect(ids).toContain('household_employee');
    expect(ids).toContain('schedule1a');
    expect(ids).not.toContain('marketplace_insurance');
  });
});

describe('FilingFormStatus', () => {
  it('createInitialFilingStatus returns 0% completion', () => {
    const status = createInitialFilingStatus();
    expect(status.completionPct).toBe(0);
    expect(status.validationErrors).toEqual([]);
  });
});

describe('WorkflowStatus', () => {
  it('createInitialWorkflowStatus starts with approval flow disabled', () => {
    expect(createInitialWorkflowStatus()).toEqual({
      finalSummaryShown: false,
      awaitingPdfFillApproval: false,
      pdfFillApproved: false,
    });
  });
});

describe('ConversationPhase', () => {
  it('starts in intake phase', () => {
    expect(createInitialConversationPhase()).toBe('intake');
  });
});

describe('isComplete', () => {
  it('returns false when completionPct < 100', () => {
    const status = createInitialFilingStatus();
    expect(isComplete(status, false)).toBe(false);
  });

  it('returns false when there are validation errors', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: ['error'] };
    expect(isComplete(status, false)).toBe(false);
  });

  it('returns false when PDF has not been filled', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    expect(isComplete(status, false)).toBe(false);
  });

  it('returns true when all criteria are met', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 100, validationErrors: [] };
    expect(isComplete(status, true)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// mergeProfiles — deep-merge reducer for taxpayerProfile
// ---------------------------------------------------------------------------

function emptyIncome(): Income {
  return { wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] };
}

const w2a = {
  employer: { name: 'Employer A', ein: '11-1111111', address: '1 Main St' },
  employee: { name: 'Alice', address: '2 Elm St' },
  wages: 100_000, federalWithheld: 20_000,
  socialSecurityWages: 100_000, socialSecurityTax: 6200,
  medicareWages: 100_000, medicareTax: 1450,
  stateWages: 100_000, stateWithheld: 5000,
} as Income['wages'][number];

const w2b = {
  employer: { name: 'Employer B', ein: '22-2222222', address: '3 Oak Ave' },
  employee: { name: 'Alice', address: '2 Elm St' },
  wages: 50_000, federalWithheld: 10_000,
  socialSecurityWages: 50_000, socialSecurityTax: 3100,
  medicareWages: 50_000, medicareTax: 725,
  stateWages: 50_000, stateWithheld: 2500,
} as Income['wages'][number];

describe('mergeProfiles', () => {
  it('shallow-merges top-level keys when there is no income conflict', () => {
    const prev: Partial<TaxpayerProfile> = { filingStatus: 'single' };
    const next: Partial<TaxpayerProfile> = { taxYear: 2025 };
    const result = mergeProfiles(prev, next);
    expect(result.filingStatus).toBe('single');
    expect(result.taxYear).toBe(2025);
  });

  it('keeps prev income when next has no income', () => {
    const prev: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2a] } };
    const next: Partial<TaxpayerProfile> = { filingStatus: 'single' };
    const result = mergeProfiles(prev, next);
    expect(result.income!.wages).toEqual([w2a]);
  });

  it('keeps next income when prev has no income', () => {
    const prev: Partial<TaxpayerProfile> = { filingStatus: 'single' };
    const next: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2b] } };
    const result = mergeProfiles(prev, next);
    expect(result.income!.wages).toEqual([w2b]);
  });

  it('concatenates wages from parallel addW2 calls', () => {
    // Simulates two parallel tool calls that each read the same base state
    // (empty wages) and each append one W-2.
    const prev: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2a] } };
    const next: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2b] } };
    const result = mergeProfiles(prev, next);
    expect(result.income!.wages).toHaveLength(2);
    expect(result.income!.wages).toContain(w2a);
    expect(result.income!.wages).toContain(w2b);
  });

  it('deduplicates when both sides share the same base entries', () => {
    // Both tool calls started from a state that already had w2a, and one
    // appended w2b while the other didn't change wages.
    const prev: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2a, w2b] } };
    const next: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), wages: [w2a] } };
    const result = mergeProfiles(prev, next);
    expect(result.income!.wages).toHaveLength(2);
    expect(result.income!.wages).toEqual([w2a, w2b]);
  });

  it('concatenates interest arrays from parallel 1099-INT calls', () => {
    const int1 = { payerName: 'Bank A', interestIncome: 100 } as Income['interest'][number];
    const int2 = { payerName: 'Bank B', interestIncome: 200 } as Income['interest'][number];
    const prev: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), interest: [int1] } };
    const next: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), interest: [int2] } };
    const result = mergeProfiles(prev, next);
    expect(result.income!.interest).toHaveLength(2);
    expect(result.income!.interest).toContain(int1);
    expect(result.income!.interest).toContain(int2);
  });

  it('concatenates optional income arrays (iraDistributions)', () => {
    const dist1 = { payerName: 'IRA Co', grossDistribution: 5000, taxableAmount: 5000, isIRA: true } as NonNullable<Income['iraDistributions']>[number];
    const dist2 = { payerName: 'IRA Inc', grossDistribution: 3000, taxableAmount: 3000, isIRA: true } as NonNullable<Income['iraDistributions']>[number];
    const prev: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), iraDistributions: [dist1] } };
    const next: Partial<TaxpayerProfile> = { income: { ...emptyIncome(), iraDistributions: [dist2] } };
    const result = mergeProfiles(prev, next);
    expect(result.income!.iraDistributions).toHaveLength(2);
    expect(result.income!.iraDistributions).toContain(dist1);
    expect(result.income!.iraDistributions).toContain(dist2);
  });

  it('preserves non-income fields through merge', () => {
    const prev: Partial<TaxpayerProfile> = {
      filingStatus: 'single',
      income: { ...emptyIncome(), wages: [w2a] },
    };
    const next: Partial<TaxpayerProfile> = {
      taxYear: 2025,
      income: { ...emptyIncome(), wages: [w2b] },
    };
    const result = mergeProfiles(prev, next);
    expect(result.filingStatus).toBe('single');
    expect(result.taxYear).toBe(2025);
    expect(result.income!.wages).toHaveLength(2);
  });

  it('deep-merges taxpayer info without dropping sibling fields', () => {
    const prev: Partial<TaxpayerProfile> = {
      taxpayer: {
        firstName: 'Jiaxin',
        lastName: 'Zhang',
        dateOfBirth: '1989-11-18',
        address: { street: '194 Athena Ct', city: 'Mountain View', state: 'CA', zip: '94043' },
        isOver65: false,
      },
    };
    const next: Partial<TaxpayerProfile> = {
      taxpayer: {
        firstName: 'Jiaxin',
        lastName: 'Zhang',
        dateOfBirth: '1989-11-18',
        address: { street: '194 Athena Court', city: 'Mountain View', state: 'CA', zip: '94043' },
        isBlind: false,
      },
    };

    const result = mergeProfiles(prev, next);
    expect(result.taxpayer).toEqual({
      firstName: 'Jiaxin',
      lastName: 'Zhang',
      dateOfBirth: '1989-11-18',
      address: { street: '194 Athena Court', city: 'Mountain View', state: 'CA', zip: '94043' },
      isOver65: false,
      isBlind: false,
    });
  });

  it('merges estimated payment quarters without overwriting earlier entries', () => {
    const prev: Partial<TaxpayerProfile> = {
      estimatedPayments: { q1: 29000, q2: 29000, priorYearTax: 12000 },
    };
    const next: Partial<TaxpayerProfile> = {
      estimatedPayments: { q3: 38000, priorYearOverpayment: 1500, priorYearAGI: 165000 },
    };

    const result = mergeProfiles(prev, next);
    expect(result.estimatedPayments).toEqual({
      q1: 29000,
      q2: 29000,
      q3: 38000,
      priorYearOverpayment: 1500,
      priorYearTax: 12000,
      priorYearAGI: 165000,
    });
  });

  it('merges taxpayer and spouse Form 8606 data without overwriting the other person', () => {
    const prev: Partial<TaxpayerProfile> = {
      form8606: { taxpayer: { nondeductibleTraditionalContributions: 7000 } },
    };
    const next: Partial<TaxpayerProfile> = {
      form8606: { spouse: { nondeductibleTraditionalContributions: 5000 } },
    };
    const result = mergeProfiles(prev, next);
    expect(result.form8606?.taxpayer?.nondeductibleTraditionalContributions).toBe(7000);
    expect(result.form8606?.spouse?.nondeductibleTraditionalContributions).toBe(5000);
  });

  it('deep-merges parallel Form 8606 updates that each started from the same stale base state', () => {
    const prev: Partial<TaxpayerProfile> = {
      form8606: {
        taxpayer: {
          nondeductibleTraditionalContributions: 7000,
          priorTraditionalIRABasis: 0,
          yearEndTraditionalIRAValue: 0,
          traditionalIRADistributions: 6997.92,
          traditionalToRothConversions: 6997.92,
        },
        spouse: {
          priorTraditionalIRABasis: 0,
          traditionalIRADistributions: 7000,
          traditionalToRothConversions: 7000,
        },
      },
    };
    const next: Partial<TaxpayerProfile> = {
      form8606: {
        taxpayer: {
          priorTraditionalIRABasis: 0,
          traditionalIRADistributions: 6997.92,
          traditionalToRothConversions: 6997.92,
        },
        spouse: {
          nondeductibleTraditionalContributions: 7000,
          priorTraditionalIRABasis: 0,
          yearEndTraditionalIRAValue: 0,
          traditionalIRADistributions: 7000,
          traditionalToRothConversions: 7000,
        },
      },
    };

    const result = mergeProfiles(prev, next);

    expect(result.form8606?.taxpayer).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
      yearEndTraditionalIRAValue: 0,
      traditionalIRADistributions: 6997.92,
      traditionalToRothConversions: 6997.92,
    });
    expect(result.form8606?.spouse).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
      yearEndTraditionalIRAValue: 0,
      traditionalIRADistributions: 7000,
      traditionalToRothConversions: 7000,
    });
  });

  it('merges adjustments without overwriting sibling fields', () => {
    const prev: Partial<TaxpayerProfile> = {
      adjustments: { educatorExpenses: 250 },
    };
    const next: Partial<TaxpayerProfile> = {
      adjustments: { studentLoanInterest: 1800 },
    };
    const result = mergeProfiles(prev, next);
    expect(result.adjustments).toEqual({
      educatorExpenses: 250,
      studentLoanInterest: 1800,
    });
  });

  it('merges itemized deduction fields without dropping earlier entries', () => {
    const prev: Partial<TaxpayerProfile> = {
      deductions: {
        strategy: 'itemized',
        itemized: {
          mortgageInterest: 28597.08,
          charitableContributions: 500,
        },
      },
    };
    const next: Partial<TaxpayerProfile> = {
      deductions: {
        strategy: 'itemized',
        itemized: {
          stateIncomeTax: 158642.67,
          realEstateTaxes: 20495.1,
          stateAndLocalTaxes: 40000,
        },
      },
    };
    const result = mergeProfiles(prev, next);
    expect(result.deductions).toEqual({
      strategy: 'itemized',
      itemized: {
        mortgageInterest: 28597.08,
        charitableContributions: 500,
        stateIncomeTax: 158642.67,
        realEstateTaxes: 20495.1,
        stateAndLocalTaxes: 40000,
      },
    });
  });
});
