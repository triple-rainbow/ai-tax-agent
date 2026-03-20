import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 7206 PDF.
 * Verified via inspect-pdf-fields.ts against f7206-2025.pdf.
 *
 * Single page, 16 fields:
 *   f1_1: Name, f1_2: SSN
 *   Lines 1-14: Computation (f1_3..f1_16)
 *
 * Line-by-line:
 *   1: Health insurance premiums paid (not LTC)
 *   2: Qualified long-term care premiums (age-limited)
 *   3: Add lines 1 and 2
 *   4: Net profit from Schedule C/F (or partnership)
 *   5: Deductible part of SE tax (Schedule 1, line 15)
 *   6: Subtract line 5 from line 4
 *   7: Eligible months for non-LTC plan
 *   8: Line 3 prorated by months (line 3 × line 7 / 12)
 *   9: Months eligible for employer plan
 *   10: Subtract line 9 from line 7
 *   11: S corporation wages (if >2% shareholder)
 *   12: Line 6 + line 11
 *   13: Smaller of line 8 or line 12
 *   14: SE health insurance deduction → Schedule 1, line 17
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_7206_FIELD_MAP: Record<string, string> = {
  'form7206.name':   `${P}.f1_1[0]`,
  'form7206.ssn':    `${P}.f1_2[0]`,
  'form7206.line1':  `${P}.f1_3[0]`,   // Health insurance premiums
  'form7206.line2':  `${P}.f1_4[0]`,   // Long-term care premiums
  'form7206.line3':  `${P}.f1_5[0]`,   // Total premiums (line 1 + 2)
  'form7206.line4':  `${P}.f1_6[0]`,   // Net profit from business
  'form7206.line5':  `${P}.f1_7[0]`,   // Deductible half of SE tax
  'form7206.line6':  `${P}.f1_8[0]`,   // Line 4 - line 5
  'form7206.line7':  `${P}.f1_9[0]`,   // Months eligible (non-LTC)
  'form7206.line8':  `${P}.f1_10[0]`,  // Prorated premiums
  'form7206.line9':  `${P}.f1_11[0]`,  // Months with employer plan
  'form7206.line10': `${P}.f1_12[0]`,  // Net eligible months
  'form7206.line11': `${P}.f1_13[0]`,  // S corp wages
  'form7206.line12': `${P}.f1_14[0]`,  // Net earnings limit
  'form7206.line13': `${P}.f1_15[0]`,  // Smaller of line 8 or 12
  'form7206.line14': `${P}.f1_16[0]`,  // SE health insurance deduction
};

export function mapForm7206ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_7206_FIELD_MAP[item.line];
    if (pdfField) {
      if (item.line === 'form7206.name' || item.line === 'form7206.ssn') {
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

export function getForm7206FieldMap(): Record<string, string> {
  return { ...FORM_7206_FIELD_MAP };
}
