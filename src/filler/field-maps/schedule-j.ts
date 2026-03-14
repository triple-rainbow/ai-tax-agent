import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule J PDF.
 * Verified via inspect-pdf-fields.ts against f1040sj-2025.pdf.
 */
const SCHEDULE_J_FIELD_MAP: Record<string, string> = {
  // Page 1
  'scheduleJ.line1':  'topmostSubform[0].Page1[0].f1_3[0]',     // Taxable income
  'scheduleJ.line2a': 'topmostSubform[0].Page1[0].f1_4[0]',     // Elected farm income
  'scheduleJ.line3':  'topmostSubform[0].Page1[0].f1_7[0]',     // Subtract line 2a from 1
  'scheduleJ.line4':  'topmostSubform[0].Page1[0].f1_8[0]',     // Figure tax on line 3

  // Page 2
  'scheduleJ.line22': 'topmostSubform[0].Page2[0].f2_5[0]',     // Tax on all taxable income
  'scheduleJ.line23': 'topmostSubform[0].Page2[0].f2_6[0]',     // Income averaging tax
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule J.
 */
export function mapScheduleJToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_J_FIELD_MAP[item.line];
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

export function getScheduleJFieldMap(): Record<string, string> {
  return { ...SCHEDULE_J_FIELD_MAP };
}
