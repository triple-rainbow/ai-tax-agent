import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule 1 PDF.
 * Verified via inspect-pdf-fields.ts against f1040s1-2025.pdf.
 */
const SCHEDULE_1_FIELD_MAP: Record<string, string> = {
  // Part I: Additional Income (Page 1)
  'schedule1.line1':  'topmostSubform[0].Page1[0].f1_04[0]',                          // Taxable refunds
  'schedule1.line2a': 'topmostSubform[0].Page1[0].f1_05[0]',                          // Alimony received
  'schedule1.line3':  'topmostSubform[0].Page1[0].f1_07[0]',                          // Business income (Schedule C)
  'schedule1.line4':  'topmostSubform[0].Page1[0].f1_08[0]',                          // Other gains/losses
  'schedule1.line5':  'topmostSubform[0].Page1[0].f1_09[0]',                          // Rental real estate
  'schedule1.line6':  'topmostSubform[0].Page1[0].f1_10[0]',                          // Farm income
  'schedule1.line7':  'topmostSubform[0].Page1[0].f1_12[0]',                          // Unemployment
  'schedule1.line8a': 'topmostSubform[0].Page1[0].Line8a_ReadOrder[0].f1_13[0]',      // Net operating loss
  'schedule1.line8b': 'topmostSubform[0].Page1[0].f1_14[0]',                          // Gambling
  'schedule1.line8z': 'topmostSubform[0].Page1[0].f1_36[0]',                          // Other income (8z amount)
  'schedule1.line9':  'topmostSubform[0].Page1[0].f1_37[0]',                          // Total other income
  'schedule1.line10': 'topmostSubform[0].Page1[0].f1_38[0]',                          // Total additional income

  // Part II: Adjustments to Income (Page 2)
  'schedule1.line11': 'topmostSubform[0].Page2[0].f2_01[0]',                          // Educator expenses
  'schedule1.line12': 'topmostSubform[0].Page2[0].f2_02[0]',                          // Certain business expenses
  'schedule1.line13': 'topmostSubform[0].Page2[0].f2_03[0]',                          // HSA deduction
  'schedule1.line14': 'topmostSubform[0].Page2[0].f2_04[0]',                          // Moving expenses
  'schedule1.line15': 'topmostSubform[0].Page2[0].f2_05[0]',                          // Deductible SE tax
  'schedule1.line16': 'topmostSubform[0].Page2[0].f2_06[0]',                          // SE SEP/SIMPLE/qualified
  'schedule1.line17': 'topmostSubform[0].Page2[0].f2_07[0]',                          // SE health insurance
  'schedule1.line18': 'topmostSubform[0].Page2[0].f2_08[0]',                          // Early withdrawal penalty
  'schedule1.line19a':'topmostSubform[0].Page2[0].f2_09[0]',                          // Alimony paid
  'schedule1.line20': 'topmostSubform[0].Page2[0].f2_12[0]',                          // IRA deduction
  'schedule1.line21': 'topmostSubform[0].Page2[0].f2_13[0]',                          // Student loan interest
  'schedule1.line25': 'topmostSubform[0].Page2[0].f2_29[0]',                          // Total other adjustments
  'schedule1.line26': 'topmostSubform[0].Page2[0].f2_30[0]',                          // Total adjustments
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule 1.
 * The calculator now emits all intermediate lines (9), so this mapper
 * is a straightforward field-name lookup.
 */
export function mapSchedule1ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_1_FIELD_MAP[item.line];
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

export function getSchedule1FieldMap(): Record<string, string> {
  return { ...SCHEDULE_1_FIELD_MAP };
}
