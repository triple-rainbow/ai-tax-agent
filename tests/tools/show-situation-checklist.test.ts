import { describe, it, expect } from 'vitest';
import { reconcileSituations } from '../../src/tools/show-situation-checklist.js';
import type { TaxSituation } from '../../src/agent/state.js';

describe('reconcileSituations', () => {
  const situations: TaxSituation[] = [
    { id: 'mortgage', label: 'Mortgage interest', selected: false, processed: false },
    { id: 'donations', label: 'Charitable donations', selected: true, processed: true },
    { id: 'salt', label: 'SALT', selected: true, processed: false },
  ];

  it('marks newly selected items as selected + unprocessed', () => {
    const result = reconcileSituations(situations, ['mortgage', 'donations', 'salt']);
    expect(result.find(s => s.id === 'mortgage')!.selected).toBe(true);
    expect(result.find(s => s.id === 'mortgage')!.processed).toBe(false);
  });

  it('preserves processed state for already-selected items', () => {
    const result = reconcileSituations(situations, ['donations', 'salt']);
    expect(result.find(s => s.id === 'donations')!.processed).toBe(true);
  });

  it('deselects and resets items not in selection', () => {
    const result = reconcileSituations(situations, ['mortgage']);
    expect(result.find(s => s.id === 'donations')!.selected).toBe(false);
    expect(result.find(s => s.id === 'donations')!.processed).toBe(false);
  });
});
