import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule E PDF.
 * Verified via inspect-pdf-fields.ts against f1040se-2025.pdf.
 * Maps Property A (column A) and totals only.
 */
const SCHEDULE_E_FIELD_MAP: Record<string, string> = {
  // Page 1 — Property A address
  'scheduleE.propertyA.address': 'topmostSubform[0].Page1[0].Table_Line1a[0].RowA[0].f1_3[0]',

  // Income
  'scheduleE.line3a':  'topmostSubform[0].Page1[0].Table_Income[0].Line3[0].f1_16[0]',      // Rents A
  'scheduleE.line4a':  'topmostSubform[0].Page1[0].Table_Income[0].Line4[0].f1_19[0]',      // Royalties A

  // Expenses (column A only)
  'scheduleE.line5a':  'topmostSubform[0].Page1[0].Table_Expenses[0].Line5[0].f1_22[0]',    // Advertising
  'scheduleE.line6a':  'topmostSubform[0].Page1[0].Table_Expenses[0].Line6[0].f1_25[0]',    // Auto
  'scheduleE.line7a':  'topmostSubform[0].Page1[0].Table_Expenses[0].Line7[0].f1_28[0]',    // Cleaning
  'scheduleE.line8a':  'topmostSubform[0].Page1[0].Table_Expenses[0].Line8[0].f1_31[0]',    // Commissions
  'scheduleE.line9a':  'topmostSubform[0].Page1[0].Table_Expenses[0].Line9[0].f1_34[0]',    // Insurance
  'scheduleE.line10a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line10[0].f1_37[0]',   // Legal
  'scheduleE.line11a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line11[0].f1_40[0]',   // Management
  'scheduleE.line12a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line12[0].f1_43[0]',   // Mortgage
  'scheduleE.line13a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line13[0].f1_46[0]',   // Other interest
  'scheduleE.line14a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line14[0].f1_49[0]',   // Repairs
  'scheduleE.line15a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line15[0].f1_52[0]',   // Supplies
  'scheduleE.line16a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line16[0].f1_55[0]',   // Taxes
  'scheduleE.line17a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line17[0].f1_58[0]',   // Utilities
  'scheduleE.line18a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line18[0].f1_61[0]',   // Depreciation
  'scheduleE.line19a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line19[0].f1_64[0]',   // Other

  // Totals
  'scheduleE.line20a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line20[0].f1_68[0]',   // Total expenses A
  'scheduleE.line21a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line21[0].f1_71[0]',   // Net A
  'scheduleE.line22a': 'topmostSubform[0].Page1[0].Table_Expenses[0].Line22[0].f1_74[0]',   // Deductible loss A

  // Summary
  'scheduleE.line23a': 'topmostSubform[0].Page1[0].f1_77[0]',                               // Net rental income
  'scheduleE.line24':  'topmostSubform[0].Page1[0].f1_80[0]',                               // Income (loss)
  'scheduleE.line25':  'topmostSubform[0].Page1[0].f1_81[0]',                               // Rental losses allowed
  'scheduleE.line26':  'topmostSubform[0].Page1[0].f1_84[0]',                               // Total rental real estate

  // Page 2
  'scheduleE.line41':  'topmostSubform[0].Page2[0].f2_79[0]',                               // Total income/loss
};

/**
 * Maps LineItem[] to Record<pdfFieldName, stringValue> for Schedule E.
 */
export function mapScheduleEToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfField = SCHEDULE_E_FIELD_MAP[item.line];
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

export function getScheduleEFieldMap(): Record<string, string> {
  return { ...SCHEDULE_E_FIELD_MAP };
}
