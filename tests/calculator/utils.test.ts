import { describe, it, expect } from 'vitest';
import { calculateBracketTax, lineItem, normalizeBrackets } from '../../src/calculator/utils.js';

describe('calculateBracketTax', () => {
  it('computes tax for income in the first bracket only', () => {
    // 10% on $10,000
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
    ];
    expect(calculateBracketTax(10000, brackets)).toBeCloseTo(1000);
  });

  it('computes tax across multiple brackets', () => {
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
    ];
    // 10% on 11925 = 1192.50, 12% on (20000-11925)=8075 = 969
    expect(calculateBracketTax(20000, brackets)).toBeCloseTo(2161.50);
  });

  it('returns 0 for 0 income', () => {
    const brackets = [{ min: 0, max: 11925, rate: 0.10 }];
    expect(calculateBracketTax(0, brackets)).toBe(0);
  });

  it('computes tax across all 2025 single brackets', () => {
    // Full 2025 single brackets (already normalized/continuous)
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
      { min: 48475, max: 103350, rate: 0.22 },
      { min: 103350, max: 197300, rate: 0.24 },
      { min: 197300, max: 250525, rate: 0.32 },
      { min: 250525, max: 626350, rate: 0.35 },
      { min: 626350, max: Infinity, rate: 0.37 },
    ];
    // $60,000 taxable income:
    // 10% on 11925 = 1192.50
    // 12% on (48475-11925)=36550 = 4386
    // 22% on (60000-48475)=11525 = 2535.50
    // total = 8114
    expect(calculateBracketTax(60000, brackets)).toBeCloseTo(8114);
  });

  it('handles income exactly at bracket boundary', () => {
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
    ];
    // exactly 11925 should only be taxed at 10%
    expect(calculateBracketTax(11925, brackets)).toBeCloseTo(1192.50);
  });

  it('handles very high income with Infinity max', () => {
    const brackets = [
      { min: 0, max: 100000, rate: 0.10 },
      { min: 100000, max: Infinity, rate: 0.20 },
    ];
    expect(calculateBracketTax(200000, brackets)).toBeCloseTo(30000);
  });

  it('handles negative income gracefully', () => {
    const brackets = [{ min: 0, max: 11925, rate: 0.10 }];
    expect(calculateBracketTax(-5000, brackets)).toBe(0);
  });
});

describe('normalizeBrackets', () => {
  it('converts JSON brackets with gaps and null max to continuous ranges', () => {
    const raw = [
      { rate: 0.10, min: 0, max: 11925 },
      { rate: 0.12, min: 11926, max: 48475 },
      { rate: 0.22, min: 48476, max: 103350 },
      { rate: 0.37, min: 626351, max: null },
    ];
    const normalized = normalizeBrackets(raw as any);
    expect(normalized[0]).toEqual({ rate: 0.10, min: 0, max: 11925 });
    // second bracket min should be adjusted to close the gap
    expect(normalized[1].min).toBe(11925);
    expect(normalized[1].max).toBe(48475);
    expect(normalized[2].min).toBe(48475);
    // null max should become Infinity
    expect(normalized[3].max).toBe(Infinity);
  });
});

describe('lineItem', () => {
  it('creates a line item with rounded value', () => {
    const item = lineItem('1040.line1', 1234.567, 'Wages');
    expect(item.line).toBe('1040.line1');
    expect(item.value).toBe(1234.57);
    expect(item.label).toBe('Wages');
  });

  it('includes derivedFrom when provided', () => {
    const item = lineItem('1040.line9', 100, 'Total income', ['1040.line1', '1040.line2b']);
    expect(item.derivedFrom).toEqual(['1040.line1', '1040.line2b']);
  });
});
