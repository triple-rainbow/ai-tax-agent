import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 2210.
 *
 * Supported layout:
 * - Page 1: Part I (lines 1-9)
 * - Page 2: Part III, Section A (lines 10-18) and line 19 penalty total
 *
 * The bundled 2025 PDF uses page 3 for Schedule AI, not the penalty worksheet
 * from the instructions, so we intentionally map only the fields that the
 * current calculator actually produces.
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';

const FORM_2210_FIELD_MAP: Record<string, string> = {
  'form2210.name': `${P1}.f1_1[0]`,
  'form2210.ssn': `${P1}.f1_2[0]`,

  // Part I — Required Annual Payment
  'form2210.line1': `${P1}.f1_3[0]`,
  'form2210.line2': `${P1}.f1_4[0]`,
  'form2210.line3': `${P1}.f1_5[0]`,
  'form2210.line4': `${P1}.f1_6[0]`,
  'form2210.line5': `${P1}.f1_7[0]`,
  'form2210.line6': `${P1}.f1_8[0]`,
  'form2210.line7': `${P1}.f1_9[0]`,
  'form2210.line8': `${P1}.f1_10[0]`,
  'form2210.line9': `${P1}.f1_11[0]`,

  // Part III, Section A — Figure Your Underpayment
  'form2210.secA.line10.q1': `${P2}.SectionATable[0].Line10[0].f2_1[0]`,
  'form2210.secA.line10.q2': `${P2}.SectionATable[0].Line10[0].f2_2[0]`,
  'form2210.secA.line10.q3': `${P2}.SectionATable[0].Line10[0].f2_3[0]`,
  'form2210.secA.line10.q4': `${P2}.SectionATable[0].Line10[0].f2_4[0]`,

  'form2210.secA.line11.q1': `${P2}.SectionATable[0].Line11[0].f2_5[0]`,
  'form2210.secA.line11.q2': `${P2}.SectionATable[0].Line11[0].f2_6[0]`,
  'form2210.secA.line11.q3': `${P2}.SectionATable[0].Line11[0].f2_7[0]`,
  'form2210.secA.line11.q4': `${P2}.SectionATable[0].Line11[0].f2_8[0]`,

  'form2210.secA.line12.q1': `${P2}.SectionATable[0].Line12[0].f2_9[0]`,
  'form2210.secA.line12.q2': `${P2}.SectionATable[0].Line12[0].f2_10[0]`,
  'form2210.secA.line12.q3': `${P2}.SectionATable[0].Line12[0].f2_11[0]`,
  'form2210.secA.line12.q4': `${P2}.SectionATable[0].Line12[0].f2_12[0]`,

  'form2210.secA.line13.q1': `${P2}.SectionATable[0].Line13[0].f2_13[0]`,
  'form2210.secA.line13.q2': `${P2}.SectionATable[0].Line13[0].f2_14[0]`,
  'form2210.secA.line13.q3': `${P2}.SectionATable[0].Line13[0].f2_15[0]`,
  'form2210.secA.line13.q4': `${P2}.SectionATable[0].Line13[0].f2_16[0]`,

  'form2210.secA.line14.q1': `${P2}.SectionATable[0].Line14[0].f2_17[0]`,
  'form2210.secA.line14.q2': `${P2}.SectionATable[0].Line14[0].f2_18[0]`,
  'form2210.secA.line14.q3': `${P2}.SectionATable[0].Line14[0].f2_19[0]`,
  'form2210.secA.line14.q4': `${P2}.SectionATable[0].Line14[0].f2_20[0]`,

  'form2210.secA.line15.q1': `${P2}.SectionATable[0].Line15[0].f2_21[0]`,
  'form2210.secA.line15.q2': `${P2}.SectionATable[0].Line15[0].f2_22[0]`,
  'form2210.secA.line15.q3': `${P2}.SectionATable[0].Line15[0].f2_23[0]`,
  'form2210.secA.line15.q4': `${P2}.SectionATable[0].Line15[0].f2_24[0]`,

  'form2210.secA.line16.q1': `${P2}.SectionATable[0].Line16[0].f2_25[0]`,
  'form2210.secA.line16.q2': `${P2}.SectionATable[0].Line16[0].f2_26[0]`,
  'form2210.secA.line16.q3': `${P2}.SectionATable[0].Line16[0].f2_27[0]`,
  'form2210.secA.line16.q4': `${P2}.SectionATable[0].Line16[0].f2_28[0]`,

  'form2210.secA.line17.q1': `${P2}.SectionATable[0].Line17[0].f2_29[0]`,
  'form2210.secA.line17.q2': `${P2}.SectionATable[0].Line17[0].f2_30[0]`,
  'form2210.secA.line17.q3': `${P2}.SectionATable[0].Line17[0].f2_31[0]`,
  'form2210.secA.line17.q4': `${P2}.SectionATable[0].Line17[0].f2_32[0]`,

  'form2210.secA.line18.q1': `${P2}.SectionATable[0].Line18[0].f2_33[0]`,
  'form2210.secA.line18.q2': `${P2}.SectionATable[0].Line18[0].f2_34[0]`,
  'form2210.secA.line18.q3': `${P2}.SectionATable[0].Line18[0].f2_35[0]`,
  'form2210.secA.line18.q4': `${P2}.SectionATable[0].Line18[0].f2_36[0]`,

  // Part III, Section B summary line shown on page 2
  'form2210.line19': `${P2}.f2_37[0]`,
};

export function mapForm2210ToFields(lineItems: LineItem[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_2210_FIELD_MAP[item.line];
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

export function getForm2210FieldMap(): Record<string, string> {
  return { ...FORM_2210_FIELD_MAP };
}
