import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8959 PDF.
 * Verified via inspect-pdf-fields.ts against f8959-2025.pdf.
 *
 * Form 8959: Additional Medicare Tax (0.9%)
 *   Part I: Additional Medicare Tax on Medicare Wages (Lines 1-7)
 *   Part II: Additional Medicare Tax on Self-Employment Income (Lines 8-13)
 *   Part III: Additional Medicare Tax on Railroad Retirement (Lines 14-18)
 *   Part IV: Total Additional Medicare Tax (Line 19)
 *   Part V: Withholding Reconciliation (Lines 20-24)
 *
 * Fields: f1_1 = name, f1_2 = SSN, then f1_3..f1_26 for lines
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_8959_FIELD_MAP: Record<string, string> = {
  // Header
  'form8959.name': `${P}.f1_1[0]`,
  'form8959.ssn':  `${P}.f1_2[0]`,

  // Part I: Additional Medicare Tax on Medicare Wages
  'form8959.line1': `${P}.f1_3[0]`,   // Medicare wages from W-2 (box 5)
  'form8959.line2': `${P}.f1_4[0]`,   // Unreported Medicare wages from Form 8919
  'form8959.line3': `${P}.f1_5[0]`,   // Railroad retirement (RRTA) compensation
  'form8959.line4': `${P}.f1_6[0]`,   // Add lines 1, 2, and 3
  'form8959.line5': `${P}.f1_7[0]`,   // Threshold ($200K single, $250K MFJ, $125K MFS)
  'form8959.line6': `${P}.f1_8[0]`,   // Subtract line 5 from line 4 (if > 0)
  'form8959.line7': `${P}.f1_9[0]`,   // Additional Medicare Tax on wages (line 6 × 0.9%)

  // Part II: Additional Medicare Tax on Self-Employment Income
  'form8959.line8':  `${P}.f1_10[0]`,  // Self-employment income (Schedule SE)
  'form8959.line9':  `${P}.f1_11[0]`,  // Threshold reduced by Medicare wages (line 4 - line 3, min 0)
  'form8959.line10': `${P}.f1_12[0]`,  // Subtract line 9 from line 8 (if > 0)
  'form8959.line11': `${P}.f1_13[0]`,  // Additional Medicare Tax on SE income (line 10 × 0.9%)

  // Part III: Additional Medicare Tax on Railroad Retirement
  'form8959.line12': `${P}.f1_14[0]`,  // RRTA compensation (Tier 1)
  'form8959.line13': `${P}.f1_15[0]`,  // Threshold reduced by wages and SE income
  'form8959.line14': `${P}.f1_16[0]`,  // Subtract line 13 from line 12 (if > 0)
  'form8959.line15': `${P}.f1_17[0]`,  // Additional Medicare Tax on RRTA (line 14 × 0.9%)

  // Part IV: Total Additional Medicare Tax
  'form8959.line18': `${P}.f1_18[0]`,  // Total (sum of lines 6, 11, 15)

  // Part V: Withholding Reconciliation
  'form8959.line19': `${P}.f1_19[0]`,  // Medicare tax withheld (W-2 box 6)
  'form8959.line20': `${P}.f1_20[0]`,  // Regular Medicare tax (1.45% × wages)
  'form8959.line21': `${P}.f1_21[0]`,  // Subtract line 20 from line 19
  'form8959.line22': `${P}.f1_22[0]`,  // Total Additional Medicare Tax (line 18)
  'form8959.line23': `${P}.f1_23[0]`,  // Withholding allocated to Additional Medicare Tax
  'form8959.line24': `${P}.f1_24[0]`,  // Line 22 minus line 23 (amount owed or credit)
};

export function mapForm8959ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8959_FIELD_MAP[item.line];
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

export function getForm8959FieldMap(): Record<string, string> {
  return { ...FORM_8959_FIELD_MAP };
}
