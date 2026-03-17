import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 6251 PDF.
 * Verified via inspect-pdf-fields.ts against f6251-2025.pdf.
 *
 * Page 1 fields use prefix: topmostSubform[0].Page1[0].
 * Page 2 fields use prefix: topmostSubform[0].Page2[0].
 */
const FORM_6251_FIELD_MAP: Record<string, string> = {
  // Part I: Alternative Minimum Taxable Income (Page 1)
  'form6251.line1a': 'topmostSubform[0].Page1[0].f1_3[0]',    // Schedule 1-A line 37 subtracted from 1040 line 14
  'form6251.line1':  'topmostSubform[0].Page1[0].f1_4[0]',    // Line 1b: AMTI starting point
  'form6251.line2a': 'topmostSubform[0].Page1[0].f1_5[0]',    // Taxes from Schedule A line 7 or 1040 line 12e
  'form6251.line2b': 'topmostSubform[0].Page1[0].f1_6[0]',    // Tax refund from Schedule 1
  'form6251.line2c': 'topmostSubform[0].Page1[0].f1_7[0]',    // Investment interest expense
  'form6251.line2d': 'topmostSubform[0].Page1[0].f1_8[0]',    // Depletion
  'form6251.line2e': 'topmostSubform[0].Page1[0].f1_9[0]',    // Net operating loss deduction
  'form6251.line2f': 'topmostSubform[0].Page1[0].f1_10[0]',   // Alternative tax NOL deduction
  'form6251.line2g': 'topmostSubform[0].Page1[0].f1_11[0]',   // Private activity bond interest
  'form6251.line2h': 'topmostSubform[0].Page1[0].f1_12[0]',   // Qualified small business stock
  'form6251.line2i': 'topmostSubform[0].Page1[0].f1_13[0]',   // Exercise of incentive stock options
  'form6251.line2j': 'topmostSubform[0].Page1[0].f1_14[0]',   // Estates and trusts (K-1)
  'form6251.line2k': 'topmostSubform[0].Page1[0].f1_15[0]',   // Disposition of property
  'form6251.line2l': 'topmostSubform[0].Page1[0].f1_16[0]',   // Depreciation on post-1986 assets
  'form6251.line2m': 'topmostSubform[0].Page1[0].f1_17[0]',   // Passive activities
  'form6251.line2n': 'topmostSubform[0].Page1[0].f1_18[0]',   // Loss limitations
  'form6251.line2o': 'topmostSubform[0].Page1[0].f1_19[0]',   // Circulation costs
  'form6251.line2p': 'topmostSubform[0].Page1[0].f1_20[0]',   // Long-term contracts
  'form6251.line2q': 'topmostSubform[0].Page1[0].f1_21[0]',   // Mining costs
  'form6251.line2r': 'topmostSubform[0].Page1[0].f1_22[0]',   // Research and experimental costs
  'form6251.line2s': 'topmostSubform[0].Page1[0].f1_23[0]',   // Installment sales before 1987
  'form6251.line2t': 'topmostSubform[0].Page1[0].f1_24[0]',   // Intangible drilling costs
  'form6251.line3':  'topmostSubform[0].Page1[0].f1_25[0]',   // Other adjustments
  'form6251.line4':  'topmostSubform[0].Page1[0].f1_26[0]',   // AMTI (line 4)

  // Part II: Alternative Minimum Tax (Page 1 continued)
  'form6251.exemption':      'topmostSubform[0].Page1[0].f1_27[0]', // Line 5: Exemption
  'form6251.line6':          'topmostSubform[0].Page1[0].f1_28[0]', // Line 6: AMTI minus exemption
  'form6251.line7':          'topmostSubform[0].Page1[0].f1_29[0]', // Line 7: Tax computation
  'form6251.line8':          'topmostSubform[0].Page1[0].f1_30[0]', // Line 8: AMT foreign tax credit
  'form6251.tentativeMinTax':'topmostSubform[0].Page1[0].f1_31[0]', // Line 9: Tentative minimum tax
  'form6251.line10':         'topmostSubform[0].Page1[0].f1_32[0]', // Line 10: Regular tax
  'form6251.amt':            'topmostSubform[0].Page1[0].f1_33[0]', // Line 11: AMT

  // Part III: Tax Computation Using Maximum Capital Gains Rates (Page 2)
  'form6251.line12': 'topmostSubform[0].Page2[0].f2_1[0]',
  'form6251.line13': 'topmostSubform[0].Page2[0].f2_2[0]',
  'form6251.line14': 'topmostSubform[0].Page2[0].f2_3[0]',
  'form6251.line15': 'topmostSubform[0].Page2[0].f2_4[0]',
  'form6251.line16': 'topmostSubform[0].Page2[0].f2_5[0]',
  'form6251.line17': 'topmostSubform[0].Page2[0].f2_6[0]',
  'form6251.line18': 'topmostSubform[0].Page2[0].f2_7[0]',
  'form6251.line19': 'topmostSubform[0].Page2[0].f2_8[0]',
  'form6251.line20': 'topmostSubform[0].Page2[0].f2_9[0]',
  'form6251.line21': 'topmostSubform[0].Page2[0].f2_10[0]',
  'form6251.line22': 'topmostSubform[0].Page2[0].f2_11[0]',
  'form6251.line23': 'topmostSubform[0].Page2[0].f2_12[0]',
  'form6251.line24': 'topmostSubform[0].Page2[0].f2_13[0]',
  'form6251.line25': 'topmostSubform[0].Page2[0].f2_14[0]',
  'form6251.line26': 'topmostSubform[0].Page2[0].f2_15[0]',
  'form6251.line27': 'topmostSubform[0].Page2[0].f2_16[0]',
  'form6251.line28': 'topmostSubform[0].Page2[0].f2_17[0]',
  'form6251.line29': 'topmostSubform[0].Page2[0].f2_18[0]',
  'form6251.line30': 'topmostSubform[0].Page2[0].f2_19[0]',
  'form6251.line31': 'topmostSubform[0].Page2[0].f2_20[0]',
  'form6251.line32': 'topmostSubform[0].Page2[0].f2_21[0]',
  'form6251.line33': 'topmostSubform[0].Page2[0].f2_22[0]',
  'form6251.line34': 'topmostSubform[0].Page2[0].f2_23[0]',
  'form6251.line35': 'topmostSubform[0].Page2[0].f2_24[0]',
  'form6251.line36': 'topmostSubform[0].Page2[0].f2_25[0]',
  'form6251.line37': 'topmostSubform[0].Page2[0].f2_26[0]',
  'form6251.line38': 'topmostSubform[0].Page2[0].f2_27[0]',
  'form6251.line39': 'topmostSubform[0].Page2[0].f2_28[0]',
  'form6251.line40': 'topmostSubform[0].Page2[0].f2_29[0]',
};

export function mapForm6251ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_6251_FIELD_MAP[item.line];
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

export function getForm6251FieldMap(): Record<string, string> {
  return { ...FORM_6251_FIELD_MAP };
}
