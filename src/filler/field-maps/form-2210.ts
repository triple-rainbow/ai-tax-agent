import type { LineItem } from '../../models/tax-result.js';

/**
 * Mapping from internal line identifiers to AcroForm field names in Form 2210 PDF.
 * Verified via inspect-pdf-fields.ts against f2210-2025.pdf.
 *
 * Form 2210: Underpayment of Estimated Tax by Individuals, Estates, and Trusts
 *   Page 1: Part I — Required Annual Payment (Lines 1-9)
 *            Part II — Reasons for Filing (checkboxes)
 *   Page 2: Section A — Short Method (Lines 10-18, 4 quarterly columns)
 *   Page 3: Section B — Regular Method, Part I (Lines 1-27) and Part II (Lines 28-36)
 *            Each with 4 quarterly columns
 *
 * Page 1 fields: f1_1..f1_11 (lines), c1_1..c1_6 (checkboxes)
 * Page 2 fields: SectionATable with Line10..Line18, 4 columns each (f2_1..f2_37)
 * Page 3 fields: Part1Table and PartIITable, 4 columns each (f3_1..f3_144)
 */

const P1 = 'topmostSubform[0].Page1[0]';
const P2 = 'topmostSubform[0].Page2[0]';
const P3 = 'topmostSubform[0].Page3[0]';

const FORM_2210_FIELD_MAP: Record<string, string> = {
  // Page 1 Header
  'form2210.name': `${P1}.f1_1[0]`,
  'form2210.ssn':  `${P1}.f1_2[0]`,

  // Part I: Required Annual Payment
  'form2210.line1':  `${P1}.f1_3[0]`,   // Required annual payment from prior year
  'form2210.line2':  `${P1}.f1_4[0]`,   // Current year tax
  'form2210.line3':  `${P1}.f1_5[0]`,   // Credits
  'form2210.line4':  `${P1}.f1_6[0]`,   // Current year tax minus credits
  'form2210.line5':  `${P1}.f1_7[0]`,   // Other taxes
  'form2210.line6':  `${P1}.f1_8[0]`,   // Total tax (line 4 + line 5)
  'form2210.line7':  `${P1}.f1_9[0]`,   // Withholding taxes
  'form2210.line8':  `${P1}.f1_10[0]`,  // Subtract line 7 from line 6
  'form2210.line9':  `${P1}.f1_11[0]`,  // Required annual payment

  // Section A — Short Method (Page 2, 4 quarterly columns per line)
  // Line 10: Required installment
  'form2210.secA.line10.q1': `${P2}.SectionATable[0].Line10[0].f2_1[0]`,
  'form2210.secA.line10.q2': `${P2}.SectionATable[0].Line10[0].f2_2[0]`,
  'form2210.secA.line10.q3': `${P2}.SectionATable[0].Line10[0].f2_3[0]`,
  'form2210.secA.line10.q4': `${P2}.SectionATable[0].Line10[0].f2_4[0]`,
  // Line 11: Estimated tax paid + withholding
  'form2210.secA.line11.q1': `${P2}.SectionATable[0].Line11[0].f2_5[0]`,
  'form2210.secA.line11.q2': `${P2}.SectionATable[0].Line11[0].f2_6[0]`,
  'form2210.secA.line11.q3': `${P2}.SectionATable[0].Line11[0].f2_7[0]`,
  'form2210.secA.line11.q4': `${P2}.SectionATable[0].Line11[0].f2_8[0]`,
  // Line 12: Overpayment from prior period
  'form2210.secA.line12.q1': `${P2}.SectionATable[0].Line12[0].f2_9[0]`,
  'form2210.secA.line12.q2': `${P2}.SectionATable[0].Line12[0].f2_10[0]`,
  'form2210.secA.line12.q3': `${P2}.SectionATable[0].Line12[0].f2_11[0]`,
  'form2210.secA.line12.q4': `${P2}.SectionATable[0].Line12[0].f2_12[0]`,
  // Line 13: Total (line 11 + 12)
  'form2210.secA.line13.q1': `${P2}.SectionATable[0].Line13[0].f2_13[0]`,
  'form2210.secA.line13.q2': `${P2}.SectionATable[0].Line13[0].f2_14[0]`,
  'form2210.secA.line13.q3': `${P2}.SectionATable[0].Line13[0].f2_15[0]`,
  'form2210.secA.line13.q4': `${P2}.SectionATable[0].Line13[0].f2_16[0]`,
  // Line 14: Underpayment (line 10 - line 13, if > 0)
  'form2210.secA.line14.q1': `${P2}.SectionATable[0].Line14[0].f2_17[0]`,
  'form2210.secA.line14.q2': `${P2}.SectionATable[0].Line14[0].f2_18[0]`,
  'form2210.secA.line14.q3': `${P2}.SectionATable[0].Line14[0].f2_19[0]`,
  'form2210.secA.line14.q4': `${P2}.SectionATable[0].Line14[0].f2_20[0]`,
  // Line 15: Overpayment (line 13 - line 10, if > 0)
  'form2210.secA.line15.q1': `${P2}.SectionATable[0].Line15[0].f2_21[0]`,
  'form2210.secA.line15.q2': `${P2}.SectionATable[0].Line15[0].f2_22[0]`,
  'form2210.secA.line15.q3': `${P2}.SectionATable[0].Line15[0].f2_23[0]`,
  'form2210.secA.line15.q4': `${P2}.SectionATable[0].Line15[0].f2_24[0]`,
  // Line 16: Number of days late
  'form2210.secA.line16.q1': `${P2}.SectionATable[0].Line16[0].f2_25[0]`,
  'form2210.secA.line16.q2': `${P2}.SectionATable[0].Line16[0].f2_26[0]`,
  'form2210.secA.line16.q3': `${P2}.SectionATable[0].Line16[0].f2_27[0]`,
  'form2210.secA.line16.q4': `${P2}.SectionATable[0].Line16[0].f2_28[0]`,
  // Line 17: Penalty per quarter
  'form2210.secA.line17.q1': `${P2}.SectionATable[0].Line17[0].f2_29[0]`,
  'form2210.secA.line17.q2': `${P2}.SectionATable[0].Line17[0].f2_30[0]`,
  'form2210.secA.line17.q3': `${P2}.SectionATable[0].Line17[0].f2_31[0]`,
  'form2210.secA.line17.q4': `${P2}.SectionATable[0].Line17[0].f2_32[0]`,
  // Line 18: Penalty per quarter (continued)
  'form2210.secA.line18.q1': `${P2}.SectionATable[0].Line18[0].f2_33[0]`,
  'form2210.secA.line18.q2': `${P2}.SectionATable[0].Line18[0].f2_34[0]`,
  'form2210.secA.line18.q3': `${P2}.SectionATable[0].Line18[0].f2_35[0]`,
  'form2210.secA.line18.q4': `${P2}.SectionATable[0].Line18[0].f2_36[0]`,
  // Line 19: Total penalty
  'form2210.secA.penalty':   `${P2}.f2_37[0]`,

  // Section B — Regular Method, Part I (Page 3, lines 1-27)
  'form2210.secB.line1.q1':  `${P3}.Part1Table[0].Line1[0].f3_1[0]`,
  'form2210.secB.line1.q2':  `${P3}.Part1Table[0].Line1[0].f3_2[0]`,
  'form2210.secB.line1.q3':  `${P3}.Part1Table[0].Line1[0].f3_3[0]`,
  'form2210.secB.line1.q4':  `${P3}.Part1Table[0].Line1[0].f3_4[0]`,
  'form2210.secB.line2.q1':  `${P3}.Part1Table[0].Line2[0].f3_5[0]`,
  'form2210.secB.line2.q2':  `${P3}.Part1Table[0].Line2[0].f3_6[0]`,
  'form2210.secB.line2.q3':  `${P3}.Part1Table[0].Line2[0].f3_7[0]`,
  'form2210.secB.line2.q4':  `${P3}.Part1Table[0].Line2[0].f3_8[0]`,
  'form2210.secB.line3.q1':  `${P3}.Part1Table[0].Line3[0].f3_9[0]`,
  'form2210.secB.line3.q2':  `${P3}.Part1Table[0].Line3[0].f3_10[0]`,
  'form2210.secB.line3.q3':  `${P3}.Part1Table[0].Line3[0].f3_11[0]`,
  'form2210.secB.line3.q4':  `${P3}.Part1Table[0].Line3[0].f3_12[0]`,
  'form2210.secB.line4.q1':  `${P3}.Part1Table[0].Line4[0].f3_13[0]`,
  'form2210.secB.line4.q2':  `${P3}.Part1Table[0].Line4[0].f3_14[0]`,
  'form2210.secB.line4.q3':  `${P3}.Part1Table[0].Line4[0].f3_15[0]`,
  'form2210.secB.line4.q4':  `${P3}.Part1Table[0].Line4[0].f3_16[0]`,
  'form2210.secB.line5.q1':  `${P3}.Part1Table[0].Line5[0].f3_17[0]`,
  'form2210.secB.line5.q2':  `${P3}.Part1Table[0].Line5[0].f3_18[0]`,
  'form2210.secB.line5.q3':  `${P3}.Part1Table[0].Line5[0].f3_19[0]`,
  'form2210.secB.line5.q4':  `${P3}.Part1Table[0].Line5[0].f3_20[0]`,
  'form2210.secB.line6.q1':  `${P3}.Part1Table[0].Line6[0].f3_21[0]`,
  'form2210.secB.line6.q2':  `${P3}.Part1Table[0].Line6[0].f3_22[0]`,
  'form2210.secB.line6.q3':  `${P3}.Part1Table[0].Line6[0].f3_23[0]`,
  'form2210.secB.line6.q4':  `${P3}.Part1Table[0].Line6[0].f3_24[0]`,
  'form2210.secB.line7.q1':  `${P3}.Part1Table[0].Line7[0].f3_25[0]`,
  'form2210.secB.line7.q2':  `${P3}.Part1Table[0].Line7[0].f3_26[0]`,
  'form2210.secB.line7.q3':  `${P3}.Part1Table[0].Line7[0].f3_27[0]`,
  'form2210.secB.line7.q4':  `${P3}.Part1Table[0].Line7[0].f3_28[0]`,
  'form2210.secB.line8.q1':  `${P3}.Part1Table[0].Line8[0].f3_29[0]`,
  'form2210.secB.line8.q2':  `${P3}.Part1Table[0].Line8[0].f3_30[0]`,
  'form2210.secB.line8.q3':  `${P3}.Part1Table[0].Line8[0].f3_31[0]`,
  'form2210.secB.line8.q4':  `${P3}.Part1Table[0].Line8[0].f3_32[0]`,
  'form2210.secB.line9.q1':  `${P3}.Part1Table[0].Line9[0].f3_33[0]`,
  'form2210.secB.line9.q2':  `${P3}.Part1Table[0].Line9[0].f3_34[0]`,
  'form2210.secB.line9.q3':  `${P3}.Part1Table[0].Line9[0].f3_35[0]`,
  'form2210.secB.line9.q4':  `${P3}.Part1Table[0].Line9[0].f3_36[0]`,
  'form2210.secB.line10.q1': `${P3}.Part1Table[0].Line10[0].f3_37[0]`,
  'form2210.secB.line10.q2': `${P3}.Part1Table[0].Line10[0].f3_38[0]`,
  'form2210.secB.line10.q3': `${P3}.Part1Table[0].Line10[0].f3_39[0]`,
  'form2210.secB.line10.q4': `${P3}.Part1Table[0].Line10[0].f3_40[0]`,
  'form2210.secB.line11.q1': `${P3}.Part1Table[0].Line11[0].f3_41[0]`,
  'form2210.secB.line11.q2': `${P3}.Part1Table[0].Line11[0].f3_42[0]`,
  'form2210.secB.line11.q3': `${P3}.Part1Table[0].Line11[0].f3_43[0]`,
  'form2210.secB.line11.q4': `${P3}.Part1Table[0].Line11[0].f3_44[0]`,
  'form2210.secB.line12.q1': `${P3}.Part1Table[0].Line12[0].f3_45[0]`,
  'form2210.secB.line12.q2': `${P3}.Part1Table[0].Line12[0].f3_46[0]`,
  'form2210.secB.line12.q3': `${P3}.Part1Table[0].Line12[0].f3_47[0]`,
  'form2210.secB.line12.q4': `${P3}.Part1Table[0].Line12[0].f3_48[0]`,
  'form2210.secB.line13.q1': `${P3}.Part1Table[0].Line13[0].f3_49[0]`,
  'form2210.secB.line13.q2': `${P3}.Part1Table[0].Line13[0].f3_50[0]`,
  'form2210.secB.line13.q3': `${P3}.Part1Table[0].Line13[0].f3_51[0]`,
  'form2210.secB.line13.q4': `${P3}.Part1Table[0].Line13[0].f3_52[0]`,
  'form2210.secB.line14.q1': `${P3}.Part1Table[0].Line14[0].f3_53[0]`,
  'form2210.secB.line14.q2': `${P3}.Part1Table[0].Line14[0].f3_54[0]`,
  'form2210.secB.line14.q3': `${P3}.Part1Table[0].Line14[0].f3_55[0]`,
  'form2210.secB.line14.q4': `${P3}.Part1Table[0].Line14[0].f3_56[0]`,
  'form2210.secB.line15.q1': `${P3}.Part1Table[0].Line15[0].f3_57[0]`,
  'form2210.secB.line15.q2': `${P3}.Part1Table[0].Line15[0].f3_58[0]`,
  'form2210.secB.line15.q3': `${P3}.Part1Table[0].Line15[0].f3_59[0]`,
  'form2210.secB.line15.q4': `${P3}.Part1Table[0].Line15[0].f3_60[0]`,
  'form2210.secB.line16.q1': `${P3}.Part1Table[0].Line16[0].f3_61[0]`,
  'form2210.secB.line16.q2': `${P3}.Part1Table[0].Line16[0].f3_62[0]`,
  'form2210.secB.line16.q3': `${P3}.Part1Table[0].Line16[0].f3_63[0]`,
  'form2210.secB.line16.q4': `${P3}.Part1Table[0].Line16[0].f3_64[0]`,
  'form2210.secB.line17.q1': `${P3}.Part1Table[0].Line17[0].f3_65[0]`,
  'form2210.secB.line17.q2': `${P3}.Part1Table[0].Line17[0].f3_66[0]`,
  'form2210.secB.line17.q3': `${P3}.Part1Table[0].Line17[0].f3_67[0]`,
  'form2210.secB.line17.q4': `${P3}.Part1Table[0].Line17[0].f3_68[0]`,
  'form2210.secB.line18.q1': `${P3}.Part1Table[0].Line18[0].f3_69[0]`,
  'form2210.secB.line18.q2': `${P3}.Part1Table[0].Line18[0].f3_70[0]`,
  'form2210.secB.line18.q3': `${P3}.Part1Table[0].Line18[0].f3_71[0]`,
  'form2210.secB.line18.q4': `${P3}.Part1Table[0].Line18[0].f3_72[0]`,
  'form2210.secB.line19.q1': `${P3}.Part1Table[0].Line19[0].f3_73[0]`,
  'form2210.secB.line19.q2': `${P3}.Part1Table[0].Line19[0].f3_74[0]`,
  'form2210.secB.line19.q3': `${P3}.Part1Table[0].Line19[0].f3_75[0]`,
  'form2210.secB.line19.q4': `${P3}.Part1Table[0].Line19[0].f3_76[0]`,
  'form2210.secB.line20.q1': `${P3}.Part1Table[0].Line20[0].f3_77[0]`,
  'form2210.secB.line20.q2': `${P3}.Part1Table[0].Line20[0].f3_78[0]`,
  'form2210.secB.line20.q3': `${P3}.Part1Table[0].Line20[0].f3_79[0]`,
  'form2210.secB.line20.q4': `${P3}.Part1Table[0].Line20[0].f3_80[0]`,
  'form2210.secB.line21.q1': `${P3}.Part1Table[0].Line21[0].f3_81[0]`,
  'form2210.secB.line21.q2': `${P3}.Part1Table[0].Line21[0].f3_82[0]`,
  'form2210.secB.line21.q3': `${P3}.Part1Table[0].Line21[0].f3_83[0]`,
  'form2210.secB.line21.q4': `${P3}.Part1Table[0].Line21[0].f3_84[0]`,
  'form2210.secB.line22.q1': `${P3}.Part1Table[0].Line22[0].f3_85[0]`,
  'form2210.secB.line22.q2': `${P3}.Part1Table[0].Line22[0].f3_86[0]`,
  'form2210.secB.line22.q3': `${P3}.Part1Table[0].Line22[0].f3_87[0]`,
  'form2210.secB.line22.q4': `${P3}.Part1Table[0].Line22[0].f3_88[0]`,
  'form2210.secB.line23.q1': `${P3}.Part1Table[0].Line23[0].f3_89[0]`,
  'form2210.secB.line23.q2': `${P3}.Part1Table[0].Line23[0].f3_90[0]`,
  'form2210.secB.line23.q3': `${P3}.Part1Table[0].Line23[0].f3_91[0]`,
  'form2210.secB.line23.q4': `${P3}.Part1Table[0].Line23[0].f3_92[0]`,
  'form2210.secB.line24.q1': `${P3}.Part1Table[0].Line24[0].f3_93[0]`,
  'form2210.secB.line24.q2': `${P3}.Part1Table[0].Line24[0].f3_94[0]`,
  'form2210.secB.line24.q3': `${P3}.Part1Table[0].Line24[0].f3_95[0]`,
  'form2210.secB.line24.q4': `${P3}.Part1Table[0].Line24[0].f3_96[0]`,
  'form2210.secB.line25.q1': `${P3}.Part1Table[0].Line25[0].f3_97[0]`,
  'form2210.secB.line25.q2': `${P3}.Part1Table[0].Line25[0].f3_98[0]`,
  'form2210.secB.line25.q3': `${P3}.Part1Table[0].Line25[0].f3_99[0]`,
  'form2210.secB.line25.q4': `${P3}.Part1Table[0].Line25[0].f3_100[0]`,
  'form2210.secB.line26.q1': `${P3}.Part1Table[0].Line26[0].f3_101[0]`,
  'form2210.secB.line26.q2': `${P3}.Part1Table[0].Line26[0].f3_102[0]`,
  'form2210.secB.line26.q3': `${P3}.Part1Table[0].Line26[0].f3_103[0]`,
  'form2210.secB.line26.q4': `${P3}.Part1Table[0].Line26[0].f3_104[0]`,
  'form2210.secB.line27.q1': `${P3}.Part1Table[0].Line27[0].f3_105[0]`,
  'form2210.secB.line27.q2': `${P3}.Part1Table[0].Line27[0].f3_106[0]`,
  'form2210.secB.line27.q3': `${P3}.Part1Table[0].Line27[0].f3_107[0]`,
  'form2210.secB.line27.q4': `${P3}.Part1Table[0].Line27[0].f3_108[0]`,

  // Section B — Regular Method, Part II (Lines 28-36)
  'form2210.secB.line28.q1': `${P3}.PartIITable[0].Line28[0].f3_109[0]`,
  'form2210.secB.line28.q2': `${P3}.PartIITable[0].Line28[0].f3_110[0]`,
  'form2210.secB.line28.q3': `${P3}.PartIITable[0].Line28[0].f3_111[0]`,
  'form2210.secB.line28.q4': `${P3}.PartIITable[0].Line28[0].f3_112[0]`,
  'form2210.secB.line29.q1': `${P3}.PartIITable[0].Line29[0].f3_113[0]`,
  'form2210.secB.line29.q2': `${P3}.PartIITable[0].Line29[0].f3_114[0]`,
  'form2210.secB.line29.q3': `${P3}.PartIITable[0].Line29[0].f3_115[0]`,
  'form2210.secB.line29.q4': `${P3}.PartIITable[0].Line29[0].f3_116[0]`,
  'form2210.secB.line30.q1': `${P3}.PartIITable[0].Line30[0].f3_117[0]`,
  'form2210.secB.line30.q2': `${P3}.PartIITable[0].Line30[0].f3_118[0]`,
  'form2210.secB.line30.q3': `${P3}.PartIITable[0].Line30[0].f3_119[0]`,
  'form2210.secB.line30.q4': `${P3}.PartIITable[0].Line30[0].f3_120[0]`,
  'form2210.secB.line31.q1': `${P3}.PartIITable[0].Line31[0].f3_121[0]`,
  'form2210.secB.line31.q2': `${P3}.PartIITable[0].Line31[0].f3_122[0]`,
  'form2210.secB.line31.q3': `${P3}.PartIITable[0].Line31[0].f3_123[0]`,
  'form2210.secB.line31.q4': `${P3}.PartIITable[0].Line31[0].f3_124[0]`,
  'form2210.secB.line32.q1': `${P3}.PartIITable[0].Line32[0].f3_125[0]`,
  'form2210.secB.line32.q2': `${P3}.PartIITable[0].Line32[0].f3_126[0]`,
  'form2210.secB.line32.q3': `${P3}.PartIITable[0].Line32[0].f3_127[0]`,
  'form2210.secB.line32.q4': `${P3}.PartIITable[0].Line32[0].f3_128[0]`,
  'form2210.secB.line33.q1': `${P3}.PartIITable[0].Line33[0].f3_129[0]`,
  'form2210.secB.line33.q2': `${P3}.PartIITable[0].Line33[0].f3_130[0]`,
  'form2210.secB.line33.q3': `${P3}.PartIITable[0].Line33[0].f3_131[0]`,
  'form2210.secB.line33.q4': `${P3}.PartIITable[0].Line33[0].f3_132[0]`,
  'form2210.secB.line34.q1': `${P3}.PartIITable[0].Line34[0].f3_133[0]`,
  'form2210.secB.line34.q2': `${P3}.PartIITable[0].Line34[0].f3_134[0]`,
  'form2210.secB.line34.q3': `${P3}.PartIITable[0].Line34[0].f3_135[0]`,
  'form2210.secB.line34.q4': `${P3}.PartIITable[0].Line34[0].f3_136[0]`,
  'form2210.secB.line35.q1': `${P3}.PartIITable[0].Line35[0].f3_137[0]`,
  'form2210.secB.line35.q2': `${P3}.PartIITable[0].Line35[0].f3_138[0]`,
  'form2210.secB.line35.q3': `${P3}.PartIITable[0].Line35[0].f3_139[0]`,
  'form2210.secB.line35.q4': `${P3}.PartIITable[0].Line35[0].f3_140[0]`,
  'form2210.secB.line36.q1': `${P3}.PartIITable[0].Line36[0].f3_141[0]`,
  'form2210.secB.line36.q2': `${P3}.PartIITable[0].Line36[0].f3_142[0]`,
  'form2210.secB.line36.q3': `${P3}.PartIITable[0].Line36[0].f3_143[0]`,
  'form2210.secB.line36.q4': `${P3}.PartIITable[0].Line36[0].f3_144[0]`,
};

export function mapForm2210ToFields(
  lineItems: LineItem[],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const item of lineItems) {
    const pdfField = FORM_2210_FIELD_MAP[item.line];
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

export function getForm2210FieldMap(): Record<string, string> {
  return { ...FORM_2210_FIELD_MAP };
}
