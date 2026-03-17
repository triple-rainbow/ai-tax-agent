import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule H PDF.
 * Verified via inspect-pdf-fields.ts against f1040sh-2025.pdf.
 */
const SCHEDULE_H_FIELD_MAP: Record<string, string> = {
  // Page 1
  'scheduleH.line1':  'topmostSubform[0].Page1[0].f1_4[0]',     // Cash wages
  'scheduleH.line2':  'topmostSubform[0].Page1[0].f1_5[0]',     // Social security taxes
  'scheduleH.line3':  'topmostSubform[0].Page1[0].f1_6[0]',     // Medicare wages
  'scheduleH.line4':  'topmostSubform[0].Page1[0].f1_7[0]',     // Medicare taxes
  'scheduleH.line5':  'topmostSubform[0].Page1[0].f1_8[0]',     // Additional Medicare
  'scheduleH.line6':  'topmostSubform[0].Page1[0].f1_9[0]',     // Total SS/Medicare
  'scheduleH.line7':  'topmostSubform[0].Page1[0].f1_10[0]',    // Federal income tax withheld
  'scheduleH.line8':  'topmostSubform[0].Page1[0].f1_11[0]',    // Total household employment taxes

  // Page 2
  'scheduleH.line15': 'topmostSubform[0].Page2[0].f2_1[0]',     // FUTA wages
  'scheduleH.line16': 'topmostSubform[0].Page2[0].f2_2[0]',     // FUTA tax
  'scheduleH.line24': 'topmostSubform[0].Page2[0].f2_3[0]',     // State unemployment contributions
  'scheduleH.line25': 'topmostSubform[0].Page2[0].f2_25[0]',    // FUTA tax after credit
  'scheduleH.line26': 'topmostSubform[0].Page2[0].f2_26[0]',    // Total household employment taxes
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule H.
 */
export function mapScheduleHToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_H_FIELD_MAP[item.line];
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

export function getScheduleHFieldMap(): Record<string, string> {
  return { ...SCHEDULE_H_FIELD_MAP };
}
