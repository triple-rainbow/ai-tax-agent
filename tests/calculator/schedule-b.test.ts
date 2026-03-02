import { describe, it, expect } from 'vitest';
import { calculateScheduleB } from '../../src/calculator/schedule-b.js';

describe('Schedule B', () => {
  it('sums interest income from multiple 1099-INT', () => {
    const profile = {
      income: {
        interest: [
          { payerName: 'Bank A', interestIncome: 500, federalWithheld: 0 },
          { payerName: 'Bank B', interestIncome: 300, federalWithheld: 0 },
        ],
        dividends: [],
      },
    };
    const result = calculateScheduleB(profile as any);
    const totalInterest = result.lineItems.find(l => l.line === 'scheduleB.line4');
    expect(totalInterest?.value).toBe(800);
  });

  it('sums ordinary dividends from multiple 1099-DIV', () => {
    const profile = {
      income: {
        interest: [],
        dividends: [
          { payerName: 'Fund A', ordinaryDividends: 1000, qualifiedDividends: 800 },
          { payerName: 'Fund B', ordinaryDividends: 500, qualifiedDividends: 200 },
        ],
      },
    };
    const result = calculateScheduleB(profile as any);
    const totalDividends = result.lineItems.find(l => l.line === 'scheduleB.line6');
    expect(totalDividends?.value).toBe(1500);
  });

  it('returns empty lineItems when no interest or dividends', () => {
    const profile = {
      income: {
        interest: [],
        dividends: [],
      },
    };
    const result = calculateScheduleB(profile as any);
    expect(result.lineItems).toHaveLength(0);
  });

  it('tracks qualified dividends separately', () => {
    const profile = {
      income: {
        interest: [],
        dividends: [
          { payerName: 'Fund A', ordinaryDividends: 1000, qualifiedDividends: 800 },
          { payerName: 'Fund B', ordinaryDividends: 500, qualifiedDividends: 200 },
        ],
      },
    };
    const result = calculateScheduleB(profile as any);
    const qualifiedDivs = result.lineItems.find(l => l.line === 'scheduleB.qualifiedDividends');
    expect(qualifiedDivs?.value).toBe(1000);
  });

  it('handles single 1099-INT', () => {
    const profile = {
      income: {
        interest: [{ payerName: 'Bank A', interestIncome: 1234.56 }],
        dividends: [],
      },
    };
    const result = calculateScheduleB(profile as any);
    expect(result.lineItems.find(l => l.line === 'scheduleB.line4')?.value).toBe(1234.56);
  });
});
