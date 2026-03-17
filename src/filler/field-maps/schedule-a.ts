import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule A PDF.
 * Verified via inspect-pdf-fields.ts against f1040sa-2025.pdf.
 */
const SCHEDULE_A_FIELD_MAP: Record<string, string> = {
  'scheduleA.line1':  'form1[0].Page1[0].f1_3[0]',                            // Medical and dental expenses
  'scheduleA.line2':  'form1[0].Page1[0].Line2_ReadOrder[0].f1_4[0]',         // AGI
  'scheduleA.line3':  'form1[0].Page1[0].f1_5[0]',                            // 7.5% of AGI
  'scheduleA.line4':  'form1[0].Page1[0].f1_6[0]',                            // Deductible medical expenses
  'scheduleA.line5a': 'form1[0].Page1[0].f1_7[0]',                            // State/local income taxes
  'scheduleA.line5b': 'form1[0].Page1[0].f1_8[0]',                            // Real estate taxes
  'scheduleA.line5c': 'form1[0].Page1[0].f1_9[0]',                            // Personal property taxes
  'scheduleA.line5d': 'form1[0].Page1[0].f1_10[0]',                           // Add 5a-5c
  'scheduleA.line5e': 'form1[0].Page1[0].f1_11[0]',                           // Smaller of 5d or $40,000
  'scheduleA.line7':  'form1[0].Page1[0].f1_14[0]',                           // Total taxes paid
  'scheduleA.line8a': 'form1[0].Page1[0].f1_15[0]',                           // Mortgage interest on 1098
  'scheduleA.line8b': 'form1[0].Page1[0].f1_17[0]',                           // Mortgage interest not on 1098
  'scheduleA.line8c': 'form1[0].Page1[0].f1_18[0]',                           // Points not on 1098
  'scheduleA.line8e': 'form1[0].Page1[0].f1_20[0]',                           // Add 8a-8c
  'scheduleA.line9':  'form1[0].Page1[0].f1_21[0]',                           // Investment interest
  'scheduleA.line10': 'form1[0].Page1[0].f1_22[0]',                           // Total interest paid
  'scheduleA.line11': 'form1[0].Page1[0].f1_23[0]',                           // Gifts by cash or check
  'scheduleA.line12': 'form1[0].Page1[0].f1_24[0]',                           // Other than by cash or check
  'scheduleA.line13': 'form1[0].Page1[0].f1_25[0]',                           // Carryover from prior year
  'scheduleA.line14': 'form1[0].Page1[0].f1_26[0]',                           // Total charitable (add 11-13)
  'scheduleA.line15': 'form1[0].Page1[0].f1_27[0]',                           // Casualty and theft losses
  'scheduleA.line16': 'form1[0].Page1[0].f1_29[0]',                           // Other itemized deductions
  'scheduleA.line17': 'form1[0].Page1[0].f1_30[0]',                           // Total itemized deductions
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule A.
 * The calculator now emits all intermediate lines (5d, 5e, 7, 8a, 8e, 10,
 * 11, 14, 16), so this mapper is a straightforward field-name lookup.
 */
export function mapScheduleAToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_A_FIELD_MAP[item.line];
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

export function getScheduleAFieldMap(): Record<string, string> {
  return { ...SCHEDULE_A_FIELD_MAP };
}
