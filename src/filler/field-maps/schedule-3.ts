import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule 3 PDF.
 * Verified via inspect-pdf-fields.ts against f1040s3-2025.pdf.
 *
 * All fields use prefix: topmostSubform[0].Page1[0].
 */
const SCHEDULE_3_FIELD_MAP: Record<string, string> = {
  // Part I: Nonrefundable Credits
  'schedule3.line1':  'topmostSubform[0].Page1[0].f1_03[0]',                          // Foreign tax credit
  'schedule3.line2':  'topmostSubform[0].Page1[0].f1_04[0]',                          // Child and dependent care
  'schedule3.line3':  'topmostSubform[0].Page1[0].f1_05[0]',                          // Education credits (Form 8863)
  'schedule3.line4':  'topmostSubform[0].Page1[0].f1_06[0]',                          // Retirement savings credit
  'schedule3.line5a': 'topmostSubform[0].Page1[0].f1_07[0]',                          // Residential clean energy credit
  'schedule3.line5b': 'topmostSubform[0].Page1[0].f1_08[0]',                          // Energy efficient home improvement
  'schedule3.line6a': 'topmostSubform[0].Page1[0].Line6a_ReadOrder[0].f1_09[0]',      // General business credit
  'schedule3.line6b': 'topmostSubform[0].Page1[0].f1_10[0]',                          // Prior year minimum tax credit
  'schedule3.line6c': 'topmostSubform[0].Page1[0].f1_11[0]',                          // Adoption credit
  'schedule3.line6d': 'topmostSubform[0].Page1[0].f1_12[0]',                          // Credit for elderly or disabled
  'schedule3.line6e': 'topmostSubform[0].Page1[0].f1_13[0]',                          // Reserved
  'schedule3.line6f': 'topmostSubform[0].Page1[0].f1_14[0]',                          // Clean vehicle credit
  'schedule3.line6g': 'topmostSubform[0].Page1[0].f1_15[0]',                          // Mortgage interest credit
  'schedule3.line6h': 'topmostSubform[0].Page1[0].f1_16[0]',                          // DC first-time homebuyer credit
  'schedule3.line6i': 'topmostSubform[0].Page1[0].f1_17[0]',                          // Qualified electric vehicle credit
  'schedule3.line6j': 'topmostSubform[0].Page1[0].f1_18[0]',                          // Alt fuel vehicle refueling credit
  'schedule3.line6k': 'topmostSubform[0].Page1[0].f1_19[0]',                          // Tax credit bonds
  'schedule3.line6l': 'topmostSubform[0].Page1[0].f1_20[0]',                          // Form 8978 line 14
  'schedule3.line6m': 'topmostSubform[0].Page1[0].f1_21[0]',                          // Previously owned clean vehicles
  'schedule3.line6z': 'topmostSubform[0].Page1[0].Line6z_ReadOrder[0].f2_22[0]',      // Other nonrefundable credits
  'schedule3.line7':  'topmostSubform[0].Page1[0].f1_23[0]',                          // Total other nonrefundable credits
  'schedule3.line8':  'topmostSubform[0].Page1[0].f1_24[0]',                          // Total → 1040 line 20

  // Part II: Other Payments and Refundable Credits
  'schedule3.line9':  'topmostSubform[0].Page1[0].f1_25[0]',                          // Net premium tax credit
  'schedule3.line10': 'topmostSubform[0].Page1[0].f1_26[0]',                          // Amount paid with extension
  'schedule3.line11': 'topmostSubform[0].Page1[0].f1_27[0]',                          // Excess SS/RRTA withheld
  'schedule3.line12': 'topmostSubform[0].Page1[0].f1_28[0]',                          // Credit for federal tax on fuels
  'schedule3.line13a': 'topmostSubform[0].Page1[0].f1_29[0]',                         // Form 2439
  'schedule3.line13b': 'topmostSubform[0].Page1[0].Line13_ReadOrder[0].f1_30[0]',     // Section 1341 credit
  'schedule3.line13c': 'topmostSubform[0].Page1[0].f1_31[0]',                         // Net elective payment election
  'schedule3.line13d': 'topmostSubform[0].Page1[0].f1_32[0]',                         // Deferred amount of net 965 tax
  'schedule3.line13z': 'topmostSubform[0].Page1[0].Line13z_ReadOrder[0].f1_34[0]',    // Other refundable credits
  'schedule3.line14': 'topmostSubform[0].Page1[0].f1_35[0]',                          // Total other payments
  'schedule3.line15': 'topmostSubform[0].Page1[0].f1_36[0]',                          // Total → 1040 line 31
};

export function mapSchedule3ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = SCHEDULE_3_FIELD_MAP[item.line];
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

export function getSchedule3FieldMap(): Record<string, string> {
  return { ...SCHEDULE_3_FIELD_MAP };
}
