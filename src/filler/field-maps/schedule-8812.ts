import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule 8812 PDF.
 * Verified via inspect-pdf-fields.ts against f1040s8-2025.pdf.
 */
const SCHEDULE_8812_FIELD_MAP: Record<string, string> = {
  // Part I (Page 1)
  'schedule8812.line1':  'topmostSubform[0].Page1[0].f1_3[0]',                      // AGI
  'schedule8812.line2d': 'topmostSubform[0].Page1[0].f1_7[0]',                      // Excluded income
  'schedule8812.line3':  'topmostSubform[0].Page1[0].f1_8[0]',                      // Modified AGI
  'schedule8812.line4':  'topmostSubform[0].Page1[0].f1_9[0]',                      // Number of qualifying children
  'schedule8812.line5':  'topmostSubform[0].Page1[0].f1_10[0]',                     // Line 4 × $2,200
  'schedule8812.line6':  'topmostSubform[0].Page1[0].Line6ReadOrder[0].f1_11[0]',   // Number of other dependents
  'schedule8812.line7':  'topmostSubform[0].Page1[0].f1_12[0]',                     // Line 6 × $500
  'schedule8812.line8':  'topmostSubform[0].Page1[0].f1_13[0]',                     // Add lines 5 and 7
  'schedule8812.line9':  'topmostSubform[0].Page1[0].f1_14[0]',                     // Phaseout threshold
  'schedule8812.line10': 'topmostSubform[0].Page1[0].f1_15[0]',                     // Excess over phaseout
  'schedule8812.line11': 'topmostSubform[0].Page1[0].f1_16[0]',                     // 5% phaseout reduction
  'schedule8812.line12': 'topmostSubform[0].Page1[0].f1_17[0]',                     // Comparison
  'schedule8812.line13': 'topmostSubform[0].Page1[0].f1_18[0]',                     // Credit Limit Worksheet A
  'schedule8812.line14': 'topmostSubform[0].Page1[0].f1_19[0]',                     // CTC → 1040 line 19

  // Part II-A (Page 2)
  'schedule8812.line16a': 'topmostSubform[0].Page2[0].f2_2[0]',                     // Subtract line 14 from 8
  'schedule8812.line16b': 'topmostSubform[0].Page2[0].f2_3[0]',                     // Qualifying children × $1,700
  'schedule8812.line17':  'topmostSubform[0].Page2[0].f2_4[0]',                     // Smaller of 16a or 16b
  'schedule8812.line18a': 'topmostSubform[0].Page2[0].f2_5[0]',                     // Earned income
  'schedule8812.line19':  'topmostSubform[0].Page2[0].f2_8[0]',                     // Earned income minus $2,500
  'schedule8812.line20':  'topmostSubform[0].Page2[0].f2_9[0]',                     // 15% of line 19

  // Part II-B (Page 2)
  'schedule8812.line21':  'topmostSubform[0].Page2[0].f2_10[0]',                    // Withheld SS/Medicare
  'schedule8812.line22':  'topmostSubform[0].Page2[0].f2_11[0]',                    // Schedule 1/2 amounts
  'schedule8812.line23':  'topmostSubform[0].Page2[0].f2_12[0]',                    // Add 21 and 22
  'schedule8812.line24':  'topmostSubform[0].Page2[0].f2_13[0]',                    // 1040 amounts
  'schedule8812.line25':  'topmostSubform[0].Page2[0].f2_14[0]',                    // Subtract 24 from 23
  'schedule8812.line26':  'topmostSubform[0].Page2[0].f2_15[0]',                    // Larger of 20 or 25

  // Part II-C (Page 2)
  'schedule8812.line27':  'topmostSubform[0].Page2[0].f2_16[0]',                    // ACTC → 1040 line 28
};

export function mapSchedule8812ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = SCHEDULE_8812_FIELD_MAP[item.line];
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

export function getSchedule8812FieldMap(): Record<string, string> {
  return { ...SCHEDULE_8812_FIELD_MAP };
}
