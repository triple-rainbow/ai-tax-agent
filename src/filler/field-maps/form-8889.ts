import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8889 PDF.
 * Verified via inspect-pdf-fields.ts against f8889-2025.pdf.
 *
 * Form 8889: Health Savings Accounts (HSAs)
 *   Part I: HSA Contributions and Deduction (Lines 1-13)
 *   Part II: HSA Distributions (Lines 14a-17b)
 *   Part III: Income and Additional Tax for Failure to Maintain HDHP Coverage (Lines 18-21)
 *
 * Fields: f1_1 = name, f1_2 = SSN, c1_1[0]/c1_1[1] = self-only/family coverage checkbox
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_8889_FIELD_MAP: Record<string, string> = {
  // Header
  'form8889.name': `${P}.f1_1[0]`,
  'form8889.ssn':  `${P}.f1_2[0]`,

  // Part I: HSA Contributions and Deduction
  'form8889.line2':  `${P}.f1_3[0]`,   // HSA contributions you made for 2025 (not employer)
  'form8889.line3':  `${P}.f1_4[0]`,   // Employer contributions (including cafeteria plan)
  'form8889.line4':  `${P}.f1_5[0]`,   // Qualified HSA funding distribution from IRA
  'form8889.line5':  `${P}.f1_6[0]`,   // Subtract line 4 from line 3
  'form8889.line6':  `${P}.f1_7[0]`,   // HSA deduction limit ($4,300 self / $8,550 family)
  'form8889.line7':  `${P}.f1_8[0]`,   // Adjusted limit if changed coverage
  'form8889.line8':  `${P}.f1_9[0]`,   // Employer contributions from line 9 of W-2
  'form8889.line9':  `${P}.f1_10[0]`,  // Subtract line 8 from line 7
  'form8889.line10': `${P}.f1_11[0]`,  // Qualified HSA funding distribution
  'form8889.line11': `${P}.f1_12[0]`,  // Subtract line 10 from line 9
  'form8889.line12': `${P}.f1_13[0]`,  // Catch-up contribution ($1,000 if 55+)
  'form8889.line13': `${P}.f1_14[0]`,  // HSA deduction (smaller of line 2 or line 11+12)

  // Part II: HSA Distributions
  'form8889.line14a': `${P}.f1_15[0]`, // Total distributions received
  'form8889.line14b': `${P}.f1_16[0]`, // Distributions included in line 14a from rollovers
  'form8889.line14c': `${P}.f1_17[0]`, // Subtract line 14b from line 14a
  'form8889.line15':  `${P}.f1_18[0]`, // Qualified medical expenses paid
  'form8889.line16':  `${P}.f1_19[0]`, // Taxable HSA distributions (line 14c - line 15)

  // Part III: Additional Tax
  'form8889.line17b': `${P}.f1_20[0]`, // Distributions subject to additional 20% tax
  'form8889.line18':  `${P}.f1_21[0]`, // Last-month rule excess
  'form8889.line19':  `${P}.f1_22[0]`, // Income from failure to maintain HDHP
  'form8889.line20':  `${P}.f1_23[0]`, // Additional tax (line 17b × 20%)
  'form8889.line21':  `${P}.f1_24[0]`, // Total additional tax
};

export function mapForm8889ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8889_FIELD_MAP[item.line];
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

export function getForm8889FieldMap(): Record<string, string> {
  return { ...FORM_8889_FIELD_MAP };
}
