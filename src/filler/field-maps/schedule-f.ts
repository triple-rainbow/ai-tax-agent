import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule F PDF.
 * Verified via inspect-pdf-fields.ts against f1040sf-2025.pdf.
 */
const SCHEDULE_F_FIELD_MAP: Record<string, string> = {
  'scheduleF.line9':  'topmostSubform[0].Page1[0].f1_18[0]',    // Gross income
  'scheduleF.line33': 'topmostSubform[0].Page1[0].f1_57[0]',    // Total expenses
  'scheduleF.line34': 'topmostSubform[0].Page1[0].f1_58[0]',    // Net profit/loss
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule F.
 */
export function mapScheduleFToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_F_FIELD_MAP[item.line];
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

export function getScheduleFFieldMap(): Record<string, string> {
  return { ...SCHEDULE_F_FIELD_MAP };
}
