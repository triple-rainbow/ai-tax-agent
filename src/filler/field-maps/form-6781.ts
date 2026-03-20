import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 6781 PDF.
 * Verified via inspect-pdf-fields.ts against f6781-2025.pdf.
 *
 * Form 6781: Gains and Losses From Section 1256 Contracts and Straddles
 *   Part I: Section 1256 Contracts Marked to Market (Lines 1-9)
 *     - Line 1 table: 3 rows × 3 columns (description, gain, loss)
 *   Part II: Gains and Losses From Straddles (Lines 10-13)
 *     - Line 10 table: 2 rows × 8 columns
 *     - Line 12 table: 2 rows × 6 columns
 *     - Line 14 table: 3 rows × 5 columns
 *
 * Fields: f1_01 = name, f1_02 = SSN
 */

const P = 'topmostSubform[0].Page1[0]';

const FORM_6781_FIELD_MAP: Record<string, string> = {
  // Header
  'form6781.name': `${P}.f1_01[0]`,
  'form6781.ssn':  `${P}.f1_02[0]`,

  // Part I: Section 1256 Contracts — Line 1 table (3 rows)
  'form6781.line1.r1.desc': `${P}.Table_Line1[0].Row1[0].f1_03[0]`,
  'form6781.line1.r1.gain': `${P}.Table_Line1[0].Row1[0].f1_04[0]`,
  'form6781.line1.r1.loss': `${P}.Table_Line1[0].Row1[0].f1_05[0]`,
  'form6781.line1.r2.desc': `${P}.Table_Line1[0].Row2[0].f1_06[0]`,
  'form6781.line1.r2.gain': `${P}.Table_Line1[0].Row2[0].f1_07[0]`,
  'form6781.line1.r2.loss': `${P}.Table_Line1[0].Row2[0].f1_08[0]`,
  'form6781.line1.r3.desc': `${P}.Table_Line1[0].Row3[0].f1_09[0]`,
  'form6781.line1.r3.gain': `${P}.Table_Line1[0].Row3[0].f1_10[0]`,
  'form6781.line1.r3.loss': `${P}.Table_Line1[0].Row3[0].f1_11[0]`,

  // Part I summary lines
  'form6781.line2':  `${P}.f1_12[0]`,  // Add amounts in column (b)
  'form6781.line3':  `${P}.f1_13[0]`,  // Add amounts in column (c)
  'form6781.line4':  `${P}.f1_14[0]`,  // Net gain or loss (line 2 + line 3)
  'form6781.line5':  `${P}.f1_15[0]`,  // Form 1099-B adjustments
  'form6781.line6':  `${P}.f1_16[0]`,  // Combine lines 4 and 5
  'form6781.line7':  `${P}.f1_17[0]`,  // Net section 1256 contracts loss election
  'form6781.line8':  `${P}.f1_18[0]`,  // Combine lines 6 and 7
  'form6781.line9a': `${P}.f1_19[0]`,  // 40% of line 8 — short-term capital gain/loss
  'form6781.line9b': `${P}.f1_20[0]`,  // 60% of line 8 — long-term capital gain/loss

  // Part II: Straddles — Line 10 table (2 rows × 8 columns)
  'form6781.line10.r1.desc':     `${P}.Table_Line10[0].Row1[0].f1_21[0]`,
  'form6781.line10.r1.dateEnter':`${P}.Table_Line10[0].Row1[0].f1_22[0]`,
  'form6781.line10.r1.dateClose':`${P}.Table_Line10[0].Row1[0].f1_23[0]`,
  'form6781.line10.r1.grossSale':`${P}.Table_Line10[0].Row1[0].f1_24[0]`,
  'form6781.line10.r1.cost':     `${P}.Table_Line10[0].Row1[0].f1_25[0]`,
  'form6781.line10.r1.gainLoss': `${P}.Table_Line10[0].Row1[0].f1_26[0]`,
  'form6781.line10.r1.unrecog':  `${P}.Table_Line10[0].Row1[0].f1_27[0]`,
  'form6781.line10.r1.recognized':`${P}.Table_Line10[0].Row1[0].f1_28[0]`,
  'form6781.line10.r2.desc':     `${P}.Table_Line10[0].Row2[0].f1_29[0]`,
  'form6781.line10.r2.dateEnter':`${P}.Table_Line10[0].Row2[0].f1_30[0]`,
  'form6781.line10.r2.dateClose':`${P}.Table_Line10[0].Row2[0].f1_31[0]`,
  'form6781.line10.r2.grossSale':`${P}.Table_Line10[0].Row2[0].f1_32[0]`,
  'form6781.line10.r2.cost':     `${P}.Table_Line10[0].Row2[0].f1_33[0]`,
  'form6781.line10.r2.gainLoss': `${P}.Table_Line10[0].Row2[0].f1_34[0]`,
  'form6781.line10.r2.unrecog':  `${P}.Table_Line10[0].Row2[0].f1_35[0]`,
  'form6781.line10.r2.recognized':`${P}.Table_Line10[0].Row2[0].f1_36[0]`,

  // Lines 11-13
  'form6781.line11': `${P}.f1_37[0]`,  // Total straddle losses recognized
  'form6781.line13': `${P}.f1_38[0]`,  // Total straddle gains recognized

  // Line 12 table (2 rows × 6 columns)
  'form6781.line12.r1.desc':     `${P}.Table_Line12[0].Row1[0].f1_39[0]`,
  'form6781.line12.r1.dateEnter':`${P}.Table_Line12[0].Row1[0].f1_40[0]`,
  'form6781.line12.r1.dateClose':`${P}.Table_Line12[0].Row1[0].f1_41[0]`,
  'form6781.line12.r1.grossSale':`${P}.Table_Line12[0].Row1[0].f1_42[0]`,
  'form6781.line12.r1.cost':     `${P}.Table_Line12[0].Row1[0].f1_43[0]`,
  'form6781.line12.r1.gain':     `${P}.Table_Line12[0].Row1[0].f1_44[0]`,
  'form6781.line12.r2.desc':     `${P}.Table_Line12[0].Row2[0].f1_45[0]`,
  'form6781.line12.r2.dateEnter':`${P}.Table_Line12[0].Row2[0].f1_46[0]`,
  'form6781.line12.r2.dateClose':`${P}.Table_Line12[0].Row2[0].f1_47[0]`,
  'form6781.line12.r2.grossSale':`${P}.Table_Line12[0].Row2[0].f1_48[0]`,
  'form6781.line12.r2.cost':     `${P}.Table_Line12[0].Row2[0].f1_49[0]`,
  'form6781.line12.r2.gain':     `${P}.Table_Line12[0].Row2[0].f1_50[0]`,

  // Lines 13-14 summary
  'form6781.line13b': `${P}.f1_51[0]`, // Total of column (f) from line 12
  'form6781.line13c': `${P}.f1_52[0]`, // Net gain or loss from straddles

  // Line 14 table: unrecognized gains on open straddles (3 rows × 5 columns)
  'form6781.line14.r1.desc':    `${P}.Table_Line14[0].Row1[0].f1_53[0]`,
  'form6781.line14.r1.dateEnter':`${P}.Table_Line14[0].Row1[0].f1_54[0]`,
  'form6781.line14.r1.fmv':     `${P}.Table_Line14[0].Row1[0].f1_55[0]`,
  'form6781.line14.r1.cost':    `${P}.Table_Line14[0].Row1[0].f1_56[0]`,
  'form6781.line14.r1.unrecog': `${P}.Table_Line14[0].Row1[0].f1_57[0]`,
  'form6781.line14.r2.desc':    `${P}.Table_Line14[0].Row2[0].f1_58[0]`,
  'form6781.line14.r2.dateEnter':`${P}.Table_Line14[0].Row2[0].f1_59[0]`,
  'form6781.line14.r2.fmv':     `${P}.Table_Line14[0].Row2[0].f1_60[0]`,
  'form6781.line14.r2.cost':    `${P}.Table_Line14[0].Row2[0].f1_61[0]`,
  'form6781.line14.r2.unrecog': `${P}.Table_Line14[0].Row2[0].f1_62[0]`,
  'form6781.line14.r3.desc':    `${P}.Table_Line14[0].Row3[0].f1_63[0]`,
  'form6781.line14.r3.dateEnter':`${P}.Table_Line14[0].Row3[0].f1_64[0]`,
  'form6781.line14.r3.fmv':     `${P}.Table_Line14[0].Row3[0].f1_65[0]`,
  'form6781.line14.r3.cost':    `${P}.Table_Line14[0].Row3[0].f1_66[0]`,
  'form6781.line14.r3.unrecog': `${P}.Table_Line14[0].Row3[0].f1_67[0]`,
};

export function mapForm6781ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_6781_FIELD_MAP[item.line];
    if (pdfField) {
      // Description and date fields use label
      if (item.line.endsWith('.desc') || item.line.includes('date')) {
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

export function getForm6781FieldMap(): Record<string, string> {
  return { ...FORM_6781_FIELD_MAP };
}
