import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8863 PDF.
 * Verified via inspect-pdf-fields.ts against f8863-2025.pdf.
 *
 * Page 1:
 *   Header: f1_1 (name), f1_2-f1_4 (SSN segments)
 *   Part I: Refundable American Opportunity Credit (lines 1-8)
 *   Part II: Nonrefundable Education Credits (lines 9-19)
 *
 * Page 2:
 *   Header: f2_1 (name), f2_2-f2_4 (SSN segments)
 *   Part III: Student and Educational Institution Information
 *     Line 20: Student name (f2-5)
 *     Line 21: Student SSN (f2_6-f2_8)
 *     Line 22a: First institution (f2_9-f2_19)
 *     Line 22b: Second institution (f2_20-f2_30)
 *     Lines 23-26: Checkboxes (c2_5-c2_8)
 *     Lines 27-31: Computation (f2_31-f2_35)
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';

const FORM_8863_FIELD_MAP: Record<string, string> = {
  // Page 1 Header
  'form8863.name': `${P1}.f1_1[0]`,

  // Part I: Refundable American Opportunity Credit
  'form8863.line1':  `${P1}.f1_5[0]`,   // Tentative AOTC from Part III, line 30
  'form8863.line2':  `${P1}.f1_6[0]`,   // MAGI threshold ($180K MFJ, $90K other)
  'form8863.line3':  `${P1}.f1_7[0]`,   // MAGI
  'form8863.line4':  `${P1}.f1_8[0]`,   // Subtract line 2 from line 3 (if > 0)
  'form8863.line5':  `${P1}.f1_9[0]`,   // Phaseout divisor ($20,000 MFJ, $10,000 other)
  'form8863.line6':  `${P1}.f1_10[0]`,  // Line 4 / line 5 (decimal, max 1.000)
  'form8863.line7':  `${P1}.f1_11[0]`,  // Subtract line 6 from 1.000
  'form8863.line8':  `${P1}.f1_12[0]`,  // Refundable AOTC (40% × line 1 × line 7)

  // Part II: Nonrefundable Education Credits
  'form8863.line9':  `${P1}.f1_13[0]`,  // Nonrefundable AOTC (line 1 × line 7 - line 8)
  'form8863.line10': `${P1}.f1_14[0]`,  // Tentative LLC from Part III, line 31
  'form8863.line11': `${P1}.f1_15[0]`,  // MAGI threshold (same as line 2)
  'form8863.line14': `${P1}.f1_16[0]`,  // MAGI (same as line 3)
  'form8863.line15': `${P1}.f1_17[0]`,  // Subtract line 11 from line 14
  'form8863.line16': `${P1}.f1_18[0]`,  // Phaseout divisor
  'form8863.line17': `${P1}.f1_19[0]`,  // Line 15 / line 16 (decimal, max 1.000)
  'form8863.line18': `${P1}.f1_20[0]`,  // LLC after phaseout (line 10 × (1 - line 17))
  'form8863.line19': `${P1}.f1_21[0]`,  // Total nonrefundable education credits

  // Credit Limit Worksheet (on page 1)
  'form8863.clw1':   `${P1}.f1_22[0]`,  // CLW line 1: line 18
  'form8863.clw2':   `${P1}.f1_23[0]`,  // CLW line 2: line 9
  'form8863.clw3':   `${P1}.f1_24[0]`,  // CLW line 3: add 1+2
  'form8863.clw4':   `${P1}.f1_25[0]`,  // CLW line 4: tax liability limit

  // Page 2: Part III — Student Info (first student)
  'form8863.p3.name':        `${P2}.f2-5[0]`,       // Line 20: Student name
  'form8863.p3.inst1.name':  `${P2}.Line22a[0].f2_9[0]`,   // Line 22a(1): Institution name
  'form8863.p3.inst1.addr':  `${P2}.Line22a[0].f2_10[0]`,  // Line 22a(2): Institution address
  'form8863.p3.inst1.ein':   `${P2}.Line22a[0].f2_11[0]`,  // Line 22a(4): Institution EIN

  // American Opportunity Credit lines (Part III)
  'form8863.line27': `${P2}.f2_31[0]`,  // Adjusted qualified education expenses (max $4,000)
  'form8863.line28': `${P2}.f2_32[0]`,  // Subtract $2,000 from line 27 (if > 0)
  'form8863.line29': `${P2}.f2_33[0]`,  // Line 28 × 25%
  'form8863.line30': `${P2}.f2_34[0]`,  // Tentative AOTC (line 29 + min(line 27, $2,000))

  // Lifetime Learning Credit line (Part III)
  'form8863.line31': `${P2}.f2_35[0]`,  // Adjusted qualified education expenses for LLC
};

export function mapForm8863ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8863_FIELD_MAP[item.line];
    if (pdfField) {
      // Text fields use label
      if (item.line.endsWith('.name') || item.line.endsWith('.addr') || item.line.endsWith('.ein')) {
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

export function getForm8863FieldMap(): Record<string, string> {
  return { ...FORM_8863_FIELD_MAP };
}
