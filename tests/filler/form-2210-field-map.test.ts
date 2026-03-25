import { describe, it, expect } from 'vitest';
import { getForm2210FieldMap, mapForm2210ToFields } from '../../src/filler/field-maps/form-2210.js';
import type { LineItem } from '../../src/models/tax-result.js';

describe('Form 2210 field map', () => {
  it('maps Part I line 4 and line 19 to the 2025 PDF fields', () => {
    const lineItems: LineItem[] = [
      { line: 'form2210.line4', value: 8500, label: 'Current year tax' },
      { line: 'form2210.line19', value: 167.58, label: 'Estimated tax penalty' },
    ];

    const fields = mapForm2210ToFields(lineItems);

    expect(fields['topmostSubform[0].Page1[0].f1_6[0]']).toBe('8,500');
    expect(fields['topmostSubform[0].Page2[0].f2_37[0]']).toBe('167.58');
  });

  it('returns a copy of the form field mapping', () => {
    const map = getForm2210FieldMap();
    map.test = 'value';

    expect(getForm2210FieldMap().test).toBeUndefined();
  });
});
