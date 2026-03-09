import { describe, it, expect } from 'vitest';
import { formatProgress } from '../../src/tools/show-progress.js';
import type { FilingFormStatus, TaxSituation } from '../../src/agent/state.js';

describe('formatProgress', () => {
  it('shows completion percentage', () => {
    const status: FilingFormStatus = {
      form1040: [
        { line: '1040.line1', label: 'Wages', status: 'filled', value: 50000 },
        { line: '1040.line9', label: 'Total income', status: 'missing' },
      ],
      schedules: {}, completionPct: 50, validationErrors: [],
    };
    expect(formatProgress(status, [])).toContain('50%');
  });

  it('lists missing lines', () => {
    const status: FilingFormStatus = {
      form1040: [{ line: '1040.line9', label: 'Total income', status: 'missing' }],
      schedules: {}, completionPct: 0, validationErrors: [],
    };
    const output = formatProgress(status, []);
    expect(output).toContain('1040.line9');
    expect(output).toContain('missing');
  });

  it('shows validation errors', () => {
    const status: FilingFormStatus = {
      form1040: [], schedules: {}, completionPct: 100,
      validationErrors: ['AGI exceeds total income'],
    };
    expect(formatProgress(status, [])).toContain('AGI exceeds total income');
  });

  it('shows situation progress', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 50, validationErrors: [] };
    const situations: TaxSituation[] = [
      { id: 'mortgage', label: 'Mortgage interest', selected: true, processed: true },
      { id: 'donations', label: 'Charitable donations', selected: true, processed: false },
      { id: 'salt', label: 'SALT', selected: false, processed: false },
    ];
    const output = formatProgress(status, situations);
    expect(output).toContain('Mortgage interest');
    expect(output).toContain('Charitable donations');
    expect(output).not.toContain('SALT');
  });
});
