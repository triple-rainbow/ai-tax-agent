import { describe, it, expect } from 'vitest';
import { calculateLineTool } from '../../src/tools/calculate-line.js';

async function invoke(label: string, operations: any[]) {
  const result = await calculateLineTool.invoke({ label, operations });
  return JSON.parse(result);
}

describe('calculateLineTool', () => {
  it('adds multiple values', async () => {
    const res = await invoke('Total wages', [
      { op: 'add', values: [50000, 12000, 3000] },
    ]);
    expect(res.result).toBe(65000);
    expect(res.label).toBe('Total wages');
  });

  it('subtracts two values', async () => {
    const res = await invoke('AGI', [
      { op: 'subtract', minuend: 75000, subtrahend: 5000 },
    ]);
    expect(res.result).toBe(70000);
  });

  it('multiplies values', async () => {
    const res = await invoke('SE tax base', [
      { op: 'multiply', values: [50000, 0.9235] },
    ]);
    expect(res.result).toBeCloseTo(46175);
  });

  it('computes a proportion', async () => {
    const res = await invoke('Partial year income', [
      { op: 'proportion', amount: 120000, numerator: 6, denominator: 12 },
    ]);
    expect(res.result).toBe(60000);
  });

  it('returns error on division by zero', async () => {
    const res = await invoke('Bad calc', [
      { op: 'proportion', amount: 100, numerator: 1, denominator: 0 },
    ]);
    expect(res.error).toContain('Division by zero');
  });

  it('finds minimum (SALT cap)', async () => {
    const res = await invoke('SALT deduction', [
      { op: 'min', values: [15000, 10000] },
    ]);
    expect(res.result).toBe(10000);
  });

  it('finds maximum', async () => {
    const res = await invoke('Greater of standard or itemized', [
      { op: 'max', values: [15000, 18500] },
    ]);
    expect(res.result).toBe(18500);
  });

  it('rounds to whole dollars', async () => {
    const res = await invoke('Rounded tax', [
      { op: 'round', value: 12345.678, decimals: 0 },
    ]);
    expect(res.result).toBe(12346);
  });

  it('rounds to two decimals', async () => {
    const res = await invoke('Precise amount', [
      { op: 'round', value: 12345.678, decimals: 2 },
    ]);
    expect(res.result).toBe(12345.68);
  });

  it('chains multiple operations', async () => {
    const res = await invoke('Taxable income', [
      { op: 'add', values: [50000, 12000] },
      { op: 'subtract', minuend: 62000, subtrahend: 15000 },
    ]);
    expect(res.steps).toHaveLength(2);
    expect(res.steps[0].result).toBe(62000);
    expect(res.result).toBe(47000);
  });
});
