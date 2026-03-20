import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 8949 PDF.
 * Verified via inspect-pdf-fields.ts against f8949-2025.pdf.
 *
 * Form 8949 has two pages:
 *   Page 1 = Part I (Short-Term: held one year or less)
 *   Page 2 = Part II (Long-Term: held more than one year)
 *
 * Each part has 11 transaction rows with 8 columns each:
 *   (a) Description, (b) Date acquired, (c) Date sold,
 *   (d) Proceeds, (e) Cost basis, (f) Adjustment code,
 *   (g) Adjustment amount, (h) Gain or loss
 *
 * Plus 5 totals fields at the bottom of each part:
 *   f{p}_91..95 (Page 1) / f{p}_91..95 (Page 2) — totals for columns d, e, g, h, and an extra
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';

const FORM_8949_FIELD_MAP: Record<string, string> = {
  // Header
  'form8949.name':  `${P1}.f1_01[0]`,
  'form8949.ssn':   `${P1}.f1_02[0]`,

  // Part I — Short-Term transactions (rows 1-11)
  // Row 1
  'form8949.st.r1.desc':       `${P1}.Table_Line1_Part1[0].Row1[0].f1_03[0]`,
  'form8949.st.r1.dateAcq':    `${P1}.Table_Line1_Part1[0].Row1[0].f1_04[0]`,
  'form8949.st.r1.dateSold':   `${P1}.Table_Line1_Part1[0].Row1[0].f1_05[0]`,
  'form8949.st.r1.proceeds':   `${P1}.Table_Line1_Part1[0].Row1[0].f1_06[0]`,
  'form8949.st.r1.cost':       `${P1}.Table_Line1_Part1[0].Row1[0].f1_07[0]`,
  'form8949.st.r1.adjCode':    `${P1}.Table_Line1_Part1[0].Row1[0].f1_08[0]`,
  'form8949.st.r1.adjAmt':     `${P1}.Table_Line1_Part1[0].Row1[0].f1_09[0]`,
  'form8949.st.r1.gainLoss':   `${P1}.Table_Line1_Part1[0].Row1[0].f1_10[0]`,
  // Row 2
  'form8949.st.r2.desc':       `${P1}.Table_Line1_Part1[0].Row2[0].f1_11[0]`,
  'form8949.st.r2.dateAcq':    `${P1}.Table_Line1_Part1[0].Row2[0].f1_12[0]`,
  'form8949.st.r2.dateSold':   `${P1}.Table_Line1_Part1[0].Row2[0].f1_13[0]`,
  'form8949.st.r2.proceeds':   `${P1}.Table_Line1_Part1[0].Row2[0].f1_14[0]`,
  'form8949.st.r2.cost':       `${P1}.Table_Line1_Part1[0].Row2[0].f1_15[0]`,
  'form8949.st.r2.adjCode':    `${P1}.Table_Line1_Part1[0].Row2[0].f1_16[0]`,
  'form8949.st.r2.adjAmt':     `${P1}.Table_Line1_Part1[0].Row2[0].f1_17[0]`,
  'form8949.st.r2.gainLoss':   `${P1}.Table_Line1_Part1[0].Row2[0].f1_18[0]`,
  // Row 3
  'form8949.st.r3.desc':       `${P1}.Table_Line1_Part1[0].Row3[0].f1_19[0]`,
  'form8949.st.r3.dateAcq':    `${P1}.Table_Line1_Part1[0].Row3[0].f1_20[0]`,
  'form8949.st.r3.dateSold':   `${P1}.Table_Line1_Part1[0].Row3[0].f1_21[0]`,
  'form8949.st.r3.proceeds':   `${P1}.Table_Line1_Part1[0].Row3[0].f1_22[0]`,
  'form8949.st.r3.cost':       `${P1}.Table_Line1_Part1[0].Row3[0].f1_23[0]`,
  'form8949.st.r3.adjCode':    `${P1}.Table_Line1_Part1[0].Row3[0].f1_24[0]`,
  'form8949.st.r3.adjAmt':     `${P1}.Table_Line1_Part1[0].Row3[0].f1_25[0]`,
  'form8949.st.r3.gainLoss':   `${P1}.Table_Line1_Part1[0].Row3[0].f1_26[0]`,
  // Row 4
  'form8949.st.r4.desc':       `${P1}.Table_Line1_Part1[0].Row4[0].f1_27[0]`,
  'form8949.st.r4.dateAcq':    `${P1}.Table_Line1_Part1[0].Row4[0].f1_28[0]`,
  'form8949.st.r4.dateSold':   `${P1}.Table_Line1_Part1[0].Row4[0].f1_29[0]`,
  'form8949.st.r4.proceeds':   `${P1}.Table_Line1_Part1[0].Row4[0].f1_30[0]`,
  'form8949.st.r4.cost':       `${P1}.Table_Line1_Part1[0].Row4[0].f1_31[0]`,
  'form8949.st.r4.adjCode':    `${P1}.Table_Line1_Part1[0].Row4[0].f1_32[0]`,
  'form8949.st.r4.adjAmt':     `${P1}.Table_Line1_Part1[0].Row4[0].f1_33[0]`,
  'form8949.st.r4.gainLoss':   `${P1}.Table_Line1_Part1[0].Row4[0].f1_34[0]`,
  // Row 5
  'form8949.st.r5.desc':       `${P1}.Table_Line1_Part1[0].Row5[0].f1_35[0]`,
  'form8949.st.r5.dateAcq':    `${P1}.Table_Line1_Part1[0].Row5[0].f1_36[0]`,
  'form8949.st.r5.dateSold':   `${P1}.Table_Line1_Part1[0].Row5[0].f1_37[0]`,
  'form8949.st.r5.proceeds':   `${P1}.Table_Line1_Part1[0].Row5[0].f1_38[0]`,
  'form8949.st.r5.cost':       `${P1}.Table_Line1_Part1[0].Row5[0].f1_39[0]`,
  'form8949.st.r5.adjCode':    `${P1}.Table_Line1_Part1[0].Row5[0].f1_40[0]`,
  'form8949.st.r5.adjAmt':     `${P1}.Table_Line1_Part1[0].Row5[0].f1_41[0]`,
  'form8949.st.r5.gainLoss':   `${P1}.Table_Line1_Part1[0].Row5[0].f1_42[0]`,
  // Row 6
  'form8949.st.r6.desc':       `${P1}.Table_Line1_Part1[0].Row6[0].f1_43[0]`,
  'form8949.st.r6.dateAcq':    `${P1}.Table_Line1_Part1[0].Row6[0].f1_44[0]`,
  'form8949.st.r6.dateSold':   `${P1}.Table_Line1_Part1[0].Row6[0].f1_45[0]`,
  'form8949.st.r6.proceeds':   `${P1}.Table_Line1_Part1[0].Row6[0].f1_46[0]`,
  'form8949.st.r6.cost':       `${P1}.Table_Line1_Part1[0].Row6[0].f1_47[0]`,
  'form8949.st.r6.adjCode':    `${P1}.Table_Line1_Part1[0].Row6[0].f1_48[0]`,
  'form8949.st.r6.adjAmt':     `${P1}.Table_Line1_Part1[0].Row6[0].f1_49[0]`,
  'form8949.st.r6.gainLoss':   `${P1}.Table_Line1_Part1[0].Row6[0].f1_50[0]`,
  // Row 7
  'form8949.st.r7.desc':       `${P1}.Table_Line1_Part1[0].Row7[0].f1_51[0]`,
  'form8949.st.r7.dateAcq':    `${P1}.Table_Line1_Part1[0].Row7[0].f1_52[0]`,
  'form8949.st.r7.dateSold':   `${P1}.Table_Line1_Part1[0].Row7[0].f1_53[0]`,
  'form8949.st.r7.proceeds':   `${P1}.Table_Line1_Part1[0].Row7[0].f1_54[0]`,
  'form8949.st.r7.cost':       `${P1}.Table_Line1_Part1[0].Row7[0].f1_55[0]`,
  'form8949.st.r7.adjCode':    `${P1}.Table_Line1_Part1[0].Row7[0].f1_56[0]`,
  'form8949.st.r7.adjAmt':     `${P1}.Table_Line1_Part1[0].Row7[0].f1_57[0]`,
  'form8949.st.r7.gainLoss':   `${P1}.Table_Line1_Part1[0].Row7[0].f1_58[0]`,
  // Row 8
  'form8949.st.r8.desc':       `${P1}.Table_Line1_Part1[0].Row8[0].f1_59[0]`,
  'form8949.st.r8.dateAcq':    `${P1}.Table_Line1_Part1[0].Row8[0].f1_60[0]`,
  'form8949.st.r8.dateSold':   `${P1}.Table_Line1_Part1[0].Row8[0].f1_61[0]`,
  'form8949.st.r8.proceeds':   `${P1}.Table_Line1_Part1[0].Row8[0].f1_62[0]`,
  'form8949.st.r8.cost':       `${P1}.Table_Line1_Part1[0].Row8[0].f1_63[0]`,
  'form8949.st.r8.adjCode':    `${P1}.Table_Line1_Part1[0].Row8[0].f1_64[0]`,
  'form8949.st.r8.adjAmt':     `${P1}.Table_Line1_Part1[0].Row8[0].f1_65[0]`,
  'form8949.st.r8.gainLoss':   `${P1}.Table_Line1_Part1[0].Row8[0].f1_66[0]`,
  // Row 9
  'form8949.st.r9.desc':       `${P1}.Table_Line1_Part1[0].Row9[0].f1_67[0]`,
  'form8949.st.r9.dateAcq':    `${P1}.Table_Line1_Part1[0].Row9[0].f1_68[0]`,
  'form8949.st.r9.dateSold':   `${P1}.Table_Line1_Part1[0].Row9[0].f1_69[0]`,
  'form8949.st.r9.proceeds':   `${P1}.Table_Line1_Part1[0].Row9[0].f1_70[0]`,
  'form8949.st.r9.cost':       `${P1}.Table_Line1_Part1[0].Row9[0].f1_71[0]`,
  'form8949.st.r9.adjCode':    `${P1}.Table_Line1_Part1[0].Row9[0].f1_72[0]`,
  'form8949.st.r9.adjAmt':     `${P1}.Table_Line1_Part1[0].Row9[0].f1_73[0]`,
  'form8949.st.r9.gainLoss':   `${P1}.Table_Line1_Part1[0].Row9[0].f1_74[0]`,
  // Row 10
  'form8949.st.r10.desc':      `${P1}.Table_Line1_Part1[0].Row10[0].f1_75[0]`,
  'form8949.st.r10.dateAcq':   `${P1}.Table_Line1_Part1[0].Row10[0].f1_76[0]`,
  'form8949.st.r10.dateSold':  `${P1}.Table_Line1_Part1[0].Row10[0].f1_77[0]`,
  'form8949.st.r10.proceeds':  `${P1}.Table_Line1_Part1[0].Row10[0].f1_78[0]`,
  'form8949.st.r10.cost':      `${P1}.Table_Line1_Part1[0].Row10[0].f1_79[0]`,
  'form8949.st.r10.adjCode':   `${P1}.Table_Line1_Part1[0].Row10[0].f1_80[0]`,
  'form8949.st.r10.adjAmt':    `${P1}.Table_Line1_Part1[0].Row10[0].f1_81[0]`,
  'form8949.st.r10.gainLoss':  `${P1}.Table_Line1_Part1[0].Row10[0].f1_82[0]`,
  // Row 11
  'form8949.st.r11.desc':      `${P1}.Table_Line1_Part1[0].Row11[0].f1_83[0]`,
  'form8949.st.r11.dateAcq':   `${P1}.Table_Line1_Part1[0].Row11[0].f1_84[0]`,
  'form8949.st.r11.dateSold':  `${P1}.Table_Line1_Part1[0].Row11[0].f1_85[0]`,
  'form8949.st.r11.proceeds':  `${P1}.Table_Line1_Part1[0].Row11[0].f1_86[0]`,
  'form8949.st.r11.cost':      `${P1}.Table_Line1_Part1[0].Row11[0].f1_87[0]`,
  'form8949.st.r11.adjCode':   `${P1}.Table_Line1_Part1[0].Row11[0].f1_88[0]`,
  'form8949.st.r11.adjAmt':    `${P1}.Table_Line1_Part1[0].Row11[0].f1_89[0]`,
  'form8949.st.r11.gainLoss':  `${P1}.Table_Line1_Part1[0].Row11[0].f1_90[0]`,
  // Part I Totals (line 2)
  'form8949.st.totalProceeds':  `${P1}.f1_91[0]`,
  'form8949.st.totalCost':      `${P1}.f1_92[0]`,
  'form8949.st.totalAdjAmt':    `${P1}.f1_93[0]`,
  'form8949.st.totalGainLoss':  `${P1}.f1_94[0]`,

  // Part II header
  'form8949.lt.name': `${P2}.f2_01[0]`,
  'form8949.lt.ssn':  `${P2}.f2_02[0]`,

  // Part II — Long-Term transactions (rows 1-11)
  // Row 1
  'form8949.lt.r1.desc':       `${P2}.Table_Line1_Part2[0].Row1[0].f2_03[0]`,
  'form8949.lt.r1.dateAcq':    `${P2}.Table_Line1_Part2[0].Row1[0].f2_04[0]`,
  'form8949.lt.r1.dateSold':   `${P2}.Table_Line1_Part2[0].Row1[0].f2_05[0]`,
  'form8949.lt.r1.proceeds':   `${P2}.Table_Line1_Part2[0].Row1[0].f2_06[0]`,
  'form8949.lt.r1.cost':       `${P2}.Table_Line1_Part2[0].Row1[0].f2_07[0]`,
  'form8949.lt.r1.adjCode':    `${P2}.Table_Line1_Part2[0].Row1[0].f2_08[0]`,
  'form8949.lt.r1.adjAmt':     `${P2}.Table_Line1_Part2[0].Row1[0].f2_09[0]`,
  'form8949.lt.r1.gainLoss':   `${P2}.Table_Line1_Part2[0].Row1[0].f2_10[0]`,
  // Row 2
  'form8949.lt.r2.desc':       `${P2}.Table_Line1_Part2[0].Row2[0].f2_11[0]`,
  'form8949.lt.r2.dateAcq':    `${P2}.Table_Line1_Part2[0].Row2[0].f2_12[0]`,
  'form8949.lt.r2.dateSold':   `${P2}.Table_Line1_Part2[0].Row2[0].f2_13[0]`,
  'form8949.lt.r2.proceeds':   `${P2}.Table_Line1_Part2[0].Row2[0].f2_14[0]`,
  'form8949.lt.r2.cost':       `${P2}.Table_Line1_Part2[0].Row2[0].f2_15[0]`,
  'form8949.lt.r2.adjCode':    `${P2}.Table_Line1_Part2[0].Row2[0].f2_16[0]`,
  'form8949.lt.r2.adjAmt':     `${P2}.Table_Line1_Part2[0].Row2[0].f2_17[0]`,
  'form8949.lt.r2.gainLoss':   `${P2}.Table_Line1_Part2[0].Row2[0].f2_18[0]`,
  // Row 3
  'form8949.lt.r3.desc':       `${P2}.Table_Line1_Part2[0].Row3[0].f2_19[0]`,
  'form8949.lt.r3.dateAcq':    `${P2}.Table_Line1_Part2[0].Row3[0].f2_20[0]`,
  'form8949.lt.r3.dateSold':   `${P2}.Table_Line1_Part2[0].Row3[0].f2_21[0]`,
  'form8949.lt.r3.proceeds':   `${P2}.Table_Line1_Part2[0].Row3[0].f2_22[0]`,
  'form8949.lt.r3.cost':       `${P2}.Table_Line1_Part2[0].Row3[0].f2_23[0]`,
  'form8949.lt.r3.adjCode':    `${P2}.Table_Line1_Part2[0].Row3[0].f2_24[0]`,
  'form8949.lt.r3.adjAmt':     `${P2}.Table_Line1_Part2[0].Row3[0].f2_25[0]`,
  'form8949.lt.r3.gainLoss':   `${P2}.Table_Line1_Part2[0].Row3[0].f2_26[0]`,
  // Row 4
  'form8949.lt.r4.desc':       `${P2}.Table_Line1_Part2[0].Row4[0].f2_27[0]`,
  'form8949.lt.r4.dateAcq':    `${P2}.Table_Line1_Part2[0].Row4[0].f2_28[0]`,
  'form8949.lt.r4.dateSold':   `${P2}.Table_Line1_Part2[0].Row4[0].f2_29[0]`,
  'form8949.lt.r4.proceeds':   `${P2}.Table_Line1_Part2[0].Row4[0].f2_30[0]`,
  'form8949.lt.r4.cost':       `${P2}.Table_Line1_Part2[0].Row4[0].f2_31[0]`,
  'form8949.lt.r4.adjCode':    `${P2}.Table_Line1_Part2[0].Row4[0].f2_32[0]`,
  'form8949.lt.r4.adjAmt':     `${P2}.Table_Line1_Part2[0].Row4[0].f2_33[0]`,
  'form8949.lt.r4.gainLoss':   `${P2}.Table_Line1_Part2[0].Row4[0].f2_34[0]`,
  // Row 5
  'form8949.lt.r5.desc':       `${P2}.Table_Line1_Part2[0].Row5[0].f2_35[0]`,
  'form8949.lt.r5.dateAcq':    `${P2}.Table_Line1_Part2[0].Row5[0].f2_36[0]`,
  'form8949.lt.r5.dateSold':   `${P2}.Table_Line1_Part2[0].Row5[0].f2_37[0]`,
  'form8949.lt.r5.proceeds':   `${P2}.Table_Line1_Part2[0].Row5[0].f2_38[0]`,
  'form8949.lt.r5.cost':       `${P2}.Table_Line1_Part2[0].Row5[0].f2_39[0]`,
  'form8949.lt.r5.adjCode':    `${P2}.Table_Line1_Part2[0].Row5[0].f2_40[0]`,
  'form8949.lt.r5.adjAmt':     `${P2}.Table_Line1_Part2[0].Row5[0].f2_41[0]`,
  'form8949.lt.r5.gainLoss':   `${P2}.Table_Line1_Part2[0].Row5[0].f2_42[0]`,
  // Row 6
  'form8949.lt.r6.desc':       `${P2}.Table_Line1_Part2[0].Row6[0].f2_43[0]`,
  'form8949.lt.r6.dateAcq':    `${P2}.Table_Line1_Part2[0].Row6[0].f2_44[0]`,
  'form8949.lt.r6.dateSold':   `${P2}.Table_Line1_Part2[0].Row6[0].f2_45[0]`,
  'form8949.lt.r6.proceeds':   `${P2}.Table_Line1_Part2[0].Row6[0].f2_46[0]`,
  'form8949.lt.r6.cost':       `${P2}.Table_Line1_Part2[0].Row6[0].f2_47[0]`,
  'form8949.lt.r6.adjCode':    `${P2}.Table_Line1_Part2[0].Row6[0].f2_48[0]`,
  'form8949.lt.r6.adjAmt':     `${P2}.Table_Line1_Part2[0].Row6[0].f2_49[0]`,
  'form8949.lt.r6.gainLoss':   `${P2}.Table_Line1_Part2[0].Row6[0].f2_50[0]`,
  // Row 7
  'form8949.lt.r7.desc':       `${P2}.Table_Line1_Part2[0].Row7[0].f2_51[0]`,
  'form8949.lt.r7.dateAcq':    `${P2}.Table_Line1_Part2[0].Row7[0].f2_52[0]`,
  'form8949.lt.r7.dateSold':   `${P2}.Table_Line1_Part2[0].Row7[0].f2_53[0]`,
  'form8949.lt.r7.proceeds':   `${P2}.Table_Line1_Part2[0].Row7[0].f2_54[0]`,
  'form8949.lt.r7.cost':       `${P2}.Table_Line1_Part2[0].Row7[0].f2_55[0]`,
  'form8949.lt.r7.adjCode':    `${P2}.Table_Line1_Part2[0].Row7[0].f2_56[0]`,
  'form8949.lt.r7.adjAmt':     `${P2}.Table_Line1_Part2[0].Row7[0].f2_57[0]`,
  'form8949.lt.r7.gainLoss':   `${P2}.Table_Line1_Part2[0].Row7[0].f2_58[0]`,
  // Row 8
  'form8949.lt.r8.desc':       `${P2}.Table_Line1_Part2[0].Row8[0].f2_59[0]`,
  'form8949.lt.r8.dateAcq':    `${P2}.Table_Line1_Part2[0].Row8[0].f2_60[0]`,
  'form8949.lt.r8.dateSold':   `${P2}.Table_Line1_Part2[0].Row8[0].f2_61[0]`,
  'form8949.lt.r8.proceeds':   `${P2}.Table_Line1_Part2[0].Row8[0].f2_62[0]`,
  'form8949.lt.r8.cost':       `${P2}.Table_Line1_Part2[0].Row8[0].f2_63[0]`,
  'form8949.lt.r8.adjCode':    `${P2}.Table_Line1_Part2[0].Row8[0].f2_64[0]`,
  'form8949.lt.r8.adjAmt':     `${P2}.Table_Line1_Part2[0].Row8[0].f2_65[0]`,
  'form8949.lt.r8.gainLoss':   `${P2}.Table_Line1_Part2[0].Row8[0].f2_66[0]`,
  // Row 9
  'form8949.lt.r9.desc':       `${P2}.Table_Line1_Part2[0].Row9[0].f2_67[0]`,
  'form8949.lt.r9.dateAcq':    `${P2}.Table_Line1_Part2[0].Row9[0].f2_68[0]`,
  'form8949.lt.r9.dateSold':   `${P2}.Table_Line1_Part2[0].Row9[0].f2_69[0]`,
  'form8949.lt.r9.proceeds':   `${P2}.Table_Line1_Part2[0].Row9[0].f2_70[0]`,
  'form8949.lt.r9.cost':       `${P2}.Table_Line1_Part2[0].Row9[0].f2_71[0]`,
  'form8949.lt.r9.adjCode':    `${P2}.Table_Line1_Part2[0].Row9[0].f2_72[0]`,
  'form8949.lt.r9.adjAmt':     `${P2}.Table_Line1_Part2[0].Row9[0].f2_73[0]`,
  'form8949.lt.r9.gainLoss':   `${P2}.Table_Line1_Part2[0].Row9[0].f2_74[0]`,
  // Row 10
  'form8949.lt.r10.desc':      `${P2}.Table_Line1_Part2[0].Row10[0].f2_75[0]`,
  'form8949.lt.r10.dateAcq':   `${P2}.Table_Line1_Part2[0].Row10[0].f2_76[0]`,
  'form8949.lt.r10.dateSold':  `${P2}.Table_Line1_Part2[0].Row10[0].f2_77[0]`,
  'form8949.lt.r10.proceeds':  `${P2}.Table_Line1_Part2[0].Row10[0].f2_78[0]`,
  'form8949.lt.r10.cost':      `${P2}.Table_Line1_Part2[0].Row10[0].f2_79[0]`,
  'form8949.lt.r10.adjCode':   `${P2}.Table_Line1_Part2[0].Row10[0].f2_80[0]`,
  'form8949.lt.r10.adjAmt':    `${P2}.Table_Line1_Part2[0].Row10[0].f2_81[0]`,
  'form8949.lt.r10.gainLoss':  `${P2}.Table_Line1_Part2[0].Row10[0].f2_82[0]`,
  // Row 11
  'form8949.lt.r11.desc':      `${P2}.Table_Line1_Part2[0].Row11[0].f2_83[0]`,
  'form8949.lt.r11.dateAcq':   `${P2}.Table_Line1_Part2[0].Row11[0].f2_84[0]`,
  'form8949.lt.r11.dateSold':  `${P2}.Table_Line1_Part2[0].Row11[0].f2_85[0]`,
  'form8949.lt.r11.proceeds':  `${P2}.Table_Line1_Part2[0].Row11[0].f2_86[0]`,
  'form8949.lt.r11.cost':      `${P2}.Table_Line1_Part2[0].Row11[0].f2_87[0]`,
  'form8949.lt.r11.adjCode':   `${P2}.Table_Line1_Part2[0].Row11[0].f2_88[0]`,
  'form8949.lt.r11.adjAmt':    `${P2}.Table_Line1_Part2[0].Row11[0].f2_89[0]`,
  'form8949.lt.r11.gainLoss':  `${P2}.Table_Line1_Part2[0].Row11[0].f2_90[0]`,
  // Part II Totals (line 2)
  'form8949.lt.totalProceeds':  `${P2}.f2_91[0]`,
  'form8949.lt.totalCost':      `${P2}.f2_92[0]`,
  'form8949.lt.totalAdjAmt':    `${P2}.f2_93[0]`,
  'form8949.lt.totalGainLoss':  `${P2}.f2_94[0]`,
};

export function mapForm8949ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_8949_FIELD_MAP[item.line];
    if (pdfField) {
      // Transaction detail fields (desc, dates, codes) use label as the display value
      if (item.line.endsWith('.desc') || item.line.endsWith('.dateAcq') ||
          item.line.endsWith('.dateSold') || item.line.endsWith('.adjCode')) {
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

export function getForm8949FieldMap(): Record<string, string> {
  return { ...FORM_8949_FIELD_MAP };
}
