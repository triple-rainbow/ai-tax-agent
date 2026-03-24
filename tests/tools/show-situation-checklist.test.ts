import { describe, it, expect } from 'vitest';
import { reconcileSituations, SITUATION_EXPLANATIONS } from '../../src/tools/show-situation-checklist.js';
import { DEFAULT_TAX_SITUATIONS, type TaxSituation } from '../../src/agent/state.js';

describe('reconcileSituations', () => {
  const situations: TaxSituation[] = [
    { id: 'mortgage', label: 'Mortgage interest', selected: false },
    { id: 'donations', label: 'Charitable donations', selected: true },
    { id: 'salt', label: 'SALT', selected: true },
  ];

  it('marks newly selected items as selected', () => {
    const result = reconcileSituations(situations, ['mortgage', 'donations', 'salt']);
    expect(result.find(s => s.id === 'mortgage')!.selected).toBe(true);
  });

  it('keeps already-selected items selected', () => {
    const result = reconcileSituations(situations, ['donations', 'salt']);
    expect(result.find(s => s.id === 'donations')!.selected).toBe(true);
  });

  it('deselects items not in selection', () => {
    const result = reconcileSituations(situations, ['mortgage']);
    expect(result.find(s => s.id === 'donations')!.selected).toBe(false);
    expect(result.find(s => s.id === 'salt')!.selected).toBe(false);
  });
});

describe('SITUATION_EXPLANATIONS', () => {
  it('has an explanation for every default tax situation', () => {
    for (const situation of DEFAULT_TAX_SITUATIONS) {
      expect(SITUATION_EXPLANATIONS[situation.id]).toBeTruthy();
    }
  });

  it('does not include unsupported marketplace insurance', () => {
    expect(DEFAULT_TAX_SITUATIONS.some((s) => s.id === 'marketplace_insurance')).toBe(false);
    expect(SITUATION_EXPLANATIONS.marketplace_insurance).toBeUndefined();
  });
});
