import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from our internal line identifiers (e.g. "1040.line1a") to the
 * actual AcroForm field names found in the IRS Form 1040 PDF.
 *
 * IMPORTANT: These field names are based on the typical naming convention
 * used in IRS fillable PDFs (e.g. "topmostSubform[0].Page1[0].f1_07[0]").
 * Run `npx tsx scripts/inspect-pdf-fields.ts forms/f1040-2025.pdf` to
 * discover the real field names, then update this mapping accordingly.
 *
 * The keys here are our canonical line IDs; the values are the PDF field names.
 */
const FORM_1040_FIELD_MAP: Record<string, string> = {
  // Page 1 — Income (verified via inspect-pdf-fields.ts against f1040-2025.pdf)
  '1040.line1a': 'topmostSubform[0].Page1[0].f1_47[0]',    // Wages
  '1040.line1z': 'topmostSubform[0].Page1[0].f1_57[0]',    // Total from 1a-1h
  '1040.line2a': 'topmostSubform[0].Page1[0].f1_58[0]',    // Tax-exempt interest
  '1040.line2b': 'topmostSubform[0].Page1[0].f1_59[0]',    // Taxable interest
  '1040.line3a': 'topmostSubform[0].Page1[0].f1_60[0]',    // Qualified dividends
  '1040.line3b': 'topmostSubform[0].Page1[0].f1_61[0]',    // Ordinary dividends
  '1040.line4a': 'topmostSubform[0].Page1[0].f1_62[0]',    // IRA distributions
  '1040.line4b': 'topmostSubform[0].Page1[0].f1_63[0]',    // Taxable IRA
  '1040.line5a': 'topmostSubform[0].Page1[0].f1_65[0]',    // Pensions
  '1040.line5b': 'topmostSubform[0].Page1[0].f1_66[0]',    // Taxable pensions
  '1040.line6a': 'topmostSubform[0].Page1[0].f1_68[0]',    // Social security
  '1040.line6b': 'topmostSubform[0].Page1[0].f1_69[0]',    // Taxable SS
  '1040.line7':  'topmostSubform[0].Page1[0].f1_70[0]',    // Capital gain/loss
  '1040.line8':  'topmostSubform[0].Page1[0].f1_72[0]',    // Other income (Sch 1)
  '1040.line9':  'topmostSubform[0].Page1[0].f1_73[0]',    // Total income
  '1040.line10': 'topmostSubform[0].Page1[0].f1_74[0]',    // Adjustments (Sch 1)
  '1040.line11': 'topmostSubform[0].Page1[0].f1_75[0]',    // AGI (line 11a on form)

  // Page 2 — Tax and Credits
  '1040.line11b': 'topmostSubform[0].Page2[0].f2_01[0]',   // AGI repeated
  '1040.line12':  'topmostSubform[0].Page2[0].f2_02[0]',   // Standard/itemized deduction (line 12e)
  '1040.line13a': 'topmostSubform[0].Page2[0].f2_03[0]',   // Qualified business income deduction
  '1040.line13b': 'topmostSubform[0].Page2[0].f2_04[0]',   // Schedule 1-A deductions
  '1040.line14':  'topmostSubform[0].Page2[0].f2_05[0]',   // Total deductions
  '1040.line15':  'topmostSubform[0].Page2[0].f2_06[0]',   // Taxable income
  '1040.line16':  'topmostSubform[0].Page2[0].f2_08[0]',   // Tax (f2_07 is the "from Forms" field)
  '1040.line17':  'topmostSubform[0].Page2[0].f2_09[0]',   // Amount from Sch 2 part I
  '1040.line18':  'topmostSubform[0].Page2[0].f2_10[0]',   // Sum of 16 and 17
  '1040.line19':  'topmostSubform[0].Page2[0].f2_11[0]',   // Child tax credit
  '1040.line20':  'topmostSubform[0].Page2[0].f2_12[0]',   // Amount from Sch 3 part I
  '1040.line21':  'topmostSubform[0].Page2[0].f2_13[0]',   // Sum of 19 and 20
  '1040.line22':  'topmostSubform[0].Page2[0].f2_14[0]',   // Subtract 21 from 18
  '1040.line23':  'topmostSubform[0].Page2[0].f2_15[0]',   // Other taxes (Sch 2)
  '1040.line24':  'topmostSubform[0].Page2[0].f2_16[0]',   // Total tax
  '1040.line25a': 'topmostSubform[0].Page2[0].f2_17[0]',   // W-2 withholding
  '1040.line25b': 'topmostSubform[0].Page2[0].f2_18[0]',   // 1099 withholding
  '1040.line25c': 'topmostSubform[0].Page2[0].f2_19[0]',   // Other withholding
  '1040.line25':  'topmostSubform[0].Page2[0].f2_20[0]',   // Total withholding (line 25d)
  '1040.line25d': 'topmostSubform[0].Page2[0].f2_20[0]',   // Total withholding (alias)
  '1040.line26':  'topmostSubform[0].Page2[0].f2_21[0]',   // Estimated tax payments
  '1040.line27a': 'topmostSubform[0].Page2[0].f2_23[0]',   // EIC
  '1040.line28':  'topmostSubform[0].Page2[0].f2_24[0]',   // Additional child tax credit / ACTC
  '1040.line29':  'topmostSubform[0].Page2[0].f2_25[0]',   // American opportunity credit
  '1040.line30':  'topmostSubform[0].Page2[0].f2_26[0]',   // Refundable adoption credit
  '1040.line31':  'topmostSubform[0].Page2[0].f2_27[0]',   // Amount from Sch 3 line 15
  '1040.line32':  'topmostSubform[0].Page2[0].f2_28[0]',   // Total other payments
  '1040.line33':  'topmostSubform[0].Page2[0].f2_29[0]',   // Total payments
  '1040.line34':  'topmostSubform[0].Page2[0].f2_30[0]',   // Overpayment
  '1040.line35a': 'topmostSubform[0].Page2[0].f2_31[0]',   // Refund
  '1040.line36':  'topmostSubform[0].Page2[0].f2_34[0]',   // Applied to next year
  '1040.line37':  'topmostSubform[0].Page2[0].f2_35[0]',   // Amount owed
};

/**
 * Maps our LineItem[] to a Record<pdfFieldName, stringValue> suitable
 * for filling the IRS 1040 PDF.
 */
export function mapResultToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const item of lineItems) {
    const pdfFieldName = FORM_1040_FIELD_MAP[item.line];
    if (pdfFieldName) {
      result[pdfFieldName] = formatValue(item.value);
    }
  }

  return result;
}

/**
 * Format a numeric value as a string for the PDF field.
 * Whole dollars with no cents for most lines; preserves decimals if present.
 */
function formatValue(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Returns the raw field map for testing or introspection.
 */
export function getFieldMap(): Record<string, string> {
  return { ...FORM_1040_FIELD_MAP };
}
