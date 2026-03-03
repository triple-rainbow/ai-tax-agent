import { describe, it, expect } from 'vitest';
import taxRules2025 from '../../tax-rules/2025.json';

describe('2025 tax rules data', () => {
  it('has standard deductions for all filing statuses', () => {
    expect(taxRules2025.standardDeduction).toHaveProperty('single');
    expect(taxRules2025.standardDeduction).toHaveProperty('married-filing-jointly');
    expect(taxRules2025.standardDeduction).toHaveProperty('married-filing-separately');
    expect(taxRules2025.standardDeduction).toHaveProperty('head-of-household');
    expect(taxRules2025.standardDeduction).toHaveProperty('qualifying-surviving-spouse');
  });

  it('has tax brackets for all filing statuses', () => {
    const statuses = ['single', 'married-filing-jointly', 'married-filing-separately', 'head-of-household'];
    for (const status of statuses) {
      const brackets = taxRules2025.brackets[status];
      expect(brackets.length).toBeGreaterThan(0);
      expect(brackets[0].rate).toBe(0.10);
    }
  });

  it('has SALT cap', () => {
    expect(taxRules2025.saltCap.single).toBe(40000);
    expect(taxRules2025.saltCap['married-filing-separately']).toBe(20000);
  });

  it('has social security wage base', () => {
    expect(taxRules2025.socialSecurityWageBase).toBeGreaterThan(0);
  });
});
