import { describe, it, expect, vi, beforeEach } from 'vitest';

// vi.hoisted ensures this runs before the hoisted vi.mock call
const { mockGetCurrentTaskInput } = vi.hoisted(() => ({
  mockGetCurrentTaskInput: vi.fn(),
}));

vi.mock('@langchain/langgraph', async () => {
  const actual = await vi.importActual('@langchain/langgraph');
  return {
    ...actual,
    getCurrentTaskInput: mockGetCurrentTaskInput,
  };
});

import { Command } from '@langchain/langgraph';

import {
  addW2Tool,
  add1099INTTool,
  add1099DIVTool,
  add1099NECTool,
  add1099BTool,
  add1099RTool,
  addSSA1099Tool,
  setFilingStatusTool,
  setTaxpayerInfoTool,
  setDependentsTool,
  setStandardDeductionTool,
  setItemizedDeductionsTool,
  setEstimatedPaymentsTool,
  addForm8606DataTool,
  addMiscDataTool,
} from '../../src/tools/profile-tools.js';

const fakeConfig = { toolCall: { id: 'test-call-id' } } as any;

const makeW2 = (overrides: Record<string, any> = {}) => ({
  employer: { name: 'Acme Corp', ein: '12-3456789', address: '123 Main St' },
  employee: { name: 'John Doe', address: '456 Oak Ave' },
  wages: 50000,
  federalWithheld: 5000,
  socialSecurityWages: 50000,
  socialSecurityTax: 3100,
  medicareWages: 50000,
  medicareTax: 725,
  ...overrides,
});

const makeAddress = () => ({
  street: '123 Main St',
  city: 'Anytown',
  state: 'CA',
  zip: '90210',
});

const makePerson = (overrides: Record<string, any> = {}) => ({
  firstName: 'John',
  lastName: 'Doe',
  dateOfBirth: '1990-01-01',
  address: makeAddress(),
  ...overrides,
});

function extractCommand(result: any): { taxpayerProfile: any; message: string } {
  // Command stores updates in its update property
  const update = result.update ?? result._update;
  return {
    taxpayerProfile: update?.taxpayerProfile,
    message: update?.messages?.[0]?.content ?? '',
  };
}

beforeEach(() => {
  mockGetCurrentTaskInput.mockReturnValue({ taxpayerProfile: {} });
});

// ---------------------------------------------------------------------------
// addW2
// ---------------------------------------------------------------------------

describe('addW2Tool', () => {
  it('adds W-2 to empty profile', async () => {
    const w2 = makeW2();
    const result = await addW2Tool.invoke({ data: w2 }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.income.wages).toHaveLength(1);
    expect(taxpayerProfile.income.wages[0].wages).toBe(50000);
    expect(message).toContain('Acme Corp');
  });

  it('appends second W-2', async () => {
    mockGetCurrentTaskInput.mockReturnValue({
      taxpayerProfile: {
        income: {
          wages: [makeW2({ employer: { name: 'First', ein: '1', address: '' } })],
          interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
        },
      },
    });
    const result = await addW2Tool.invoke({ data: makeW2() }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.income.wages).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// add1099INT
// ---------------------------------------------------------------------------

describe('add1099INTTool', () => {
  it('adds 1099-INT to profile', async () => {
    const result = await add1099INTTool.invoke({
      data: { payerName: 'Chase Bank', interestIncome: 500 },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.income.interest).toHaveLength(1);
    expect(taxpayerProfile.income.interest[0].interestIncome).toBe(500);
    expect(message).toContain('Chase Bank');
  });
});

// ---------------------------------------------------------------------------
// add1099DIV
// ---------------------------------------------------------------------------

describe('add1099DIVTool', () => {
  it('adds 1099-DIV to profile', async () => {
    const result = await add1099DIVTool.invoke({
      data: { payerName: 'Vanguard', ordinaryDividends: 1200 },
    }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.income.dividends).toHaveLength(1);
    expect(taxpayerProfile.income.dividends[0].ordinaryDividends).toBe(1200);
  });
});

// ---------------------------------------------------------------------------
// add1099NEC
// ---------------------------------------------------------------------------

describe('add1099NECTool', () => {
  it('adds 1099-NEC to profile', async () => {
    const result = await add1099NECTool.invoke({
      data: { payerName: 'Client Inc', nonemployeeCompensation: 10000 },
    }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.income.selfEmployment).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// add1099R
// ---------------------------------------------------------------------------

describe('add1099RTool', () => {
  it('adds IRA distribution', async () => {
    const result = await add1099RTool.invoke({
      data: { payerName: 'Fidelity', grossDistribution: 5000, isIRA: true },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.income.iraDistributions).toHaveLength(1);
    expect(message).toContain('IRA distribution');
  });

  it('adds pension distribution', async () => {
    const result = await add1099RTool.invoke({
      data: { payerName: 'Pension Fund', grossDistribution: 3000, isIRA: false },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.income.pensionAnnuities).toHaveLength(1);
    expect(message).toContain('pension/annuity');
  });
});

// ---------------------------------------------------------------------------
// setFilingStatus
// ---------------------------------------------------------------------------

describe('setFilingStatusTool', () => {
  it('sets filing status', async () => {
    const result = await setFilingStatusTool.invoke({
      filingStatus: 'married-filing-jointly',
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.filingStatus).toBe('married-filing-jointly');
    expect(message).toContain('married-filing-jointly');
  });
});

// ---------------------------------------------------------------------------
// setTaxpayerInfo
// ---------------------------------------------------------------------------

describe('setTaxpayerInfoTool', () => {
  it('sets taxpayer and spouse', async () => {
    const result = await setTaxpayerInfoTool.invoke({
      taxpayer: makePerson(),
      spouse: makePerson({ firstName: 'Jane', lastName: 'Doe' }),
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.taxpayer.firstName).toBe('John');
    expect(taxpayerProfile.spouse.firstName).toBe('Jane');
    expect(message).toContain('John');
    expect(message).toContain('Jane');
  });

  it('sets taxpayer without spouse', async () => {
    const result = await setTaxpayerInfoTool.invoke({
      taxpayer: makePerson(),
    }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.taxpayer.firstName).toBe('John');
    expect(taxpayerProfile.spouse).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// setDependents
// ---------------------------------------------------------------------------

describe('setDependentsTool', () => {
  it('sets dependents', async () => {
    const result = await setDependentsTool.invoke({
      dependents: [
        { firstName: 'Billy', lastName: 'Doe', dateOfBirth: '2015-06-01', relationship: 'child' },
      ],
    }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.dependents).toHaveLength(1);
    expect(taxpayerProfile.dependents[0].firstName).toBe('Billy');
  });
});

// ---------------------------------------------------------------------------
// setStandardDeduction
// ---------------------------------------------------------------------------

describe('setStandardDeductionTool', () => {
  it('sets standard deduction', async () => {
    const result = await setStandardDeductionTool.invoke({}, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.deductions).toEqual({ strategy: 'standard' });
    expect(message).toContain('standard');
  });
});

// ---------------------------------------------------------------------------
// setItemizedDeductions
// ---------------------------------------------------------------------------

describe('setItemizedDeductionsTool', () => {
  it('sets itemized deductions with canonical field names', async () => {
    const result = await setItemizedDeductionsTool.invoke({
      itemized: {
        mortgageInterest: 28000,
        stateAndLocalTaxes: 10000,
        charitableContributions: 500,
      },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.deductions.strategy).toBe('itemized');
    expect(taxpayerProfile.deductions.itemized.mortgageInterest).toBe(28000);
    expect(taxpayerProfile.deductions.itemized.stateAndLocalTaxes).toBe(10000);
    expect(taxpayerProfile.deductions.itemized.charitableContributions).toBe(500);
    expect(message).toContain('mortgage');
    expect(message).toContain('SALT');
    expect(message).toContain('charity');
  });

  it('merges new itemized deduction fields with previously saved ones', async () => {
    mockGetCurrentTaskInput.mockReturnValue({
      taxpayerProfile: {
        deductions: {
          strategy: 'itemized',
          itemized: {
            mortgages: [{
              lenderName: 'PNC bank',
              mortgageInterestReceived: 28597.08,
              outstandingPrincipal: 1006898.09,
              originationDate: '2017-11-01',
            }],
            mortgageInterest: 28597.08,
            charitableCash: 0,
            charitableNonCash: 500,
            charitableCarryover: 0,
            charitableContributions: 500,
          },
        },
      },
    });

    const result = await setItemizedDeductionsTool.invoke({
      itemized: {
        stateIncomeTax: 158642.67,
        realEstateTaxes: 20495.1,
        personalPropertyTax: 0,
        stateAndLocalTaxes: 40000,
      },
    }, fakeConfig);

    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.deductions.itemized.mortgageInterest).toBe(28597.08);
    expect(taxpayerProfile.deductions.itemized.charitableContributions).toBe(500);
    expect(taxpayerProfile.deductions.itemized.stateIncomeTax).toBe(158642.67);
    expect(taxpayerProfile.deductions.itemized.realEstateTaxes).toBe(20495.1);
  });
});

// ---------------------------------------------------------------------------
// setEstimatedPayments
// ---------------------------------------------------------------------------

describe('setEstimatedPaymentsTool', () => {
  it('sets estimated payments', async () => {
    const result = await setEstimatedPaymentsTool.invoke({
      estimatedPayments: { q1: 5000, q2: 5000, q3: 5000, q4: 5000 },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.estimatedPayments.q1).toBe(5000);
    expect(taxpayerProfile.estimatedPayments.q4).toBe(5000);
    expect(message).toContain('20,000');
  });

  it('stores prior-year safe-harbor details for Form 2210', async () => {
    const result = await setEstimatedPaymentsTool.invoke({
      estimatedPayments: {
        q1: 5000,
        priorYearTax: 12000,
        priorYearAGI: 175000,
        priorYearReturnWasFullYear: true,
      },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.estimatedPayments.priorYearTax).toBe(12000);
    expect(taxpayerProfile.estimatedPayments.priorYearAGI).toBe(175000);
    expect(taxpayerProfile.estimatedPayments.priorYearReturnWasFullYear).toBe(true);
    expect(message).toContain('prior-year tax');
    expect(message).toContain('prior-year AGI');
  });
});

// ---------------------------------------------------------------------------
// addMiscData
// ---------------------------------------------------------------------------

describe('addMiscDataTool', () => {
  it('adds misc data under given key', async () => {
    const result = await addMiscDataTool.invoke({
      key: 'educationExpenses',
      data: [{ studentName: 'Billy', institution: 'State U', qualifiedExpenses: 8000 }],
    }, fakeConfig);
    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.educationExpenses).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// addForm8606Data
// ---------------------------------------------------------------------------

describe('addForm8606DataTool', () => {
  it('stores form 8606 data on the profile', async () => {
    const result = await addForm8606DataTool.invoke({
      person: 'spouse',
      data: {
        nondeductibleTraditionalContributions: 7000,
        priorTraditionalIRABasis: 6500,
        traditionalToRothConversions: 7000,
      },
    }, fakeConfig);
    const { taxpayerProfile, message } = extractCommand(result);
    expect(taxpayerProfile.form8606.spouse.nondeductibleTraditionalContributions).toBe(7000);
    expect(taxpayerProfile.form8606.spouse.priorTraditionalIRABasis).toBe(6500);
    expect(message).toContain('Form 8606');
    expect(message).toContain('spouse');
  });

  it('merges new data into the existing person-specific Form 8606 record', async () => {
    mockGetCurrentTaskInput.mockReturnValue({
      taxpayerProfile: {
        form8606: {
          taxpayer: {
            priorTraditionalIRABasis: 0,
            traditionalIRADistributions: 6997.92,
            traditionalToRothConversions: 6997.92,
          },
        },
      },
    });

    const result = await addForm8606DataTool.invoke({
      person: 'taxpayer',
      data: {
        nondeductibleTraditionalContributions: 7000,
        yearEndTraditionalIRAValue: 0,
      },
    }, fakeConfig);

    const { taxpayerProfile } = extractCommand(result);
    expect(taxpayerProfile.form8606.taxpayer).toEqual({
      nondeductibleTraditionalContributions: 7000,
      priorTraditionalIRABasis: 0,
      yearEndTraditionalIRAValue: 0,
      traditionalIRADistributions: 6997.92,
      traditionalToRothConversions: 6997.92,
    });
  });
});

// ---------------------------------------------------------------------------
// Command structure
// ---------------------------------------------------------------------------

describe('Command return structure', () => {
  it('all tools return Command instances', async () => {
    const result = await setFilingStatusTool.invoke({ filingStatus: 'single' }, fakeConfig);
    expect(result).toBeInstanceOf(Command);
  });

  it('Command includes tool_call_id in messages', async () => {
    const result = await setFilingStatusTool.invoke({ filingStatus: 'single' }, fakeConfig);
    const update = (result as any).update ?? (result as any)._update;
    const toolMessage = update.messages[0];
    expect(toolMessage.role).toBe('tool');
    expect(toolMessage.tool_call_id).toBe('test-call-id');
  });
});
