import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8960 PDF.
 * Verified via inspect-pdf-fields.ts against f8960-2025.pdf.
 *
 * Form 8960: Net Investment Income Tax (3.8% surtax)
 *   Part I: Net Investment Income (Lines 1-8)
 *   Part II: Modified Adjusted Gross Income (Lines 9-11)
 *   Part III: Tax Computation (Lines 12-17)
 *
 * Fields: f1_1 = name, f1_2 = SSN,
 *   c1_1..c1_3 = filing status checkboxes (Part I header),
 *   f1_3..f1_35 for lines
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_8960_FIELD_MAP: Record<string, string> = {
  // Header
  'form8960.name': `${P}.f1_1[0]`,
  'form8960.ssn':  `${P}.f1_2[0]`,

  // Part I: Net Investment Income
  'form8960.line1':  `${P}.f1_3[0]`,   // Taxable interest (1040 line 2b)
  'form8960.line2':  `${P}.f1_4[0]`,   // Annuities (only taxable, non-qualified)
  'form8960.line3':  `${P}.f1_5[0]`,   // Rental, royalty, partnership, S corp (Sch E)
  'form8960.line4a': `${P}.f1_6[0]`,   // Net gain (Schedule D / 4797)
  'form8960.line4b': `${P}.f1_7[0]`,   // Net gain or loss from disposition of partnership/S corp interests
  'form8960.line5a': `${P}.f1_8[0]`,   // Adjustments to gain/loss (from estate/trust, etc.)
  'form8960.line5b': `${P}.f1_9[0]`,   // Other modifications
  'form8960.line6':  `${P}.f1_10[0]`,  // Total adjustments (sum 5a + 5b)
  'form8960.line7':  `${P}.f1_11[0]`,  // Other investment income modifications
  'form8960.line8':  `${P}.f1_12[0]`,  // Total investment income (sum of 1-4b + 6 + 7)

  // Part I continued: Investment Expenses
  'form8960.line9a':  `${P}.f1_13[0]`, // Investment interest expense (4952)
  'form8960.line9b':  `${P}.f1_14[0]`, // State/local/foreign income tax allocable
  'form8960.line9c':  `${P}.f1_15[0]`, // Miscellaneous investment expenses
  'form8960.line9d':  `${P}.f1_16[0]`, // Total investment expenses (9a + 9b + 9c)
  'form8960.line10':  `${P}.f1_17[0]`, // Net Investment Income (line 8 - line 9d)

  // Part II: Modified Adjusted Gross Income
  'form8960.line11':  `${P}.f1_18[0]`, // MAGI (1040 line 11, adjusted)
  'form8960.line12':  `${P}.f1_19[0]`, // Modifications to AGI
  'form8960.line13':  `${P}.f1_20[0]`, // Modified AGI (line 11 + line 12)

  // Part III: Tax Computation
  'form8960.line14':  `${P}.f1_21[0]`, // Threshold ($200K single, $250K MFJ, $125K MFS)
  'form8960.line15':  `${P}.f1_22[0]`, // Subtract line 14 from line 13 (if > 0)
  'form8960.line16':  `${P}.f1_23[0]`, // Smaller of line 10 or line 15
  'form8960.line17':  `${P}.f1_24[0]`, // NIIT (line 16 × 3.8%)

  // Additional fields for estates/trusts (Part III continued)
  'form8960.line18a': `${P}.f1_25[0]`, // Net investment income (estates/trusts)
  'form8960.line18b': `${P}.f1_26[0]`, // Deductions
  'form8960.line19a': `${P}.f1_27[0]`, // Undistributed net investment income
  'form8960.line19b': `${P}.f1_28[0]`, // AGI threshold for estates/trusts
  'form8960.line20':  `${P}.f1_29[0]`, // Subtract line 19b from line 19a
  'form8960.line21':  `${P}.f1_30[0]`, // Smaller of line 18a or line 20
  'form8960.line22':  `${P}.f1_31[0]`, // NIIT for estates/trusts (line 21 × 3.8%)
  'form8960.line23':  `${P}.f1_32[0]`, // Prior year credit
  'form8960.line24':  `${P}.f1_33[0]`, // Current year credit
  'form8960.line25':  `${P}.f1_34[0]`, // Total
  'form8960.line26':  `${P}.f1_35[0]`, // Net NIIT
};

export function mapForm8960ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8960_FIELD_MAP[item.line];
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

export function getForm8960FieldMap(): Record<string, string> {
  return { ...FORM_8960_FIELD_MAP };
}
