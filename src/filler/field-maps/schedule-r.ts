import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule R PDF.
 * Verified via inspect-pdf-fields.ts against f1040sr-2025.pdf.
 * Page 2 only.
 */
const SCHEDULE_R_FIELD_MAP: Record<string, string> = {
  'scheduleR.line10':  'topmostSubform[0].Page2[0].f2_1[0]',    // Initial amount
  'scheduleR.line11':  'topmostSubform[0].Page2[0].f2_2[0]',    // Nontaxable SS/RR benefits
  'scheduleR.line12':  'topmostSubform[0].Page2[0].f2_3[0]',    // Nontaxable pensions
  'scheduleR.line13a': 'topmostSubform[0].Page2[0].f2_4[0]',    // Adjusted gross income
  'scheduleR.line13b': 'topmostSubform[0].Page2[0].f2_5[0]',    // Nontaxable SS
  'scheduleR.line13c': 'topmostSubform[0].Page2[0].f2_6[0]',    // Add 13a and 13b
  'scheduleR.line14':  'topmostSubform[0].Page2[0].f2_7[0]',    // Excess amount
  'scheduleR.line15':  'topmostSubform[0].Page2[0].f2_8[0]',    // Subtract line 14 from 13c
  'scheduleR.line16':  'topmostSubform[0].Page2[0].f2_9[0]',    // Subtract line 15 from 12
  'scheduleR.line17':  'topmostSubform[0].Page2[0].f2_10[0]',   // Subtract line 11 from 16
  'scheduleR.line18':  'topmostSubform[0].Page2[0].f2_11[0]',   // Smaller of line 10 or 17
  'scheduleR.line19':  'topmostSubform[0].Page2[0].f2_12[0]',   // Multiply line 18 by 15%
  'scheduleR.line20':  'topmostSubform[0].Page2[0].f2_13[0]',   // Tax liability limit
  'scheduleR.line21':  'topmostSubform[0].Page2[0].f2_14[0]',   // Credits from other forms
  'scheduleR.line22':  'topmostSubform[0].Page2[0].f2_15[0]',   // Credit for elderly/disabled
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule R.
 */
export function mapScheduleRToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_R_FIELD_MAP[item.line];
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

export function getScheduleRFieldMap(): Record<string, string> {
  return { ...SCHEDULE_R_FIELD_MAP };
}
