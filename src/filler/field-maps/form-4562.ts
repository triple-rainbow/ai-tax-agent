import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 4562 PDF.
 * Verified via inspect-pdf-fields.ts against f4562-2025.pdf.
 *
 * Page 1:
 *   Header: f1_1 (name), f1_2 (business/activity), f1_3 (EIN), f1_4 (identifying number)
 *   Part I: Section 179 Election (lines 1-13): f1_5..f1_25
 *   Section B: MACRS depreciation table (lines 19a-19j): f1_26..f1_97 (12 rows × 6 cols)
 *   Section C: MACRS depreciation table (lines 20a-20e): f1_98..f1_127 (5 rows × 6 cols)
 *
 * Page 2:
 *   Header: f2_1 (name), f2_2 (identifying number)
 *   Part III: Summary (lines 21-22): f2_3..f2_4
 *   Part IV: Listed property (lines 24-36): tables with checkboxes
 *   Part V: Line 26 table (3 rows × 9 cols): f2_6..f2_32
 *   Part V: Line 27 table (3 rows × 8 cols): f2_33..f2_56
 *   Summary: f2_57..f2_58
 *   Part V continued: Lines 30-33 tables: f2_59..f2_82
 *
 * Page 3:
 *   Part VI: Amortization (lines 42-44)
 *   Line 42 table (2 rows × 6 cols): f3_1..f3_12
 *   Lines 43-44: f3_13..f3_14
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';
const P3 = 'topmostSubform[0].Page3[0]';

const FORM_4562_FIELD_MAP: Record<string, string> = {
  // Header
  'form4562.name':     `${P1}.f1_1[0]`,
  'form4562.business': `${P1}.f1_2[0]`,
  'form4562.ein':      `${P1}.f1_3[0]`,
  'form4562.id':       `${P1}.f1_4[0]`,

  // Part I: Section 179 Election to Expense
  'form4562.line1':  `${P1}.f1_5[0]`,   // Maximum amount ($1,250,000 for 2025)
  'form4562.line2':  `${P1}.f1_6[0]`,   // Total cost of section 179 property placed in service
  'form4562.line3':  `${P1}.f1_7[0]`,   // Threshold cost ($3,130,000 for 2025)
  'form4562.line4':  `${P1}.f1_8[0]`,   // Reduction (line 2 - line 3, if > 0)
  // Line 5: Tentative deduction (line 1 - line 4)
  // Line 6 table: 2 rows (description, cost, elected)
  'form4562.line6.r1.desc':    `${P1}.Table_Ln6[0].BodyRow1[0].f1_9[0]`,
  'form4562.line6.r1.cost':    `${P1}.Table_Ln6[0].BodyRow1[0].f1_10[0]`,
  'form4562.line6.r1.elected': `${P1}.Table_Ln6[0].BodyRow1[0].f1_11[0]`,
  'form4562.line6.r2.desc':    `${P1}.Table_Ln6[0].BodyRow2[0].f1_12[0]`,
  'form4562.line6.r2.cost':    `${P1}.Table_Ln6[0].BodyRow2[0].f1_13[0]`,
  'form4562.line6.r2.elected': `${P1}.Table_Ln6[0].BodyRow2[0].f1_14[0]`,
  'form4562.line7':  `${P1}.f1_15[0]`,  // Listed property (from Part V)
  'form4562.line8':  `${P1}.f1_16[0]`,  // Total elected (lines 6 + 7)
  'form4562.line9':  `${P1}.f1_17[0]`,  // Tentative deduction (smaller of 5 or 8)
  'form4562.line10': `${P1}.f1_18[0]`,  // Carryover from prior year
  'form4562.line11': `${P1}.f1_19[0]`,  // Business income limitation
  'form4562.line12': `${P1}.f1_20[0]`,  // Section 179 deduction (smaller of 9 or 11)
  'form4562.line13': `${P1}.f1_21[0]`,  // Carryover to next year

  // Part II: Special Depreciation Allowance (Bonus)
  'form4562.line14': `${P1}.f1_22[0]`,  // Special depreciation allowance
  'form4562.line15': `${P1}.f1_23[0]`,  // Election out of special allowance
  'form4562.line16': `${P1}.f1_24[0]`,  // Other depreciation
  'form4562.line17': `${P1}.f1_25[0]`,  // MACRS listed property depreciation

  // Section B: MACRS Depreciation — General (19a-19j, 6 cols each)
  // 19a: 3-year property
  'form4562.line19a.datePlaced': `${P1}.SectionBTable[0].Line19a[0].f1_26[0]`,
  'form4562.line19a.cost':       `${P1}.SectionBTable[0].Line19a[0].f1_27[0]`,
  'form4562.line19a.businessPct':`${P1}.SectionBTable[0].Line19a[0].f1_28[0]`,
  'form4562.line19a.recovery':   `${P1}.SectionBTable[0].Line19a[0].f1_29[0]`,
  'form4562.line19a.convention': `${P1}.SectionBTable[0].Line19a[0].f1_30[0]`,
  'form4562.line19a.deduction':  `${P1}.SectionBTable[0].Line19a[0].f1_31[0]`,
  // 19b: 5-year property
  'form4562.line19b.datePlaced': `${P1}.SectionBTable[0].Line19b[0].f1_32[0]`,
  'form4562.line19b.cost':       `${P1}.SectionBTable[0].Line19b[0].f1_33[0]`,
  'form4562.line19b.businessPct':`${P1}.SectionBTable[0].Line19b[0].f1_34[0]`,
  'form4562.line19b.recovery':   `${P1}.SectionBTable[0].Line19b[0].f1_35[0]`,
  'form4562.line19b.convention': `${P1}.SectionBTable[0].Line19b[0].f1_36[0]`,
  'form4562.line19b.deduction':  `${P1}.SectionBTable[0].Line19b[0].f1_37[0]`,
  // 19c: 7-year property
  'form4562.line19c.datePlaced': `${P1}.SectionBTable[0].Line19c[0].f1_38[0]`,
  'form4562.line19c.cost':       `${P1}.SectionBTable[0].Line19c[0].f1_39[0]`,
  'form4562.line19c.businessPct':`${P1}.SectionBTable[0].Line19c[0].f1_40[0]`,
  'form4562.line19c.recovery':   `${P1}.SectionBTable[0].Line19c[0].f1_41[0]`,
  'form4562.line19c.convention': `${P1}.SectionBTable[0].Line19c[0].f1_42[0]`,
  'form4562.line19c.deduction':  `${P1}.SectionBTable[0].Line19c[0].f1_43[0]`,
  // 19d: 10-year property
  'form4562.line19d.datePlaced': `${P1}.SectionBTable[0].Line19d[0].f1_44[0]`,
  'form4562.line19d.cost':       `${P1}.SectionBTable[0].Line19d[0].f1_45[0]`,
  'form4562.line19d.businessPct':`${P1}.SectionBTable[0].Line19d[0].f1_46[0]`,
  'form4562.line19d.recovery':   `${P1}.SectionBTable[0].Line19d[0].f1_47[0]`,
  'form4562.line19d.convention': `${P1}.SectionBTable[0].Line19d[0].f1_48[0]`,
  'form4562.line19d.deduction':  `${P1}.SectionBTable[0].Line19d[0].f1_49[0]`,
  // 19e: 15-year property
  'form4562.line19e.datePlaced': `${P1}.SectionBTable[0].Line19e[0].f1_50[0]`,
  'form4562.line19e.cost':       `${P1}.SectionBTable[0].Line19e[0].f1_51[0]`,
  'form4562.line19e.businessPct':`${P1}.SectionBTable[0].Line19e[0].f1_52[0]`,
  'form4562.line19e.recovery':   `${P1}.SectionBTable[0].Line19e[0].f1_53[0]`,
  'form4562.line19e.convention': `${P1}.SectionBTable[0].Line19e[0].f1_54[0]`,
  'form4562.line19e.deduction':  `${P1}.SectionBTable[0].Line19e[0].f1_55[0]`,
  // 19f: 20-year property
  'form4562.line19f.datePlaced': `${P1}.SectionBTable[0].Line19f[0].f1_56[0]`,
  'form4562.line19f.cost':       `${P1}.SectionBTable[0].Line19f[0].f1_57[0]`,
  'form4562.line19f.businessPct':`${P1}.SectionBTable[0].Line19f[0].f1_58[0]`,
  'form4562.line19f.recovery':   `${P1}.SectionBTable[0].Line19f[0].f1_59[0]`,
  'form4562.line19f.convention': `${P1}.SectionBTable[0].Line19f[0].f1_60[0]`,
  'form4562.line19f.deduction':  `${P1}.SectionBTable[0].Line19f[0].f1_61[0]`,
  // 19g: 25-year property
  'form4562.line19g.datePlaced': `${P1}.SectionBTable[0].Line19g[0].f1_62[0]`,
  'form4562.line19g.cost':       `${P1}.SectionBTable[0].Line19g[0].f1_63[0]`,
  'form4562.line19g.businessPct':`${P1}.SectionBTable[0].Line19g[0].f1_64[0]`,
  'form4562.line19g.recovery':   `${P1}.SectionBTable[0].Line19g[0].f1_65[0]`,
  'form4562.line19g.convention': `${P1}.SectionBTable[0].Line19g[0].f1_66[0]`,
  'form4562.line19g.deduction':  `${P1}.SectionBTable[0].Line19g[0].f1_67[0]`,
  // 19h: Residential rental (27.5 year)
  'form4562.line19h.datePlaced': `${P1}.SectionBTable[0].Line19h[0].f1_68[0]`,
  'form4562.line19h.cost':       `${P1}.SectionBTable[0].Line19h[0].f1_69[0]`,
  'form4562.line19h.businessPct':`${P1}.SectionBTable[0].Line19h[0].f1_70[0]`,
  'form4562.line19h.recovery':   `${P1}.SectionBTable[0].Line19h[0].f1_71[0]`,
  'form4562.line19h.convention': `${P1}.SectionBTable[0].Line19h[0].f1_72[0]`,
  'form4562.line19h.deduction':  `${P1}.SectionBTable[0].Line19h[0].f1_73[0]`,
  // 19i row 1: Nonresidential real (39 year)
  'form4562.line19i1.datePlaced': `${P1}.SectionBTable[0].Line19i_1[0].f1_74[0]`,
  'form4562.line19i1.cost':       `${P1}.SectionBTable[0].Line19i_1[0].f1_75[0]`,
  'form4562.line19i1.businessPct':`${P1}.SectionBTable[0].Line19i_1[0].f1_76[0]`,
  'form4562.line19i1.recovery':   `${P1}.SectionBTable[0].Line19i_1[0].f1_77[0]`,
  'form4562.line19i1.convention': `${P1}.SectionBTable[0].Line19i_1[0].f1_78[0]`,
  'form4562.line19i1.deduction':  `${P1}.SectionBTable[0].Line19i_1[0].f1_79[0]`,
  // 19i row 2
  'form4562.line19i2.datePlaced': `${P1}.SectionBTable[0].Line19i_2[0].f1_80[0]`,
  'form4562.line19i2.cost':       `${P1}.SectionBTable[0].Line19i_2[0].f1_81[0]`,
  'form4562.line19i2.businessPct':`${P1}.SectionBTable[0].Line19i_2[0].f1_82[0]`,
  'form4562.line19i2.recovery':   `${P1}.SectionBTable[0].Line19i_2[0].f1_83[0]`,
  'form4562.line19i2.convention': `${P1}.SectionBTable[0].Line19i_2[0].f1_84[0]`,
  'form4562.line19i2.deduction':  `${P1}.SectionBTable[0].Line19i_2[0].f1_85[0]`,
  // 19j row 1
  'form4562.line19j1.datePlaced': `${P1}.SectionBTable[0].Line19j_1[0].f1_86[0]`,
  'form4562.line19j1.cost':       `${P1}.SectionBTable[0].Line19j_1[0].f1_87[0]`,
  'form4562.line19j1.businessPct':`${P1}.SectionBTable[0].Line19j_1[0].f1_88[0]`,
  'form4562.line19j1.recovery':   `${P1}.SectionBTable[0].Line19j_1[0].f1_89[0]`,
  'form4562.line19j1.convention': `${P1}.SectionBTable[0].Line19j_1[0].f1_90[0]`,
  'form4562.line19j1.deduction':  `${P1}.SectionBTable[0].Line19j_1[0].f1_91[0]`,
  // 19j row 2
  'form4562.line19j2.datePlaced': `${P1}.SectionBTable[0].Line19j_2[0].f1_92[0]`,
  'form4562.line19j2.cost':       `${P1}.SectionBTable[0].Line19j_2[0].f1_93[0]`,
  'form4562.line19j2.businessPct':`${P1}.SectionBTable[0].Line19j_2[0].f1_94[0]`,
  'form4562.line19j2.recovery':   `${P1}.SectionBTable[0].Line19j_2[0].f1_95[0]`,
  'form4562.line19j2.convention': `${P1}.SectionBTable[0].Line19j_2[0].f1_96[0]`,
  'form4562.line19j2.deduction':  `${P1}.SectionBTable[0].Line19j_2[0].f1_97[0]`,

  // Section C: MACRS depreciation — Assets placed in service before current year (20a-20e)
  'form4562.line20a.classification': `${P1}.SectionCTable[0].Line20a[0].f1_98[0]`,
  'form4562.line20a.datePlaced':     `${P1}.SectionCTable[0].Line20a[0].f1_99[0]`,
  'form4562.line20a.cost':           `${P1}.SectionCTable[0].Line20a[0].f1_100[0]`,
  'form4562.line20a.recovery':       `${P1}.SectionCTable[0].Line20a[0].f1_101[0]`,
  'form4562.line20a.convention':     `${P1}.SectionCTable[0].Line20a[0].f1_102[0]`,
  'form4562.line20a.deduction':      `${P1}.SectionCTable[0].Line20a[0].f1_103[0]`,
  'form4562.line20b.classification': `${P1}.SectionCTable[0].Line20b[0].f1_104[0]`,
  'form4562.line20b.datePlaced':     `${P1}.SectionCTable[0].Line20b[0].f1_105[0]`,
  'form4562.line20b.cost':           `${P1}.SectionCTable[0].Line20b[0].f1_106[0]`,
  'form4562.line20b.recovery':       `${P1}.SectionCTable[0].Line20b[0].f1_107[0]`,
  'form4562.line20b.convention':     `${P1}.SectionCTable[0].Line20b[0].f1_108[0]`,
  'form4562.line20b.deduction':      `${P1}.SectionCTable[0].Line20b[0].f1_109[0]`,
  'form4562.line20c.classification': `${P1}.SectionCTable[0].Line20c[0].f1_110[0]`,
  'form4562.line20c.datePlaced':     `${P1}.SectionCTable[0].Line20c[0].f1_111[0]`,
  'form4562.line20c.cost':           `${P1}.SectionCTable[0].Line20c[0].f1_112[0]`,
  'form4562.line20c.recovery':       `${P1}.SectionCTable[0].Line20c[0].f1_113[0]`,
  'form4562.line20c.convention':     `${P1}.SectionCTable[0].Line20c[0].f1_114[0]`,
  'form4562.line20c.deduction':      `${P1}.SectionCTable[0].Line20c[0].f1_115[0]`,
  'form4562.line20d.classification': `${P1}.SectionCTable[0].Line20d[0].f1_116[0]`,
  'form4562.line20d.datePlaced':     `${P1}.SectionCTable[0].Line20d[0].f1_117[0]`,
  'form4562.line20d.cost':           `${P1}.SectionCTable[0].Line20d[0].f1_118[0]`,
  'form4562.line20d.recovery':       `${P1}.SectionCTable[0].Line20d[0].f1_119[0]`,
  'form4562.line20d.convention':     `${P1}.SectionCTable[0].Line20d[0].f1_120[0]`,
  'form4562.line20d.deduction':      `${P1}.SectionCTable[0].Line20d[0].f1_121[0]`,
  'form4562.line20e.classification': `${P1}.SectionCTable[0].Line20e[0].f1_122[0]`,
  'form4562.line20e.datePlaced':     `${P1}.SectionCTable[0].Line20e[0].f1_123[0]`,
  'form4562.line20e.cost':           `${P1}.SectionCTable[0].Line20e[0].f1_124[0]`,
  'form4562.line20e.recovery':       `${P1}.SectionCTable[0].Line20e[0].f1_125[0]`,
  'form4562.line20e.convention':     `${P1}.SectionCTable[0].Line20e[0].f1_126[0]`,
  'form4562.line20e.deduction':      `${P1}.SectionCTable[0].Line20e[0].f1_127[0]`,

  // Page 2: Part III Summary
  'form4562.p2.name': `${P2}.f2_1[0]`,
  'form4562.p2.id':   `${P2}.f2_2[0]`,
  'form4562.line21':  `${P2}.f2_3[0]`,  // Listed property depreciation (from Part V)
  'form4562.line22':  `${P2}.f2_4[0]`,  // Total depreciation (sum of Parts I-III, V, VI)

  // Part IV: Summary line
  'form4562.line23': `${P2}.f2_5[0]`,   // Listed property — election out

  // Part VI: Amortization (Page 3)
  // Line 42 table: 2 rows × 6 cols
  'form4562.line42.r1.desc':     `${P3}.PartVITable[0].BodyRow1[0].f3_1[0]`,
  'form4562.line42.r1.dateBegin':`${P3}.PartVITable[0].BodyRow1[0].f3_2[0]`,
  'form4562.line42.r1.amount':   `${P3}.PartVITable[0].BodyRow1[0].f3_3[0]`,
  'form4562.line42.r1.code':     `${P3}.PartVITable[0].BodyRow1[0].f3_4[0]`,
  'form4562.line42.r1.period':   `${P3}.PartVITable[0].BodyRow1[0].f3_5[0]`,
  'form4562.line42.r1.deduction':`${P3}.PartVITable[0].BodyRow1[0].f3_6[0]`,
  'form4562.line42.r2.desc':     `${P3}.PartVITable[0].BodyRow2[0].f3_7[0]`,
  'form4562.line42.r2.dateBegin':`${P3}.PartVITable[0].BodyRow2[0].f3_8[0]`,
  'form4562.line42.r2.amount':   `${P3}.PartVITable[0].BodyRow2[0].f3_9[0]`,
  'form4562.line42.r2.code':     `${P3}.PartVITable[0].BodyRow2[0].f3_10[0]`,
  'form4562.line42.r2.period':   `${P3}.PartVITable[0].BodyRow2[0].f3_11[0]`,
  'form4562.line42.r2.deduction':`${P3}.PartVITable[0].BodyRow2[0].f3_12[0]`,
  // Lines 43-44
  'form4562.line43': `${P3}.f3_13[0]`,  // Total amortization (current year)
  'form4562.line44': `${P3}.f3_14[0]`,  // Total (line 43 + prior year amortization)
};

export function mapForm4562ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_4562_FIELD_MAP[item.line];
    if (pdfField) {
      if (item.line.endsWith('.desc') || item.line.endsWith('.dateBegin') ||
          item.line.endsWith('.datePlaced') || item.line.endsWith('.code') ||
          item.line.endsWith('.period') || item.line.endsWith('.convention') ||
          item.line.endsWith('.recovery') || item.line.endsWith('.classification') ||
          item.line.endsWith('.businessPct') ||
          item.line === 'form4562.name' || item.line === 'form4562.business' ||
          item.line === 'form4562.ein' || item.line === 'form4562.id' ||
          item.line === 'form4562.p2.name' || item.line === 'form4562.p2.id') {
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

export function getForm4562FieldMap(): Record<string, string> {
  return { ...FORM_4562_FIELD_MAP };
}
