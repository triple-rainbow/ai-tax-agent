import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Schedule 2 PDF.
 * Verified via inspect-pdf-fields.ts against f1040s2-2025.pdf.
 *
 * Page 1 fields use prefix: form1[0].Page1[0].
 * Page 2 fields use prefix: form1[0].Page2[0].
 */
const SCHEDULE_2_FIELD_MAP: Record<string, string> = {
  // Part I: Tax (Page 1)
  'schedule2.line1a': 'form1[0].Page1[0].Line1a_ReadOrder[0].f1_03[0]',   // Excess advance PTC repayment
  'schedule2.line1b': 'form1[0].Page1[0].f1_04[0]',                       // Repayment of new clean vehicle credit
  'schedule2.line1c': 'form1[0].Page1[0].f1_05[0]',                       // Repayment of previously owned clean vehicle credit
  'schedule2.line1d': 'form1[0].Page1[0].f1_06[0]',                       // Recapture of net EPE
  'schedule2.line1e': 'form1[0].Page1[0].f1_07[0]',                       // Excessive payments on gross EPE
  'schedule2.line1f': 'form1[0].Page1[0].f1_08[0]',                       // 20% EP from Form 4255
  'schedule2.line1y': 'form1[0].Page1[0].f1_09[0]',                       // Other additions to tax
  'schedule2.line1z': 'form1[0].Page1[0].f1_10[0]',                       // Add lines 1a through 1y
  'schedule2.line2':  'form1[0].Page1[0].f1_11[0]',                       // AMT (Form 6251)
  'schedule2.line3':  'form1[0].Page1[0].f1_12[0]',                       // Add lines 1z and 2 → 1040 line 17

  // Part II: Other Taxes (Page 1 continued)
  'schedule2.line4':  'form1[0].Page1[0].f1_13[0]',                       // Self-employment tax
  'schedule2.line5':  'form1[0].Page1[0].f1_15[0]',                       // SS/Medicare on unreported tips
  'schedule2.line6':  'form1[0].Page1[0].f1_16[0]',                       // Uncollected SS/Medicare on wages
  'schedule2.line7':  'form1[0].Page1[0].f1_17[0]',                       // Total additional SS/Medicare tax
  'schedule2.line8':  'form1[0].Page1[0].f1_18[0]',                       // Additional tax on IRAs
  // f1_19 is a sub-field of line 8 (description for "from" checkbox) — skip it
  'schedule2.line9':  'form1[0].Page1[0].f1_20[0]',                       // Household employment taxes
  'schedule2.line10': 'form1[0].Page1[0].f1_21[0]',                       // Reserved for future use
  'schedule2.line11': 'form1[0].Page1[0].f1_22[0]',                       // Additional Medicare Tax
  'schedule2.line12': 'form1[0].Page1[0].f1_23[0]',                       // Net investment income tax
  'schedule2.line13': 'form1[0].Page1[0].f1_24[0]',                       // Uncollected SS/Medicare from W-2
  'schedule2.line14': 'form1[0].Page1[0].f1_25[0]',                       // Interest on installment income
  'schedule2.line15': 'form1[0].Page1[0].f1_26[0]',                       // Interest on deferred gain
  'schedule2.line16': 'form1[0].Page1[0].f1_27[0]',                       // Recapture of low-income housing credit

  // Part II continued (Page 2)
  'schedule2.line17a': 'form1[0].Page2[0].Line17a_ReadOrder[0].f2_02[0]', // Recapture of other credits
  'schedule2.line17b': 'form1[0].Page2[0].f2_03[0]',                      // Recapture of federal mortgage subsidy
  'schedule2.line17c': 'form1[0].Page2[0].f2_04[0]',                      // Additional tax on HSA distributions
  'schedule2.line17d': 'form1[0].Page2[0].f2_05[0]',                      // Additional tax on HSA eligibility
  'schedule2.line17e': 'form1[0].Page2[0].f2_06[0]',                      // Additional tax on Archer MSA
  'schedule2.line17f': 'form1[0].Page2[0].f2_07[0]',                      // Additional tax on Medicare Advantage MSA
  'schedule2.line17g': 'form1[0].Page2[0].f2_08[0]',                      // Recapture of charitable contribution
  'schedule2.line17h': 'form1[0].Page2[0].f2_09[0]',                      // Nonqualified deferred compensation (409A)
  'schedule2.line17i': 'form1[0].Page2[0].f2_10[0]',                      // Nonqualified deferred compensation (457A)
  'schedule2.line17j': 'form1[0].Page2[0].f2_11[0]',                      // Section 72(m)(5) excess benefits
  'schedule2.line17k': 'form1[0].Page2[0].f2_12[0]',                      // Golden parachute payments
  'schedule2.line17l': 'form1[0].Page2[0].f2_13[0]',                      // Accumulation distribution of trusts
  'schedule2.line17m': 'form1[0].Page2[0].f2_14[0]',                      // Excise tax on insider stock
  'schedule2.line17n': 'form1[0].Page2[0].f2_15[0]',                      // Look-back interest
  'schedule2.line17o': 'form1[0].Page2[0].f2_16[0]',                      // Tax on non-effectively connected income
  'schedule2.line17p': 'form1[0].Page2[0].f2_17[0]',                      // Interest from Form 8621 line 16f
  'schedule2.line17q': 'form1[0].Page2[0].f2_18[0]',                      // Interest from Form 8621 line 24
  'schedule2.line17z': 'form1[0].Page2[0].Line17z_ReadOrder[0].f2_19[0]', // Other taxes (description)
  'schedule2.line17zAmt': 'form1[0].Page2[0].f2_20[0]',                   // Other taxes (amount)
  'schedule2.line18': 'form1[0].Page2[0].f2_21[0]',                       // Total additional taxes
  'schedule2.line19': 'form1[0].Page2[0].f2_22[0]',                       // Recapture of net EPE
  'schedule2.line20': 'form1[0].Page2[0].f2_23[0]',                       // Section 965 net tax liability
  'schedule2.line21': 'form1[0].Page2[0].f2_24[0]',                       // Total other taxes → 1040 line 23
};

export function mapSchedule2ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = SCHEDULE_2_FIELD_MAP[item.line];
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

export function getSchedule2FieldMap(): Record<string, string> {
  return { ...SCHEDULE_2_FIELD_MAP };
}
