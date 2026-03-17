import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule EI PDF.
 * Verified via inspect-pdf-fields.ts against f1040sei-2025.pdf.
 */
const SCHEDULE_EI_FIELD_MAP: Record<string, string> = {
  // Child 1
  'scheduleEI.child1.firstName':    'topmostSubform[0].Page1[0].f1_03[0]',
  'scheduleEI.child1.lastName':     'topmostSubform[0].Page1[0].f1_04[0]',
  'scheduleEI.child1.ssn':          'topmostSubform[0].Page1[0].f1_05[0]',
  'scheduleEI.child1.year':         'topmostSubform[0].Page1[0].Year1_ReadOrder[0].f1_09[0]',
  'scheduleEI.child1.relationship': 'topmostSubform[0].Page1[0].f1_21[0]',
  'scheduleEI.child1.months':       'topmostSubform[0].Page1[0].Line6_Child1_ReadOrder[0].f1_24[0]',

  // Child 2
  'scheduleEI.child2.firstName':    'topmostSubform[0].Page1[0].f1_06[0]',
  'scheduleEI.child2.lastName':     'topmostSubform[0].Page1[0].f1_07[0]',
  'scheduleEI.child2.ssn':          'topmostSubform[0].Page1[0].f1_08[0]',
  'scheduleEI.child2.year':         'topmostSubform[0].Page1[0].Year2_ReadOrder[0].f1_13[0]',
  'scheduleEI.child2.relationship': 'topmostSubform[0].Page1[0].f1_22[0]',
  'scheduleEI.child2.months':       'topmostSubform[0].Page1[0].Line6_Child2_ReadOrder[0].f1_25[0]',

  // Child 3
  'scheduleEI.child3.firstName':    'topmostSubform[0].Page1[0].f1_17[0]',
  'scheduleEI.child3.lastName':     'topmostSubform[0].Page1[0].f1_18[0]',
  'scheduleEI.child3.ssn':          'topmostSubform[0].Page1[0].f1_19[0]',
  'scheduleEI.child3.relationship': 'topmostSubform[0].Page1[0].f1_23[0]',
  'scheduleEI.child3.months':       'topmostSubform[0].Page1[0].f1_26[0]',
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule EI.
 */
export function mapScheduleEIToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_EI_FIELD_MAP[item.line];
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

export function getScheduleEIFieldMap(): Record<string, string> {
  return { ...SCHEDULE_EI_FIELD_MAP };
}
