import { describe, it, expect } from 'vitest';
import { buildInitialProfile } from '../../src/normalizer/profile-builder.js';
import { calculateTaxReturn } from '../../src/calculator/index.js';
import { writeSummary } from '../../src/filler/summary-writer.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import w2SingleFiler from '../fixtures/w2-single-filer.json';
import w2MarriedJoint from '../fixtures/w2-married-joint.json';
import nec1099Freelancer from '../fixtures/1099-nec-freelancer.json';
import interestDividends from '../fixtures/1099-interest-dividends.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Helper: takes a partial profile from buildInitialProfile and fills in
 * the required fields that would normally come from user answers.
 */
function completeProfile(
  partial: ReturnType<typeof buildInitialProfile>,
  overrides: Record<string, any> = {},
) {
  return {
    ...partial,
    taxYear: partial.taxYear,
    filingStatus: 'single' as const,
    taxpayer: {
      firstName: partial.taxpayer?.firstName ?? 'Jane',
      lastName: partial.taxpayer?.lastName ?? 'Doe',
      ssn: partial.taxpayer?.ssn ?? '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: (partial.taxpayer as any)?.address ?? {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL',
        zip: '62701',
      },
    },
    dependents: [],
    deductions: { strategy: 'standard' as const },
    ...overrides,
  } as any;
}

// ---------------------------------------------------------------------------
// Scenario 1: W-2 single filer
// ---------------------------------------------------------------------------
describe('E2E: W-2 single filer', () => {
  it('produces correct tax result from parsed documents to final calculation', () => {
    const initialProfile = buildInitialProfile(w2SingleFiler as any);

    // Profile builder should extract taxpayer info from the W-2
    expect(initialProfile.taxpayer?.firstName).toBe('Jane');
    expect(initialProfile.taxpayer?.lastName).toBe('Doe');
    expect(initialProfile.income.wages).toHaveLength(1);
    expect(initialProfile.income.wages[0].wages).toBe(75000);

    // Complete the profile with user answers
    const profile = completeProfile(initialProfile);
    const result = calculateTaxReturn(profile);

    // Basic sanity checks
    expect(result.totalTax).toBeGreaterThan(0);
    expect(result.totalWithheld).toBe(12000);
    expect(result.forms.some(f => f.formId === '1040')).toBe(true);
    expect(result.summary).toBeTruthy();

    // Taxable income = 75000 - 15000 (standard deduction) = 60000
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const taxableIncome = form1040.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(60000);

    // Tax on $60,000 single:
    // 10% on 11925 = 1192.50
    // 12% on 36550 = 4386.00
    // 22% on 11525 = 2535.50
    // Total = 8114.00
    const tax = form1040.lineItems.find(l => l.line === '1040.line16');
    expect(tax?.value).toBeCloseTo(8114);

    // Refund = 12000 - 8114 = 3886
    expect(result.totalRefundOrOwed).toBeCloseTo(3886);
  });
});

// ---------------------------------------------------------------------------
// Scenario 2: Married filing jointly with two W-2s
// ---------------------------------------------------------------------------
describe('E2E: married filing jointly with two W-2s', () => {
  it('merges two W-2s and computes MFJ taxes correctly', () => {
    const initialProfile = buildInitialProfile(w2MarriedJoint as any);

    // Both W-2s should be in the wages array
    expect(initialProfile.income.wages).toHaveLength(2);

    // Taxpayer info should come from the first W-2
    expect(initialProfile.taxpayer?.firstName).toBe('Jane');

    const profile = completeProfile(initialProfile, {
      filingStatus: 'married-filing-jointly',
      spouse: {
        firstName: 'John',
        lastName: 'Doe',
        ssn: '987-65-4321',
        dateOfBirth: '1988-06-15',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
    });

    const result = calculateTaxReturn(profile);

    // Total wages = 85000 + 65000 = 150000
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const wages = form1040.lineItems.find(l => l.line === '1040.line1a');
    expect(wages?.value).toBe(150000);

    // MFJ standard deduction = 30000
    const deduction = form1040.lineItems.find(l => l.line === '1040.line12');
    expect(deduction?.value).toBe(30000);

    // Taxable income = 150000 - 30000 = 120000
    const taxableIncome = form1040.lineItems.find(l => l.line === '1040.line15');
    expect(taxableIncome?.value).toBe(120000);

    // Total withholding = 14000 + 10000 = 24000
    expect(result.totalWithheld).toBe(24000);
    expect(result.totalTax).toBeGreaterThan(0);
    expect(result.summary).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Scenario 3: Self-employed freelancer (1099-NEC)
// ---------------------------------------------------------------------------
describe('E2E: self-employed freelancer (1099-NEC)', () => {
  it('computes self-employment tax and income tax from 1099-NEC docs', () => {
    const initialProfile = buildInitialProfile(nec1099Freelancer as any);

    // Should have two self-employment entries, no wages
    expect(initialProfile.income.selfEmployment).toHaveLength(2);
    expect(initialProfile.income.wages).toHaveLength(0);

    // No taxpayer info from 1099-NEC docs — missing fields should reflect this
    expect(initialProfile.missingFields).toContain('taxpayer');

    const profile = completeProfile(initialProfile, {
      taxpayer: {
        firstName: 'Sam',
        lastName: 'Smith',
        ssn: '555-66-7777',
        dateOfBirth: '1985-03-20',
        address: { street: '456 Oak Ave', city: 'Portland', state: 'OR', zip: '97201' },
      },
    });

    const result = calculateTaxReturn(profile);

    // Total SE income = 60000 + 25000 = 85000
    const schedC = result.forms.find(f => f.formId === 'scheduleC');
    expect(schedC).toBeDefined();
    const netProfit = schedC?.lineItems.find(l => l.line === 'scheduleC.line31');
    expect(netProfit?.value).toBe(85000);

    // Schedule 1 should include the SE income
    const sched1 = result.forms.find(f => f.formId === 'schedule1');
    expect(sched1).toBeDefined();

    // AGI should be less than 85000 due to deductible half of SE tax
    const form1040 = result.forms.find(f => f.formId === '1040')!;
    const agi = form1040.lineItems.find(l => l.line === '1040.line11');
    expect(agi!.value).toBeLessThan(85000);

    // No withholding from 1099-NEC, so should owe taxes
    expect(result.totalWithheld).toBe(0);
    expect(result.totalRefundOrOwed).toBeLessThan(0);
    expect(result.summary).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Scenario 4: W-2 + interest + dividends (1099-INT + 1099-DIV)
// ---------------------------------------------------------------------------
describe('E2E: W-2 with interest and dividends', () => {
  it('includes 1099-INT and 1099-DIV income in the calculation', () => {
    const initialProfile = buildInitialProfile(interestDividends as any);

    // Should have one W-2, one interest, one dividend entry
    expect(initialProfile.income.wages).toHaveLength(1);
    expect(initialProfile.income.interest).toHaveLength(1);
    expect(initialProfile.income.dividends).toHaveLength(1);

    const profile = completeProfile(initialProfile);
    const result = calculateTaxReturn(profile);

    const form1040 = result.forms.find(f => f.formId === '1040')!;

    // Wages = 50000
    const wages = form1040.lineItems.find(l => l.line === '1040.line1a');
    expect(wages?.value).toBe(50000);

    // Interest = 1500
    const interest = form1040.lineItems.find(l => l.line === '1040.line2b');
    expect(interest?.value).toBe(1500);

    // Ordinary dividends = 3000
    const dividends = form1040.lineItems.find(l => l.line === '1040.line3b');
    expect(dividends?.value).toBe(3000);

    // Total income = 50000 + 1500 + 3000 = 54500
    const totalIncome = form1040.lineItems.find(l => l.line === '1040.line9');
    expect(totalIncome?.value).toBe(54500);

    // Schedule B should be generated
    const schedB = result.forms.find(f => f.formId === 'scheduleB');
    expect(schedB).toBeDefined();

    expect(result.totalWithheld).toBe(8000);
    expect(result.totalTax).toBeGreaterThan(0);
    expect(result.summary).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Scenario 5: Summary writer produces valid output
// ---------------------------------------------------------------------------
describe('E2E: summary writer', () => {
  it('writes a readable summary file from a tax result', async () => {
    const initialProfile = buildInitialProfile(w2SingleFiler as any);
    const profile = completeProfile(initialProfile);
    const result = calculateTaxReturn(profile);

    const tmpDir = path.join(__dirname, '..', '..', 'tmp-test-output');
    await fs.mkdir(tmpDir, { recursive: true });
    const outputPath = path.join(tmpDir, 'test-summary.txt');

    try {
      await writeSummary(result, outputPath);

      const content = await fs.readFile(outputPath, 'utf-8');

      // Verify the summary contains expected sections
      expect(content).toContain('TAX RETURN SUMMARY');
      expect(content).toContain('INCOME');
      expect(content).toContain('DEDUCTIONS');
      expect(content).toContain('TAX COMPUTATION');
      expect(content).toContain('LINE-BY-LINE DETAIL');
      expect(content).toContain('1040');

      // Should contain dollar amounts
      expect(content).toMatch(/\$[\d,]+\.\d{2}/);

      // Should show either REFUND or AMOUNT OWED
      const hasRefund = content.includes('REFUND');
      const hasOwed = content.includes('AMOUNT OWED');
      expect(hasRefund || hasOwed).toBe(true);
    } finally {
      // Clean up
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
