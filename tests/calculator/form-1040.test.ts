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

    // Taxable income = 75000 - 15000 (standard deduction) = 60000
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(60000);

    // Tax on $60,000 single:
    // 10% on 11925 = 1192.50
    // 12% on 36550 = 4386.00
    // 22% on 11525 = 2535.50
    // Total = 8114.00
    const tax = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line16');
    expect(tax?.value).toBeCloseTo(8114);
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
    expect(deduction?.value).toBe(30000);

    // Taxable = 100000 - 30000 = 70000
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(70000);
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

    // With qualified dividends, tax should be LESS than without the worksheet
    // Taxable income = 70000 - 15000 = 55000
    // Without worksheet (all ordinary): tax on 55000 would be ~7814
    // With worksheet: ordinary portion = 55000 - 20000 = 35000, tax on 35000 = ~3892.50
    // Cap gains portion = 20000, taxed at 0% up to 48350 threshold
    // Since taxable income is 55000, the qualified divs fill from bottom:
    // 0% on 20000 (within 48350 threshold based on taxable income)
    // So total tax should be less than the all-ordinary rate
    const tax = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line16');
    const taxableIncome = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(55000);

    // Tax without preferential rates would be ~7814
    // Tax with preferential rates should be lower
    expect(tax!.value).toBeLessThan(7814);
    expect(tax!.value).toBeGreaterThan(0);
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
          stateAndLocalTaxes: 25000, // will be capped at 10000
          mortgageInterest: 12000,
          charitableContributions: 5000,
        },
      },
    });
    const result = calculateTaxReturn(profile);
    const deduction = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line12');
    // SALT capped at 10000 + 12000 mortgage + 5000 charitable = 27000
    expect(deduction?.value).toBe(27000);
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
    // Taxable income = 30000 - 15000 = 15000
    // Tax = 10% on 11925 + 12% on 3075 = 1192.50 + 369 = 1561.50
    // Withheld = 5000, so refund = 5000 - 1561.50 = 3438.50
    expect(result.totalRefundOrOwed).toBeGreaterThan(0);
    expect(result.totalRefundOrOwed).toBeCloseTo(3438.50);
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
});
