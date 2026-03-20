import type { LineItem } from '../../models/tax-result.js';

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';

const FORM_8606_FIELD_MAP: Record<string, string> = {
  // Header
  'form8606.name': `${P1}.f1_01[0]`,
  'form8606.ssn': `${P1}.f1_02[0]`,

  // Part I
  'form8606.line1': `${P1}.f1_09[0]`,
  'form8606.line2': `${P1}.f1_10[0]`,
  'form8606.line3': `${P1}.f1_11[0]`,
  'form8606.line4': `${P1}.f1_12[0]`,
  'form8606.line5': `${P1}.f1_13[0]`,
  'form8606.line6': `${P1}.f1_14[0]`,
  'form8606.line7': `${P1}.f1_15[0]`,
  'form8606.line8': `${P1}.f1_16[0]`,
  'form8606.line9': `${P1}.f1_17[0]`,
  'form8606.line11': `${P1}.f1_20[0]`,
  'form8606.line12': `${P1}.f1_21[0]`,
  'form8606.line13': `${P1}.f1_22[0]`,
  'form8606.line14': `${P1}.f1_23[0]`,

  // Part I continued
  'form8606.line15a': `${P2}.f2_01[0]`,
  'form8606.line15b': `${P2}.f2_02[0]`,
  'form8606.line15c': `${P2}.f2_03[0]`,

  // Part II
  'form8606.line16': `${P2}.f2_04[0]`,
  'form8606.line17': `${P2}.f2_05[0]`,
  'form8606.line18': `${P2}.f2_06[0]`,

  // Part III
  'form8606.line19': `${P2}.f2_07[0]`,
  'form8606.line20': `${P2}.f2_08[0]`,
  'form8606.line21': `${P2}.f2_09[0]`,
  'form8606.line22': `${P2}.f2_10[0]`,
  'form8606.line23': `${P2}.f2_11[0]`,
  'form8606.line24': `${P2}.f2_12[0]`,
  'form8606.line25a': `${P2}.f2_13[0]`,
  'form8606.line25b': `${P2}.f2_14[0]`,
  'form8606.line25c': `${P2}.f2_15[0]`,
};

export function mapForm8606ToFields(lineItems: LineItem[]): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    if (item.line === 'form8606.line10') {
      const { whole, fractional } = formatDecimalFor8606(item.value);
      result[`${P1}.f1_18[0]`] = whole;
      result[`${P1}.f1_19[0]`] = fractional;
      continue;
    }

    const pdfField = FORM_8606_FIELD_MAP[item.line];
    if (pdfField) {
      result[pdfField] = formatValue(item.value);
    }
  }

  return result;
}

function formatValue(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDecimalFor8606(value: number): { whole: string; fractional: string } {
  const rounded = Math.min(1, Math.max(0, value));
  const [whole, fractional = '000'] = rounded.toFixed(3).split('.');
  return { whole, fractional };
}

export function getForm8606FieldMap(): Record<string, string> {
  return { ...FORM_8606_FIELD_MAP };
}
