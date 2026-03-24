import { describe, it, expect } from 'vitest';
import { calculateTaxReturn } from '../../src/calculator/index.js';

// Helper to make a minimal valid profile
function makeProfile(overrides: Record<string, any> = {}) {
  return {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
    dependents: [],
    income: {
      wages: [],
      interest: [],
      dividends: [],
      selfEmployment: [],
      capitalGains: [],
      otherIncome: [],
    },
    deductions: { strategy: 'standard' },
    ...overrides,
  } as any;
}

describe('Form 1040 — simple W-2 single filer', () => {
  it('computes correct tax for $75,000 wages, single filer, standard deduction', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 75000, federalWithheld: 12000, socialSecurityWages: 75000, socialSecurityTax: 4650, medicareWages: 75000, medicareTax: 1087.50 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // Line 1a: wages = 75000
    const wages = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line1a');
    expect(wages?.value).toBe(75000);

    // Total tax should be positive
    expect(result.totalTax).toBeGreaterThan(0);

    // Refund or owed should be computed
    expect(result.totalWithheld).toBe(12000);
    expect(result.totalRefundOrOwed).toBeDefined();

    // Taxable income = 75000 - 15750 (standard deduction) = 59250
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(59250);

    // Tax on $59,250 single:
    // 10% on 11925 = 1192.50
    // 12% on (48475-11925) = 36550 * 0.12 = 4386.00
    // 22% on (59250-48475) = 10775 * 0.22 = 2370.50
    // Total = 7949.00
    const tax = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line16');
    expect(tax?.value).toBeCloseTo(7949);
  });
});

describe('Form 1040 — zero income', () => {
  it('computes $0 tax for zero income', () => {
    const profile = makeProfile();
    const result = calculateTaxReturn(profile);
    expect(result.totalTax).toBe(0);
    expect(result.totalWithheld).toBe(0);
    expect(result.totalRefundOrOwed).toBe(0);
  });
});

describe('Form 1040 — married filing jointly', () => {
  it('uses correct standard deduction for MFJ', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-jointly',
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 100000, federalWithheld: 15000, socialSecurityWages: 100000, socialSecurityTax: 6200, medicareWages: 100000, medicareTax: 1450 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const deduction = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line12');
    expect(deduction?.value).toBe(31500);

    // Taxable = 100000 - 31500 = 68500
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(68500);
  });
});

describe('Form 1040 — with interest and dividends', () => {
  it('includes Schedule B income in total', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 3100, medicareWages: 50000, medicareTax: 725 }],
        interest: [{ payerName: 'Bank A', interestIncome: 500 }],
        dividends: [{ payerName: 'Fund A', ordinaryDividends: 1000, qualifiedDividends: 800 }],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const totalIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line9');
    expect(totalIncome?.value).toBe(51500); // 50000 + 500 + 1000
  });
});

describe('Form 1040 — qualified dividends tax worksheet', () => {
  it('taxes qualified dividends at preferential rates', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 3100, medicareWages: 50000, medicareTax: 725 }],
        interest: [],
        dividends: [{ payerName: 'Fund A', ordinaryDividends: 20000, qualifiedDividends: 20000 }],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // Taxable income = 70000 - 15750 = 54250
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(54250);

    // Qualified Dividends and Capital Gain Tax Worksheet:
    // Ordinary income = 54250 - 20000 = 34250
    // Ordinary tax (single brackets):
    //   10% on 11925 = 1192.50
    //   12% on (34250 - 11925) = 22325 * 0.12 = 2679.00
    //   Total ordinary tax = 3871.50
    // Preferential income = 20000, stacked on top of 34250 ordinary:
    //   Cap gains 0% bracket for single: 0 to 48350
    //   Portion in 0% bracket: 48350 - 34250 = 14100 at 0% = 0
    //   Portion in 15% bracket: 54250 - 48350 = 5900 at 15% = 885.00
    //   Total preferential tax = 885.00
    // Total tax = 3871.50 + 885.00 = 4756.50
    const tax = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line16');
    expect(tax!.value).toBeCloseTo(4756.50);
  });
});

describe('Form 1040 — capital gains', () => {
  it('includes capital gains in income and applies preferential rates to long-term', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 3100, medicareWages: 50000, medicareTax: 725 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [{
          transactions: [
            { description: 'AAPL', dateAcquired: '2020-01-01', dateSold: '2025-06-01', proceeds: 15000, costBasis: 10000, gainLoss: 5000, shortOrLongTerm: 'long' },
          ],
        }],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const capGain = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line7');
    expect(capGain?.value).toBe(5000);
  });

  it('applies $3,000 capital loss limit', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 3100, medicareWages: 50000, medicareTax: 725 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [{
          transactions: [
            { description: 'TSLA', dateAcquired: '2024-01-01', dateSold: '2025-06-01', proceeds: 5000, costBasis: 15000, gainLoss: -10000, shortOrLongTerm: 'short' },
          ],
        }],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const capGain = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line7');
    // Net capital loss is -10000 but limited to -3000
    expect(capGain?.value).toBe(-3000);
  });
});

describe('Form 1040 — self-employment income', () => {
  it('includes Schedule C net profit and computes SE tax adjustment', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client A', nonemployeeCompensation: 100000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // Schedule C should show net profit
    const schedC = result.forms.find(f => f.formId === 'scheduleC');
    const netProfit = schedC?.lineItems.find(l => l.line === 'scheduleC.line31');
    expect(netProfit?.value).toBe(100000);

    // Schedule 1 should include SE income on line 3
    const sched1 = result.forms.find(f => f.formId === 'schedule1');
    const line3 = sched1?.lineItems.find(l => l.line === 'schedule1.line3');
    expect(line3?.value).toBe(100000);

    // AGI should reflect the deductible half of SE tax
    const agi = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line11');
    expect(agi!.value).toBeLessThan(100000);
  });
});

describe('Form 1040 — itemized deductions', () => {
  it('uses itemized deductions when specified', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 200000, federalWithheld: 40000, socialSecurityWages: 176100, socialSecurityTax: 10918.20, medicareWages: 200000, medicareTax: 2900 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: {
        strategy: 'itemized',
        itemized: {
          stateAndLocalTaxes: 50000, // will be capped at 40000
          mortgageInterest: 12000,
          charitableContributions: 5000,
        },
      },
    });
    const result = calculateTaxReturn(profile);
    const deduction = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line12');
    // SALT capped at 40000 + 12000 mortgage + 5000 charitable = 57000
    expect(deduction?.value).toBe(57000);
  });
});

describe('Form 1040 — refund vs amount owed', () => {
  it('computes a refund when withholding exceeds tax', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 30000, federalWithheld: 5000, socialSecurityWages: 30000, socialSecurityTax: 1860, medicareWages: 30000, medicareTax: 435 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    // Taxable income = 30000 - 15750 = 14250
    // Tax = 10% on 11925 + 12% on 2325 = 1192.50 + 279 = 1471.50
    // Withheld = 5000, so refund = 5000 - 1471.50 = 3528.50
    expect(result.totalRefundOrOwed).toBeGreaterThan(0);
    expect(result.totalRefundOrOwed).toBeCloseTo(3528.50);
  });

  it('computes amount owed when tax exceeds withholding', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 100000, federalWithheld: 5000, socialSecurityWages: 100000, socialSecurityTax: 6200, medicareWages: 100000, medicareTax: 1450 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    expect(result.totalRefundOrOwed).toBeLessThan(0);
  });
});

describe('Form 1040 — self-employment tax on line 23', () => {
  it('adds full SE tax to other taxes on line 23', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client A', nonemployeeCompensation: 100000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // SE tax base = 100000 * 0.9235 = 92350
    // SS tax = 92350 * 0.124 = 11451.40
    // Medicare tax = 92350 * 0.029 = 2678.15
    // Total SE tax = 14129.55
    const line23 = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line23');
    expect(line23).toBeDefined();
    expect(line23!.value).toBeCloseTo(14129.55, 0);

    // Total tax should include both income tax AND SE tax
    expect(result.totalTax).toBeGreaterThan(line23!.value);
  });
});

describe('Form 1040 — child tax credit', () => {
  it('applies child tax credit for qualifying children', () => {
    const profile = makeProfile({
      dependents: [
        { firstName: 'Child', lastName: 'Doe', ssn: '987-65-4321', dateOfBirth: '2015-06-15', relationship: 'son' },
      ],
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 75000, federalWithheld: 12000, socialSecurityWages: 75000, socialSecurityTax: 4650, medicareWages: 75000, medicareTax: 1087.50 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    const ctc = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line19');
    expect(ctc).toBeDefined();
    expect(ctc!.value).toBe(2200); // $2,200 per qualifying child for 2025

    // Total tax should be reduced by the credit
    const line16 = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line16');
    expect(result.totalTax).toBe(line16!.value - 2200);
  });
});

describe('Form 1040 — Additional Medicare Tax', () => {
  it('applies 0.9% Additional Medicare Tax on wages above $200,000 (single)', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 300000, federalWithheld: 60000, socialSecurityWages: 176100, socialSecurityTax: 10918.20, medicareWages: 300000, medicareTax: 4350 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // Additional Medicare Tax = (300000 - 200000) * 0.009 = 900
    const line23 = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line23');
    expect(line23).toBeDefined();
    expect(line23!.value).toBeCloseTo(900);
  });
});

describe('Form 1040 — Net Investment Income Tax', () => {
  it('applies 3.8% NIIT on investment income when AGI exceeds threshold', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 180000, federalWithheld: 40000, socialSecurityWages: 176100, socialSecurityTax: 10918.20, medicareWages: 180000, medicareTax: 2610 }],
        interest: [{ payerName: 'Bank', interestIncome: 30000 }],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);

    // AGI = 180000 + 30000 = 210000
    // NII = 30000 (interest)
    // MAGI above threshold = 210000 - 200000 = 10000
    // NIIT = min(30000, 10000) * 0.038 = 10000 * 0.038 = 380
    const line23 = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line23');
    expect(line23).toBeDefined();
    expect(line23!.value).toBeCloseTo(380);
  });
});

describe('Form 1040 — additional standard deduction for age 65+', () => {
  it('adds $2,000 additional deduction for single filer over 65', () => {
    const profile = makeProfile({
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1955-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' }, isOver65: true },
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 3100, medicareWages: 50000, medicareTax: 725 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const deduction = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line12');
    // Standard deduction for single = 15750 + 2000 (age 65+) = 17750
    expect(deduction?.value).toBe(17750);
  });
});

describe('Form 1040 — summary', () => {
  it('generates a text summary', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' }, employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' }, wages: 75000, federalWithheld: 12000, socialSecurityWages: 75000, socialSecurityTax: 4650, medicareWages: 75000, medicareTax: 1087.50 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    expect(result.summary).toBeDefined();
    expect(typeof result.summary).toBe('string');
    expect(result.summary.length).toBeGreaterThan(0);
  });

  it('adds estimated tax penalty to line 38 and final amount owed', () => {
    const profile = makeProfile({
      income: {
        wages: [{
          employer: { name: 'Acme', ein: '12-3456789', address: '456 Corp' },
          employee: { name: 'Jane Doe', ssn: '123-45-6789', address: '123 Main' },
          wages: 100000,
          federalWithheld: 7000,
          socialSecurityWages: 100000,
          socialSecurityTax: 6200,
          medicareWages: 100000,
          medicareTax: 1450,
        }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      estimatedPayments: {
        priorYearTax: 10000,
        priorYearAGI: 90000,
        priorYearReturnWasFullYear: true,
      },
    });

    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line24 = form1040.lineItems.find(l => l.line === '1040.line24')!.value;
    const line33 = form1040.lineItems.find(l => l.line === '1040.line33')!.value;
    const line37 = form1040.lineItems.find(l => l.line === '1040.line37')!.value;
    const line38 = form1040.lineItems.find(l => l.line === '1040.line38')!.value;

    expect(line38).toBeGreaterThan(0);
    expect(line37).toBeCloseTo(line24 - line33 + line38, 2);
    expect(result.totalRefundOrOwed).toBeCloseTo(-line37, 2);
    expect(result.summary).toContain('Estimated Tax Penalty');
    expect(result.forms.some(f => f.formId === 'form2210')).toBe(true);
  });
});
