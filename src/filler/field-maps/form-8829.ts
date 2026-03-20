import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8829 PDF.
 * Verified via inspect-pdf-fields.ts against f8829-2025.pdf.
 *
 * Single page form:
 *   Header: f1_01 (name), f1_02 (SSN)
 *   Part I: Business use percentage (lines 1-7): f1_03..f1_09
 *   Part II: Expenses (lines 8-36):
 *     Line 8: f1_10
 *     Lines 9-12: table with direct (a) and indirect (b) columns
 *     Lines 13-15: f1_19..f1_21
 *     Lines 16-23: table with direct (a) and indirect (b) columns
 *     Lines 24-36: f1_38..f1_50
 *   Part III: Depreciation (lines 37-42): f1_51..f1_56
 *   Part IV: Carryover (lines 43-44): f1_57..f1_58
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_8829_FIELD_MAP: Record<string, string> = {
  // Header
  'form8829.name': `${P}.f1_01[0]`,
  'form8829.ssn':  `${P}.f1_02[0]`,

  // Part I: Part of Home Used for Business
  'form8829.line1': `${P}.f1_03[0]`,  // Area used regularly and exclusively for business
  'form8829.line2': `${P}.f1_04[0]`,  // Total area of home
  'form8829.line3': `${P}.f1_05[0]`,  // Divide line 1 by line 2
  'form8829.line4': `${P}.f1_06[0]`,  // Daycare facility hours
  'form8829.line5': `${P}.f1_07[0]`,  // Total hours available (8,760)
  'form8829.line6': `${P}.f1_08[0]`,  // Line 4 / line 5
  'form8829.line7': `${P}.f1_09[0]`,  // Business percentage (line 3 × line 6, or line 3)

  // Part II: Figure Your Allowable Deduction
  'form8829.line8': `${P}.Line8_ReadOrder[0].f1_10[0]`,  // Gross income from business use

  // Lines 9-12: direct (a) and indirect (b) columns
  'form8829.line9a':  `${P}.Table_Lines9-12[0].Line9[0].f1_11[0]`,   // Casualty losses (direct)
  'form8829.line9b':  `${P}.Table_Lines9-12[0].Line9[0].f1_12[0]`,   // Casualty losses (indirect)
  'form8829.line10a': `${P}.Table_Lines9-12[0].Line10[0].f1_13[0]`,  // Mortgage interest (direct)
  'form8829.line10b': `${P}.Table_Lines9-12[0].Line10[0].f1_14[0]`,  // Mortgage interest (indirect)
  'form8829.line11a': `${P}.Table_Lines9-12[0].Line11[0].f1_15[0]`,  // Real estate taxes (direct)
  'form8829.line11b': `${P}.Table_Lines9-12[0].Line11[0].f1_16[0]`,  // Real estate taxes (indirect)
  'form8829.line12a': `${P}.Table_Lines9-12[0].Line12[0].f1_17[0]`,  // Add lines 9-11 (direct)
  'form8829.line12b': `${P}.Table_Lines9-12[0].Line12[0].f1_18[0]`,  // Add lines 9-11 (indirect)

  'form8829.line13': `${P}.f1_19[0]`,  // Multiply line 12b by line 7
  'form8829.line14': `${P}.f1_20[0]`,  // Add line 12a and line 13
  'form8829.line15': `${P}.f1_21[0]`,  // Subtract line 14 from line 8 (tentative profit)

  // Lines 16-23: direct (a) and indirect (b) columns
  'form8829.line16a': `${P}.Table_Lines16-23[0].Line16[0].f1_22[0]`,  // Excess mortgage interest (direct)
  'form8829.line16b': `${P}.Table_Lines16-23[0].Line16[0].f1_23[0]`,  // Excess mortgage interest (indirect)
  'form8829.line17a': `${P}.Table_Lines16-23[0].Line17[0].f1_24[0]`,  // Excess real estate taxes (direct)
  'form8829.line17b': `${P}.Table_Lines16-23[0].Line17[0].f1_25[0]`,  // Excess real estate taxes (indirect)
  'form8829.line18a': `${P}.Table_Lines16-23[0].Line18[0].f1_26[0]`,  // Insurance (direct)
  'form8829.line18b': `${P}.Table_Lines16-23[0].Line18[0].f1_27[0]`,  // Insurance (indirect)
  'form8829.line19a': `${P}.Table_Lines16-23[0].Line19[0].f1_28[0]`,  // Rent (direct)
  'form8829.line19b': `${P}.Table_Lines16-23[0].Line19[0].f1_29[0]`,  // Rent (indirect)
  'form8829.line20a': `${P}.Table_Lines16-23[0].Line20[0].f1_30[0]`,  // Repairs and maintenance (direct)
  'form8829.line20b': `${P}.Table_Lines16-23[0].Line20[0].f1_31[0]`,  // Repairs and maintenance (indirect)
  'form8829.line21a': `${P}.Table_Lines16-23[0].Line21[0].f1_32[0]`,  // Utilities (direct)
  'form8829.line21b': `${P}.Table_Lines16-23[0].Line21[0].f1_33[0]`,  // Utilities (indirect)
  'form8829.line22a': `${P}.Table_Lines16-23[0].Line22[0].f1_34[0]`,  // Other (direct)
  'form8829.line22b': `${P}.Table_Lines16-23[0].Line22[0].f1_35[0]`,  // Other (indirect)
  'form8829.line23a': `${P}.Table_Lines16-23[0].Line23[0].f1_36[0]`,  // Add lines 16-22 (direct)
  'form8829.line23b': `${P}.Table_Lines16-23[0].Line23[0].f1_37[0]`,  // Add lines 16-22 (indirect)

  'form8829.line24': `${P}.f1_38[0]`,  // Multiply line 23b by line 7
  'form8829.line25': `${P}.f1_39[0]`,  // Carryover of operating expenses from prior year
  'form8829.line26': `${P}.f1_40[0]`,  // Add lines 23a, 24, and 25
  'form8829.line27': `${P}.f1_41[0]`,  // Allowable operating expenses (smaller of 15 or 26)
  'form8829.line28': `${P}.f1_42[0]`,  // Limit on excess casualty losses and depreciation
  'form8829.line29': `${P}.f1_43[0]`,  // Excess casualty losses
  'form8829.line30': `${P}.f1_44[0]`,  // Depreciation of home (from Part III)
  'form8829.line31': `${P}.f1_45[0]`,  // Carryover of excess casualty losses and depreciation
  'form8829.line32': `${P}.f1_46[0]`,  // Add lines 29-31
  'form8829.line33': `${P}.f1_47[0]`,  // Allowable excess casualty losses and depreciation
  'form8829.line34': `${P}.f1_48[0]`,  // Add lines 14, 27, and 33
  'form8829.line35': `${P}.f1_49[0]`,  // Casualty loss portion (for Form 4684)
  'form8829.line36': `${P}.f1_50[0]`,  // Allowable expenses → Schedule C, line 30

  // Part III: Depreciation of Your Home
  'form8829.line37': `${P}.f1_51[0]`,  // Cost or basis of home (including land)
  'form8829.line38': `${P}.f1_52[0]`,  // Value of land
  'form8829.line39': `${P}.f1_53[0]`,  // Basis of building (line 37 - line 38)
  'form8829.line40': `${P}.f1_54[0]`,  // Business basis (line 39 × line 7)
  'form8829.line41': `${P}.f1_55[0]`,  // Depreciation percentage
  'form8829.line42': `${P}.f1_56[0]`,  // Depreciation allowable (line 40 × line 41)

  // Part IV: Carryover of Unallowed Expenses to Next Year
  'form8829.line43': `${P}.f1_57[0]`,  // Operating expenses carryover
  'form8829.line44': `${P}.f1_58[0]`,  // Excess casualty losses and depreciation carryover
};

export function mapForm8829ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8829_FIELD_MAP[item.line];
    if (pdfField) {
      if (item.line === 'form8829.name' || item.line === 'form8829.ssn') {
        result[pdfField] = item.label;
      } else {
        result[pdfField] = formatValue(item.value);
      }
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

export function getForm8829FieldMap(): Record<string, string> {
  return { ...FORM_8829_FIELD_MAP };
}
