import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 2441 PDF.
 * Verified via inspect-pdf-fields.ts against f2441-2025.pdf.
 *
 * Page 1:
 *   Header: f1_1 (name), f1_2 (SSN)
 *   Part I: Care providers table (3 rows × 5 columns)
 *   Part II: Credit calculation (lines 2-11)
 *     Line 2 table: qualifying persons (3 rows × 4 columns)
 *     Lines 3-11: computation fields
 *
 * Page 2:
 *   Part III: Dependent care benefits (lines 12-31)
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';

const FORM_2441_FIELD_MAP: Record<string, string> = {
  // Header
  'form2441.name': `${P1}.f1_1[0]`,
  'form2441.ssn':  `${P1}.f1_2[0]`,

  // Part I: Care Providers (3 rows)
  // Row 1
  'form2441.prov1.name':    `${P1}.PartITable[0].BodyRow1[0].f1_3[0]`,
  'form2441.prov1.address': `${P1}.PartITable[0].BodyRow1[0].ColB[0].f1_4[0]`,
  'form2441.prov1.ein':     `${P1}.PartITable[0].BodyRow1[0].f1_5[0]`,
  'form2441.prov1.paid':    `${P1}.PartITable[0].BodyRow1[0].f1_6[0]`,
  // Row 2
  'form2441.prov2.name':    `${P1}.PartITable[0].BodyRow2[0].f1_7[0]`,
  'form2441.prov2.address': `${P1}.PartITable[0].BodyRow2[0].ColB[0].f1_8[0]`,
  'form2441.prov2.ein':     `${P1}.PartITable[0].BodyRow2[0].f1_9[0]`,
  'form2441.prov2.paid':    `${P1}.PartITable[0].BodyRow2[0].f1_10[0]`,
  // Row 3
  'form2441.prov3.name':    `${P1}.PartITable[0].BodyRow3[0].f1_11[0]`,
  'form2441.prov3.address': `${P1}.PartITable[0].BodyRow3[0].ColB[0].f1_12[0]`,
  'form2441.prov3.ein':     `${P1}.PartITable[0].BodyRow3[0].f1_13[0]`,
  'form2441.prov3.paid':    `${P1}.PartITable[0].BodyRow3[0].f1_14[0]`,

  // Part II: Qualifying Persons (3 rows)
  // Row 1
  'form2441.qp1.name':     `${P1}.Table_Line2[0].Row1[0].f1_15[0]`,
  'form2441.qp1.ssn':      `${P1}.Table_Line2[0].Row1[0].f1_16[0]`,
  'form2441.qp1.expenses': `${P1}.Table_Line2[0].Row1[0].f1_18[0]`,
  // Row 2
  'form2441.qp2.name':     `${P1}.Table_Line2[0].Row2[0].f1_19[0]`,
  'form2441.qp2.ssn':      `${P1}.Table_Line2[0].Row2[0].f1_20[0]`,
  'form2441.qp2.expenses': `${P1}.Table_Line2[0].Row2[0].f1_22[0]`,
  // Row 3
  'form2441.qp3.name':     `${P1}.Table_Line2[0].Row3[0].f1_23[0]`,
  'form2441.qp3.ssn':      `${P1}.Table_Line2[0].Row3[0].f1_24[0]`,
  'form2441.qp3.expenses': `${P1}.Table_Line2[0].Row3[0].f1_26[0]`,

  // Part II computation lines
  'form2441.line3':  `${P1}.f1_27[0]`,  // Total qualified expenses
  'form2441.line4':  `${P1}.f1_28[0]`,  // Your earned income
  'form2441.line5':  `${P1}.f1_29[0]`,  // Spouse's earned income
  'form2441.line6':  `${P1}.f1_30[0]`,  // Smallest of lines 3, 4, or 5
  'form2441.line7':  `${P1}.f1_31[0]`,  // AGI
  'form2441.line8':  `${P1}.f1_32[0]`,  // Decimal amount (percentage)
  'form2441.line9a': `${P1}.f1_33[0]`,  // Line 6 × line 8 (credit)
  'form2441.line9b': `${P1}.f1_34[0]`,  // Prior year expenses credit
  'form2441.line9c': `${P1}.f1_35[0]`,  // Add lines 9a and 9b
  'form2441.line10': `${P1}.f1_36[0]`,  // Tax liability limit
  'form2441.line11': `${P1}.f1_37[0]`,  // Credit (smaller of 9c or 10)

  // Part III: Dependent Care Benefits (Page 2)
  'form2441.line12': `${P2}.f2_1[0]`,   // Total dependent care benefits received
  'form2441.line13': `${P2}.f2_2[0]`,   // Carryover from prior year
  'form2441.line14': `${P2}.f2_3[0]`,   // Forfeited/unused amounts
  'form2441.line15': `${P2}.f2_4[0]`,   // Lines 12+13-14
  'form2441.line16': `${P2}.Line16_ReadOrder[0].f2_5[0]`, // Total qualified expenses incurred
  'form2441.line17': `${P2}.f2_6[0]`,   // Smaller of 15 or 16
  'form2441.line18': `${P2}.f2_7[0]`,   // Your earned income (for Part III)
  'form2441.line19': `${P2}.f2_8[0]`,   // Spouse's earned income (for Part III)
  'form2441.line20': `${P2}.f2_9[0]`,   // Smallest of 17, 18, or 19
  'form2441.line21': `${P2}.f2_10[0]`,  // $5,000 ($2,500 if MFS)
  'form2441.line22': `${P2}.f2_11[0]`,  // Taxable benefits (excluded)
  'form2441.line23': `${P2}.f2_12[0]`,  // Excluded benefits
  'form2441.line24': `${P2}.f2_13[0]`,  // Deductible benefits
  'form2441.line25': `${P2}.f2_14[0]`,  // Excluded + deductible
  'form2441.line26': `${P2}.f2_15[0]`,  // Taxable benefits → 1040 line 1e
  'form2441.line27': `${P2}.f2_16[0]`,  // Line 3 from Part II
  'form2441.line28': `${P2}.f2_17[0]`,  // Line 25
  'form2441.line29': `${P2}.f2_18[0]`,  // Line 27 - line 28
  'form2441.line30': `${P2}.f2_19[0]`,  // Dollar limit adjustment
  'form2441.line31': `${P2}.f2_20[0]`,  // Complete Part II lines 4-11 with this amount
};

export function mapForm2441ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_2441_FIELD_MAP[item.line];
    if (pdfField) {
      // Text fields (names, addresses, EINs, SSNs, decimal) use label
      if (item.line.endsWith('.name') || item.line.endsWith('.address') ||
          item.line.endsWith('.ein') || item.line.endsWith('.ssn') ||
          item.line === 'form2441.line8') {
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

export function getForm2441FieldMap(): Record<string, string> {
  return { ...FORM_2441_FIELD_MAP };
}
