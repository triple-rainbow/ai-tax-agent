import { describe, it, expect } from 'vitest';
import { calculateTaxReturn } from '../../src/calculator/index.js';
import { calculateScheduleSE } from '../../src/calculator/schedule-se.js';
import { calculateSocialSecurityBenefits } from '../../src/calculator/social-security-worksheet.js';
import { calculateEITC } from '../../src/calculator/eitc.js';
import { calculateEducationCredits } from '../../src/calculator/education-credits.js';
import { calculateQBIDeduction } from '../../src/calculator/qbi-deduction.js';
import { calculateSchedule1A } from '../../src/calculator/schedule-1a.js';
import { calculateForm6251 } from '../../src/calculator/form-6251.js';
import { calculateForm8606, calculateForm8606Forms } from '../../src/calculator/form-8606.js';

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

// ---------------------------------------------------------------------------
// Schedule SE
// ---------------------------------------------------------------------------
describe('Schedule SE', () => {
  it('computes SE tax on self-employment income', () => {
    const profile = makeProfile();
    const result = calculateScheduleSE(profile, 85000);
    const totalSE = result.lineItems.find(l => l.line === 'scheduleSE.line6');
    const deductibleHalf = result.lineItems.find(l => l.line === 'scheduleSE.line7');

    // SE base = 85000 * 0.9235 = 78497.50
    // SS tax = 78497.50 * 0.124 = 9733.69
    // Medicare tax = 78497.50 * 0.029 = 2276.43
    // Total = 12010.12
    expect(totalSE?.value).toBeCloseTo(12010.12, 0);
    expect(deductibleHalf?.value).toBeCloseTo(6005.06, 0);
  });

  it('returns empty for zero SE income', () => {
    const profile = makeProfile();
    const result = calculateScheduleSE(profile, 0);
    expect(result.lineItems).toHaveLength(0);
  });

  it('appears in E2E result for freelancer', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client A', nonemployeeCompensation: 60000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const scheduleSE = result.forms.find(f => f.formId === 'scheduleSE');
    expect(scheduleSE).toBeDefined();
    expect(scheduleSE!.lineItems.find(l => l.line === 'scheduleSE.line6')?.value).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Social Security Benefits
// ---------------------------------------------------------------------------
describe('Social Security Benefits Worksheet', () => {
  it('returns zero taxable benefits when below base amount', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 15000, federalWithheld: 0, socialSecurityWages: 15000, socialSecurityTax: 0, medicareWages: 15000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        socialSecurity: [{ totalBenefits: 12000 }],
      },
    });
    // AGI = 15000, half SS = 6000, provisional = 21000 < 25000 base
    const ss = calculateSocialSecurityBenefits(profile, 15000);
    expect(ss.totalBenefits).toBe(12000);
    expect(ss.taxableBenefits).toBe(0);
  });

  it('computes partial taxable benefits between base and adjusted amounts', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        socialSecurity: [{ totalBenefits: 20000 }],
      },
    });
    // AGI = 28000, half SS = 10000, provisional = 38000
    // 38000 - 25000 = 13000, min(13000, 34000-25000=9000) = 9000
    // 50% of 9000 = 4500
    // 38000 - 9000 - 9000 = adjustment -> line11 = max(0, 13000 - 9000) = 4000
    // 85% of 4000 = 3400
    // total = 4500 + 3400 = 7900
    // 85% of 20000 = 17000
    // taxable = min(7900, 17000) = 7900
    const ss = calculateSocialSecurityBenefits(profile, 28000);
    expect(ss.totalBenefits).toBe(20000);
    expect(ss.taxableBenefits).toBe(7900);
  });

  it('flows SS benefits into Form 1040', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 40000, federalWithheld: 4000, socialSecurityWages: 40000, socialSecurityTax: 0, medicareWages: 40000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        socialSecurity: [{ totalBenefits: 18000 }],
      },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line6a = form1040.lineItems.find(l => l.line === '1040.line6a');
    const line6b = form1040.lineItems.find(l => l.line === '1040.line6b');
    expect(line6a?.value).toBe(18000);
    expect(line6b!.value).toBeGreaterThan(0);
    // Total income should include taxable SS
    const totalIncome = form1040.lineItems.find(l => l.line === '1040.line9');
    expect(totalIncome!.value).toBeGreaterThan(40000);
  });
});

// ---------------------------------------------------------------------------
// IRA Distributions
// ---------------------------------------------------------------------------
describe('IRA and Pension distributions', () => {
  it('includes IRA distributions in total income', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 50000, federalWithheld: 5000, socialSecurityWages: 50000, socialSecurityTax: 0, medicareWages: 50000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [{ payerName: 'Fidelity', grossDistribution: 10000, taxableAmount: 10000 }],
      },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line4a = form1040.lineItems.find(l => l.line === '1040.line4a');
    const line4b = form1040.lineItems.find(l => l.line === '1040.line4b');
    expect(line4a?.value).toBe(10000);
    expect(line4b?.value).toBe(10000);
    const totalIncome = form1040.lineItems.find(l => l.line === '1040.line9');
    expect(totalIncome!.value).toBe(60000); // 50000 wages + 10000 IRA
  });

  it('includes pension distributions in total income', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        pensionAnnuities: [{ payerName: 'State Pension', grossDistribution: 30000, taxableAmount: 25000 }],
      },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line5a = form1040.lineItems.find(l => l.line === '1040.line5a');
    const line5b = form1040.lineItems.find(l => l.line === '1040.line5b');
    expect(line5a?.value).toBe(30000);
    expect(line5b?.value).toBe(25000);
  });

  it('uses Form 8606 to split taxable and nontaxable IRA amounts for a backdoor Roth conversion', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [{
          payerName: 'Fidelity',
          grossDistribution: 7000,
          taxableAmountNotDetermined: true,
          isIRA: true,
          iraType: 'traditional',
          convertedToRoth: true,
        }],
      },
      form8606: {
        taxpayer: {
          nondeductibleTraditionalContributions: 7000,
          priorTraditionalIRABasis: 0,
          yearEndTraditionalIRAValue: 0,
        },
      },
    });

    const form8606 = calculateForm8606(profile);
    expect(form8606.lineItems.find(l => l.line === 'form8606.line18')?.value).toBe(0);

    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    expect(form1040.lineItems.find(l => l.line === '1040.line4a')?.value).toBe(7000);
    expect(form1040.lineItems.find(l => l.line === '1040.line4b')?.value).toBe(0);
  });

  it('taxes only the pre-tax portion of pro-rata traditional IRA distributions', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [{
          payerName: 'IRA Custodian',
          grossDistribution: 10000,
          taxableAmountNotDetermined: true,
          isIRA: true,
          iraType: 'traditional',
        }],
      },
      form8606: {
        taxpayer: {
          priorTraditionalIRABasis: 2000,
          yearEndTraditionalIRAValue: 0,
        },
      },
    });

    const form8606 = calculateForm8606(profile);
    expect(form8606.lineItems.find(l => l.line === 'form8606.line15c')?.value).toBe(8000);

    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    expect(form1040.lineItems.find(l => l.line === '1040.line4a')?.value).toBe(10000);
    expect(form1040.lineItems.find(l => l.line === '1040.line4b')?.value).toBe(8000);
  });

  it('creates separate Form 8606 instances for taxpayer and spouse on a joint return', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-jointly',
      spouse: { firstName: 'John', lastName: 'Doe', ssn: '987-65-4321', dateOfBirth: '1991-02-02', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [
          {
            payerName: 'Taxpayer IRA',
            recipientName: 'Jane Doe',
            grossDistribution: 7000,
            taxableAmountNotDetermined: true,
            isIRA: true,
            iraType: 'traditional',
            convertedToRoth: true,
          },
          {
            payerName: 'Spouse IRA',
            recipientName: 'John Doe',
            grossDistribution: 5000,
            taxableAmountNotDetermined: true,
            isIRA: true,
            iraType: 'traditional',
            convertedToRoth: true,
          },
        ],
      },
      form8606: {
        taxpayer: {
          nondeductibleTraditionalContributions: 7000,
          yearEndTraditionalIRAValue: 0,
        },
        spouse: {
          nondeductibleTraditionalContributions: 5000,
          yearEndTraditionalIRAValue: 0,
        },
      },
    });

    const forms = calculateForm8606Forms(profile);
    expect(forms).toHaveLength(2);
    expect(forms.map(f => f.instanceKey)).toEqual(['taxpayer', 'spouse']);
    expect(forms.find(f => f.owner === 'taxpayer')?.lineItems.find(l => l.line === 'form8606.line16')?.value).toBe(7000);
    expect(forms.find(f => f.owner === 'spouse')?.lineItems.find(l => l.line === 'form8606.line16')?.value).toBe(5000);
  });

  it('backs Roth conversions out of a trace-style line 7 override when the override matches raw 1099-R gross', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-jointly',
      spouse: { firstName: 'Yingzhe', lastName: 'Li', ssn: '987-65-4321', dateOfBirth: '1991-02-02', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      taxpayer: { firstName: 'Jiaxin', lastName: 'Zhang', ssn: '123-45-6789', dateOfBirth: '1990-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [
          {
            payerName: 'Fidelity',
            recipientName: 'Jiaxin Zhang',
            grossDistribution: 6997.92,
            taxableAmountNotDetermined: true,
            isIRA: true,
            iraType: 'traditional',
          },
          {
            payerName: 'Fidelity',
            recipientName: 'Yingzhe Li',
            grossDistribution: 7000,
            taxableAmountNotDetermined: true,
            isIRA: true,
            iraType: 'traditional',
          },
        ],
      },
      form8606: {
        taxpayer: {
          nondeductibleTraditionalContributions: 7000,
          priorTraditionalIRABasis: 0,
          yearEndTraditionalIRAValue: 0,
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
    });

    const forms = calculateForm8606Forms(profile);
    const taxpayerForm = forms.find(f => f.owner === 'taxpayer')!;
    const spouseForm = forms.find(f => f.owner === 'spouse')!;

    expect(taxpayerForm.lineItems.find(l => l.line === 'form8606.line7')?.value).toBe(0);
    expect(spouseForm.lineItems.find(l => l.line === 'form8606.line7')?.value).toBe(0);
    expect(taxpayerForm.lineItems.find(l => l.line === 'form8606.line18')?.value).toBe(0);
    expect(spouseForm.lineItems.find(l => l.line === 'form8606.line18')?.value).toBe(0);
    expect(taxpayerForm.lineItems.find(l => l.line === 'form8606.line14')?.value).toBeCloseTo(2.08, 2);

    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    expect(form1040.lineItems.find(l => l.line === '1040.line4a')?.value).toBeCloseTo(13997.92, 2);
    expect(form1040.lineItems.find(l => l.line === '1040.line4b')?.value).toBe(0);
  });

  it('still includes plain taxable IRA distributions for the spouse when only the taxpayer needs Form 8606', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-jointly',
      spouse: { firstName: 'John', lastName: 'Doe', ssn: '987-65-4321', dateOfBirth: '1991-02-02', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' } },
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [
          {
            payerName: 'Taxpayer IRA',
            recipientName: 'Jane Doe',
            grossDistribution: 7000,
            taxableAmountNotDetermined: true,
            isIRA: true,
            iraType: 'traditional',
            convertedToRoth: true,
          },
          {
            payerName: 'Spouse IRA',
            recipientName: 'John Doe',
            grossDistribution: 5000,
            taxableAmount: 5000,
            isIRA: true,
            iraType: 'traditional',
          },
        ],
      },
      form8606: {
        taxpayer: {
          nondeductibleTraditionalContributions: 7000,
          yearEndTraditionalIRAValue: 0,
        },
      },
    });

    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    expect(form1040.lineItems.find(l => l.line === '1040.line4a')?.value).toBe(12000);
    expect(form1040.lineItems.find(l => l.line === '1040.line4b')?.value).toBe(5000);
  });
});

// ---------------------------------------------------------------------------
// Estimated Tax Payments
// ---------------------------------------------------------------------------
describe('Estimated tax payments', () => {
  it('adds estimated payments to total payments', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client', nonemployeeCompensation: 100000 }],
        capitalGains: [],
        otherIncome: [],
      },
      estimatedPayments: { q1: 5000, q2: 5000, q3: 5000, q4: 5000 },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line26 = form1040.lineItems.find(l => l.line === '1040.line26');
    expect(line26?.value).toBe(20000);
    // Total payments should include estimated payments
    const line33 = form1040.lineItems.find(l => l.line === '1040.line33');
    expect(line33!.value).toBeGreaterThanOrEqual(20000);
  });
});

// ---------------------------------------------------------------------------
// EITC
// ---------------------------------------------------------------------------
describe('EITC', () => {
  it('computes EITC for low-income single filer with no children', () => {
    const profile = makeProfile();
    const credit = calculateEITC(profile, 8000, 8000, 0);
    expect(credit).toBeGreaterThan(0);
    expect(credit).toBeLessThanOrEqual(649); // max for 0 children
  });

  it('returns zero for MFS filer', () => {
    const profile = makeProfile({ filingStatus: 'married-filing-separately' });
    const credit = calculateEITC(profile, 8000, 8000, 0);
    expect(credit).toBe(0);
  });

  it('returns zero when investment income exceeds limit', () => {
    const profile = makeProfile();
    const credit = calculateEITC(profile, 8000, 8000, 15000);
    expect(credit).toBe(0);
  });

  it('computes higher credit with qualifying children', () => {
    const profile = makeProfile({
      dependents: [
        { firstName: 'Child', lastName: 'Doe', ssn: '111-11-1111', dateOfBirth: '2015-06-01', relationship: 'child' },
      ],
    });
    const credit = calculateEITC(profile, 15000, 15000, 0);
    expect(credit).toBeGreaterThan(649); // Should be more than 0-child max
  });

  it('phases out for higher income', () => {
    const profile = makeProfile();
    const lowIncomeCredit = calculateEITC(profile, 8000, 8000, 0);
    const highIncomeCredit = calculateEITC(profile, 18000, 18000, 0);
    expect(lowIncomeCredit).toBeGreaterThan(highIncomeCredit);
  });

  it('flows into Form 1040 line 27a', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 8000, federalWithheld: 0, socialSecurityWages: 8000, socialSecurityTax: 0, medicareWages: 8000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const eitcLine = form1040.lineItems.find(l => l.line === '1040.line27a');
    expect(eitcLine?.value).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Education Credits
// ---------------------------------------------------------------------------
describe('Education Credits', () => {
  it('computes AOTC correctly', () => {
    const profile = makeProfile({
      educationExpenses: [{
        studentName: 'Jane Doe',
        institution: 'State U',
        qualifiedExpenses: 6000,
        scholarships: 0,
        creditType: 'aotc',
      }],
    });
    const result = calculateEducationCredits(profile, 50000);
    const aotc = result.lineItems.find(l => l.line === 'form8863.aotc');
    // 100% of first $2000 + 25% of next $2000 = $2500
    expect(aotc?.value).toBe(2500);
    const refundable = result.lineItems.find(l => l.line === 'form8863.aotcRefundable');
    expect(refundable?.value).toBe(1000); // 40% of $2500
  });

  it('reduces AOTC for expenses under $4000', () => {
    const profile = makeProfile({
      educationExpenses: [{
        studentName: 'Jane Doe',
        institution: 'State U',
        qualifiedExpenses: 1500,
        creditType: 'aotc',
      }],
    });
    const result = calculateEducationCredits(profile, 50000);
    const aotc = result.lineItems.find(l => l.line === 'form8863.aotc');
    expect(aotc?.value).toBe(1500); // 100% of $1500
  });

  it('phases out AOTC at high income', () => {
    const profile = makeProfile({
      educationExpenses: [{
        studentName: 'Jane Doe',
        institution: 'State U',
        qualifiedExpenses: 6000,
        creditType: 'aotc',
      }],
    });
    // At AGI $85,000 (midpoint of $80k-$90k phaseout for single), credit should be 50%
    const result = calculateEducationCredits(profile, 85000);
    const aotc = result.lineItems.find(l => l.line === 'form8863.aotc');
    expect(aotc?.value).toBe(1250); // 50% of $2500
  });

  it('computes LLC correctly', () => {
    const profile = makeProfile({
      educationExpenses: [{
        studentName: 'Jane Doe',
        institution: 'State U',
        qualifiedExpenses: 8000,
        creditType: 'llc',
      }],
    });
    const result = calculateEducationCredits(profile, 50000);
    const llc = result.lineItems.find(l => l.line === 'form8863.llc');
    // 20% of $8000 = $1600
    expect(llc?.value).toBe(1600);
  });

  it('flows nonrefundable education credits into Form 1040', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 50000, federalWithheld: 8000, socialSecurityWages: 50000, socialSecurityTax: 0, medicareWages: 50000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      educationExpenses: [{
        studentName: 'Jane Doe',
        institution: 'State U',
        qualifiedExpenses: 5000,
        creditType: 'aotc',
      }],
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    // Refundable AOTC should be on line 29
    const line29 = form1040.lineItems.find(l => l.line === '1040.line29');
    expect(line29?.value).toBe(1000); // 40% of $2500
  });
});

// ---------------------------------------------------------------------------
// QBI Deduction
// ---------------------------------------------------------------------------
describe('QBI Deduction', () => {
  it('computes 20% QBI for SE income below threshold', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client', nonemployeeCompensation: 80000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    // QBI = SE income - deductible half SE tax
    // SE base = 80000 * 0.9235 = 73880
    // SE tax = 73880 * 0.153 = 11303.64
    // Deductible half = 5651.82
    // QBI = 80000 - 5651.82 = 74348.18
    // 20% of QBI = 14869.64
    const qbi = calculateQBIDeduction(profile, 60000);
    expect(qbi).toBeCloseTo(12000, 0); // 20% of 60000 (limited by taxable income)
  });

  it('returns zero when taxable income exceeds threshold', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client', nonemployeeCompensation: 250000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const qbi = calculateQBIDeduction(profile, 200000);
    expect(qbi).toBe(0);
  });

  it('flows QBI deduction into Form 1040 line 13a', () => {
    const profile = makeProfile({
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [{ payerName: 'Client', nonemployeeCompensation: 80000 }],
        capitalGains: [],
        otherIncome: [],
      },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const qbiLine = form1040.lineItems.find(l => l.line === '1040.line13a');
    expect(qbiLine?.value).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Schedule 1-A (OBBBA 2025)
// ---------------------------------------------------------------------------
describe('Schedule 1-A', () => {
  it('computes qualified tips deduction', () => {
    const profile = makeProfile({
      schedule1A: { qualifiedTips: 15000 },
    });
    const result = calculateSchedule1A(profile, 100000); // MAGI below phaseout
    const tips = result.lineItems.find(l => l.line === 'schedule1A.tips');
    expect(tips?.value).toBe(15000);
  });

  it('caps tips at $25,000', () => {
    const profile = makeProfile({
      schedule1A: { qualifiedTips: 30000 },
    });
    const result = calculateSchedule1A(profile, 100000);
    const tips = result.lineItems.find(l => l.line === 'schedule1A.tips');
    expect(tips?.value).toBe(25000);
  });

  it('phases out tips deduction', () => {
    const profile = makeProfile({
      schedule1A: { qualifiedTips: 25000 },
    });
    // MAGI at $175k = $25k into $50k phaseout range = 50% reduction
    const result = calculateSchedule1A(profile, 175000);
    const tips = result.lineItems.find(l => l.line === 'schedule1A.tips');
    expect(tips?.value).toBe(12500);
  });

  it('computes overtime deduction', () => {
    const profile = makeProfile({
      schedule1A: { qualifiedOvertime: 10000 },
    });
    const result = calculateSchedule1A(profile, 100000);
    const overtime = result.lineItems.find(l => l.line === 'schedule1A.overtime');
    expect(overtime?.value).toBe(10000);
  });

  it('caps overtime at $12,500 for single', () => {
    const profile = makeProfile({
      schedule1A: { qualifiedOvertime: 20000 },
    });
    const result = calculateSchedule1A(profile, 100000);
    const overtime = result.lineItems.find(l => l.line === 'schedule1A.overtime');
    expect(overtime?.value).toBe(12500);
  });

  it('computes car loan interest for US-assembled vehicle', () => {
    const profile = makeProfile({
      schedule1A: { carLoanInterest: 8000, isUSAssembledVehicle: true },
    });
    const result = calculateSchedule1A(profile, 80000);
    const carLoan = result.lineItems.find(l => l.line === 'schedule1A.carLoan');
    expect(carLoan?.value).toBe(8000);
  });

  it('ignores car loan for non-US vehicle', () => {
    const profile = makeProfile({
      schedule1A: { carLoanInterest: 8000, isUSAssembledVehicle: false },
    });
    const result = calculateSchedule1A(profile, 80000);
    const carLoan = result.lineItems.find(l => l.line === 'schedule1A.carLoan');
    expect(carLoan).toBeUndefined();
  });

  it('computes senior deduction for 65+ taxpayer', () => {
    const profile = makeProfile({
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1955-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' }, isOver65: true },
      schedule1A: {},
    });
    const result = calculateSchedule1A(profile, 60000);
    const senior = result.lineItems.find(l => l.line === 'schedule1A.senior');
    expect(senior?.value).toBe(6000);
  });

  it('flows total into Form 1040 line 13b', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 50000, federalWithheld: 5000, socialSecurityWages: 50000, socialSecurityTax: 0, medicareWages: 50000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      schedule1A: { qualifiedTips: 10000 },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const line13b = form1040.lineItems.find(l => l.line === '1040.line13b');
    expect(line13b?.value).toBe(10000);
  });
});

// ---------------------------------------------------------------------------
// AMT (Form 6251)
// ---------------------------------------------------------------------------
describe('Form 6251 (AMT)', () => {
  it('returns no AMT when regular tax exceeds tentative minimum', () => {
    // With no SALT add-back and income below exemption, AMT base is 0
    const result = calculateForm6251(makeProfile(), 50000, 7000, 0);
    const amt = result.lineItems.find(l => l.line === 'form6251.amt');
    // AMT base is zero (50000 + 0 - 88100 exemption < 0), so no AMT line item
    expect(amt).toBeUndefined();
  });

  it('computes AMT for high SALT add-back scenario', () => {
    // Taxable income 200k, regular tax ~40k, but SALT add-back of $40k
    // AMTI = 200000 + 40000 = 240000
    // Exemption = 88100 (single, no phaseout)
    // AMT base = 240000 - 88100 = 151900
    // Tentative min = 151900 * 0.26 = 39494
    // Regular tax = 35000
    // AMT = 39494 - 35000 = 4494
    const result = calculateForm6251(makeProfile(), 200000, 35000, 40000);
    const amt = result.lineItems.find(l => l.line === 'form6251.amt');
    expect(amt!.value).toBeGreaterThan(0);
  });

  it('computes exemption phaseout', () => {
    // MAGI above $626,350 starts phaseout
    const result = calculateForm6251(makeProfile(), 600000, 150000, 40000);
    const exemption = result.lineItems.find(l => l.line === 'form6251.exemption');
    // AMTI = 640000, phaseout start = 626350
    // Reduction = (640000 - 626350) * 0.25 = 3412.50
    // Exemption = 88100 - 3412.50 = 84687.50
    expect(exemption!.value).toBeLessThan(88100);
    expect(exemption!.value).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// SALT cap update
// ---------------------------------------------------------------------------
describe('SALT cap $40,000 (2025)', () => {
  it('caps SALT at $40,000 for single filer', () => {
    const profile = makeProfile({
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 200000, federalWithheld: 40000, socialSecurityWages: 176100, socialSecurityTax: 0, medicareWages: 200000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: {
        strategy: 'itemized',
        itemized: {
          stateAndLocalTaxes: 60000,
          mortgageInterest: 15000,
        },
      },
    });
    const result = calculateTaxReturn(profile);
    const schedA = result.forms.find(f => f.formId === 'scheduleA')!;
    const saltTotal = schedA.lineItems.find(l => l.line === 'scheduleA.line5d');
    expect(saltTotal?.value).toBe(60000); // uncapped total
    const saltCapped = schedA.lineItems.find(l => l.line === 'scheduleA.line5e');
    expect(saltCapped?.value).toBe(40000); // capped at 40000
  });

  it('caps SALT at $20,000 for MFS filer', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-separately',
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 150000, federalWithheld: 30000, socialSecurityWages: 150000, socialSecurityTax: 0, medicareWages: 150000, medicareTax: 0 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: {
        strategy: 'itemized',
        itemized: {
          stateAndLocalTaxes: 30000,
          mortgageInterest: 10000,
        },
      },
    });
    const result = calculateTaxReturn(profile);
    const schedA = result.forms.find(f => f.formId === 'scheduleA')!;
    const saltTotal = schedA.lineItems.find(l => l.line === 'scheduleA.line5d');
    expect(saltTotal?.value).toBe(30000); // uncapped total
    const saltCapped = schedA.lineItems.find(l => l.line === 'scheduleA.line5e');
    expect(saltCapped?.value).toBe(20000); // capped at 20000 for MFS
  });
});

// ---------------------------------------------------------------------------
// E2E: Combined scenario
// ---------------------------------------------------------------------------
describe('E2E: combined income scenario', () => {
  it('handles wages + IRA + SS + estimated payments', () => {
    const profile = makeProfile({
      filingStatus: 'married-filing-jointly',
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', dateOfBirth: '1958-01-01', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' }, isOver65: true },
      spouse: { firstName: 'John', lastName: 'Doe', ssn: '987-65-4321', dateOfBirth: '1957-06-15', address: { street: '123 Main', city: 'Anytown', state: 'CA', zip: '90210' }, isOver65: true },
      income: {
        wages: [{ employer: { name: 'X', ein: '1', address: 'x' }, employee: { name: 'J', ssn: '1', address: 'x' }, wages: 40000, federalWithheld: 5000, socialSecurityWages: 40000, socialSecurityTax: 0, medicareWages: 40000, medicareTax: 0 }],
        interest: [{ payerName: 'Bank', interestIncome: 2000 }],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
        iraDistributions: [{ payerName: 'Fidelity', grossDistribution: 15000, taxableAmount: 15000 }],
        socialSecurity: [{ totalBenefits: 24000 }],
      },
      estimatedPayments: { q1: 1000, q2: 1000, q3: 1000, q4: 1000 },
    });
    const result = calculateTaxReturn(profile);
    const form1040 = result.forms.find(f => f.formId === '1040')!;

    // Wages should be 40000
    expect(form1040.lineItems.find(l => l.line === '1040.line1a')?.value).toBe(40000);

    // IRA should flow in
    expect(form1040.lineItems.find(l => l.line === '1040.line4b')?.value).toBe(15000);

    // SS benefits should be partially taxable
    expect(form1040.lineItems.find(l => l.line === '1040.line6a')?.value).toBe(24000);
    expect(form1040.lineItems.find(l => l.line === '1040.line6b')!.value).toBeGreaterThan(0);

    // Estimated payments
    expect(form1040.lineItems.find(l => l.line === '1040.line26')?.value).toBe(4000);

    // Standard deduction should include additional amounts for both 65+
    const deduction = form1040.lineItems.find(l => l.line === '1040.line12');
    expect(deduction!.value).toBe(31500 + 1600 + 1600); // MFJ + two 65+ additions

    // Total payments = 5000 withholding + 4000 estimated = 9000
    const totalPayments = form1040.lineItems.find(l => l.line === '1040.line33');
    expect(totalPayments!.value).toBeGreaterThanOrEqual(9000);

    expect(result.summary).toBeTruthy();
  });
});
