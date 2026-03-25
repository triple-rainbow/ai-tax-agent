import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import type { TaxResult } from '../models/tax-result.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import { mapResultToFields } from './field-maps/form-1040.js';
import { mapScheduleAToFields } from './field-maps/schedule-a.js';
import { mapSchedule1ToFields } from './field-maps/schedule-1.js';
import { mapSchedule2ToFields } from './field-maps/schedule-2.js';
import { mapSchedule3ToFields } from './field-maps/schedule-3.js';
import { mapSchedule8812ToFields } from './field-maps/schedule-8812.js';
import { mapScheduleEToFields } from './field-maps/schedule-e.js';
import { mapScheduleFToFields } from './field-maps/schedule-f.js';
import { mapScheduleHToFields } from './field-maps/schedule-h.js';
import { mapScheduleRToFields } from './field-maps/schedule-r.js';
import { mapScheduleEIToFields } from './field-maps/schedule-ei.js';
import { mapScheduleJToFields } from './field-maps/schedule-j.js';
import { mapForm6251ToFields } from './field-maps/form-6251.js';
import { mapForm8949ToFields } from './field-maps/form-8949.js';
import { mapForm6781ToFields } from './field-maps/form-6781.js';
import { mapForm8889ToFields } from './field-maps/form-8889.js';
import { mapForm8959ToFields } from './field-maps/form-8959.js';
import { mapForm8960ToFields } from './field-maps/form-8960.js';
import { mapForm2210ToFields } from './field-maps/form-2210.js';
import { mapForm2441ToFields } from './field-maps/form-2441.js';
import { mapForm8863ToFields } from './field-maps/form-8863.js';
import { mapForm4562ToFields } from './field-maps/form-4562.js';
import { mapForm8829ToFields } from './field-maps/form-8829.js';
import { mapForm7206ToFields } from './field-maps/form-7206.js';
import { mapForm8606ToFields } from './field-maps/form-8606.js';
import { fillPdf } from './fill-pdf.js';
import { writeSummary } from './summary-writer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Default forms directory: <project-root>/forms */
const DEFAULT_FORMS_DIR = path.resolve(__dirname, '../../forms');

function buildOutputPath(outputDir: string, templateFile: string, instanceKey?: string): string {
  if (!instanceKey) {
    return path.join(outputDir, `filled-${templateFile}`);
  }

  const parsed = path.parse(templateFile);
  return path.join(outputDir, `filled-${parsed.name}-${instanceKey}${parsed.ext}`);
}

function getFormHeaderName(formId: string, formOwner: 'taxpayer' | 'spouse' | undefined, profile: TaxpayerProfile): string {
  if (formId === 'form8606' && formOwner === 'spouse' && profile.spouse) {
    return `${profile.spouse.firstName} ${profile.spouse.lastName}`;
  }
  if (formId === 'form8606') {
    return `${profile.taxpayer.firstName} ${profile.taxpayer.lastName}`;
  }

  return profile.spouse
    ? `${profile.taxpayer.firstName} ${profile.taxpayer.lastName} & ${profile.spouse.firstName} ${profile.spouse.lastName}`
    : `${profile.taxpayer.firstName} ${profile.taxpayer.lastName}`;
}

/** Map from formId to the PDF template filename in forms/ */
const FORM_TEMPLATES: Record<string, string> = {
  '1040': 'f1040-2025.pdf',
  scheduleA: 'f1040sa-2025.pdf',
  scheduleB: 'f1040sb-2025.pdf',
  scheduleC: 'f1040sc-2025.pdf',
  scheduleD: 'f1040sd-2025.pdf',
  schedule1: 'f1040s1-2025.pdf',
  schedule1A: 'f1040s1a-2025.pdf',
  scheduleSE: 'f1040sse-2025.pdf',
  schedule2: 'f1040s2-2025.pdf',
  schedule3: 'f1040s3-2025.pdf',
  schedule8812: 'f1040s8-2025.pdf',
  scheduleE: 'f1040se-2025.pdf',
  scheduleF: 'f1040sf-2025.pdf',
  scheduleH: 'f1040sh-2025.pdf',
  scheduleR: 'f1040sr-2025.pdf',
  scheduleEI: 'f1040sei-2025.pdf',
  scheduleJ: 'f1040sj-2025.pdf',
  form6251: 'f6251-2025.pdf',
  form8949: 'f8949-2025.pdf',
  form6781: 'f6781-2025.pdf',
  form8889: 'f8889-2025.pdf',
  form8959: 'f8959-2025.pdf',
  form8960: 'f8960-2025.pdf',
  form2210: 'f2210-2025.pdf',
  form2441: 'f2441-2025.pdf',
  form8863: 'f8863-2025.pdf',
  form4562: 'f4562-2025.pdf',
  form8829: 'f8829-2025.pdf',
  form7206: 'f7206-2025.pdf',
  form8606: 'f8606-2025.pdf',
};

/** Map from formId to the field-mapping function */
const FIELD_MAPPERS: Record<
  string,
  (lineItems: { line: string; value: number; label: string }[]) => Record<string, string>
> = {
  '1040': mapResultToFields,
  scheduleA: mapScheduleAToFields,
  schedule1: mapSchedule1ToFields,
  schedule2: mapSchedule2ToFields,
  schedule3: mapSchedule3ToFields,
  schedule8812: mapSchedule8812ToFields,
  scheduleE: mapScheduleEToFields,
  scheduleF: mapScheduleFToFields,
  scheduleH: mapScheduleHToFields,
  scheduleR: mapScheduleRToFields,
  scheduleEI: mapScheduleEIToFields,
  scheduleJ: mapScheduleJToFields,
  form6251: mapForm6251ToFields,
  form8949: mapForm8949ToFields,
  form6781: mapForm6781ToFields,
  form8889: mapForm8889ToFields,
  form8959: mapForm8959ToFields,
  form8960: mapForm8960ToFields,
  form2210: mapForm2210ToFields,
  form2441: mapForm2441ToFields,
  form8863: mapForm8863ToFields,
  form4562: mapForm4562ToFields,
  form8829: mapForm8829ToFields,
  form7206: mapForm7206ToFields,
  form8606: mapForm8606ToFields,
};

/**
 * Maps each formId to the PDF field name for the "Name(s) shown on Form 1040" header.
 * The 1040 itself handles names separately (first/last in distinct fields).
 * SSN fields are intentionally omitted — users fill those in manually.
 */
const NAME_HEADER_FIELDS: Record<string, string> = {
  schedule1:    'topmostSubform[0].Page1[0].f1_01[0]',
  schedule2:    'form1[0].Page1[0].f1_01[0]',
  schedule3:    'topmostSubform[0].Page1[0].f1_01[0]',
  scheduleA:    'form1[0].Page1[0].f1_1[0]',
  scheduleB:    'topmostSubform[0].Page1[0].f1_01[0]',
  scheduleC:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleD:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleE:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleF:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleH:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleJ:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleR:    'topmostSubform[0].Page1[0].f1_1[0]',
  scheduleEI:   'topmostSubform[0].Page1[0].f1_01[0]',
  scheduleSE:   'topmostSubform[0].Page1[0].f1_1[0]',
  schedule8812: 'topmostSubform[0].Page1[0].f1_1[0]',
  form6251:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8949:     'topmostSubform[0].Page1[0].f1_01[0]',
  form6781:     'topmostSubform[0].Page1[0].f1_01[0]',
  form8889:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8959:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8960:     'topmostSubform[0].Page1[0].f1_1[0]',
  form2210:     'topmostSubform[0].Page1[0].f1_1[0]',
  form2441:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8863:     'topmostSubform[0].Page1[0].f1_1[0]',
  form4562:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8829:     'topmostSubform[0].Page1[0].f1_01[0]',
  form7206:     'topmostSubform[0].Page1[0].f1_1[0]',
  form8606:     'topmostSubform[0].Page1[0].f1_01[0]',
};

const FORM_1040_FILING_STATUS_FIELDS: Record<string, string> = {
  single: 'topmostSubform[0].Page1[0].Checkbox_ReadOrder[0].c1_8[0]',
  'married-filing-jointly': 'topmostSubform[0].Page1[0].Checkbox_ReadOrder[0].c1_8[1]',
  'married-filing-separately': 'topmostSubform[0].Page1[0].Checkbox_ReadOrder[0].c1_8[2]',
  'head-of-household': 'topmostSubform[0].Page1[0].c1_8[0]',
  'qualifying-surviving-spouse': 'topmostSubform[0].Page1[0].c1_8[1]',
};

const FORM_1040_DEPENDENT_FIRST_NAME_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_31[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_32[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_33[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_34[0]',
];

const FORM_1040_DEPENDENT_LAST_NAME_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_35[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_36[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_37[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_38[0]',
];

const FORM_1040_DEPENDENT_RELATIONSHIP_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_43[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_44[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_45[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_46[0]',
];

const FORM_1040_DEPENDENT_LIVED_WITH_YOU_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent1[0].c1_12[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent2[0].c1_14[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent3[0].c1_16[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent4[0].c1_18[0]',
];

const FORM_1040_DEPENDENT_LIVED_IN_US_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent1[0].c1_13[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent2[0].c1_15[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent3[0].c1_17[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent4[0].c1_19[0]',
];

const FORM_1040_DEPENDENT_FULL_TIME_STUDENT_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent1[0].c1_20[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent2[0].c1_22[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent3[0].c1_24[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent4[0].c1_26[0]',
];

const FORM_1040_DEPENDENT_DISABLED_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent1[0].c1_21[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent2[0].c1_23[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent3[0].c1_25[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent4[0].c1_27[0]',
];

const FORM_1040_DEPENDENT_CHILD_TAX_CREDIT_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent1[0].c1_28[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent2[0].c1_29[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent3[0].c1_30[0]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent4[0].c1_31[0]',
];

const FORM_1040_DEPENDENT_OTHER_CREDIT_FIELDS = [
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent1[0].c1_28[1]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent2[0].c1_29[1]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent3[0].c1_30[1]',
  'topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent4[0].c1_31[1]',
];

function ageAtEndOfTaxYear(dateOfBirth: string | undefined, taxYear: number): number | null {
  if (!dateOfBirth) return null;
  const birthDate = new Date(dateOfBirth);
  if (Number.isNaN(birthDate.getTime())) return null;

  const yearEnd = new Date(`${taxYear}-12-31T00:00:00Z`);
  let age = yearEnd.getUTCFullYear() - birthDate.getUTCFullYear();
  const monthDelta = yearEnd.getUTCMonth() - birthDate.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && yearEnd.getUTCDate() < birthDate.getUTCDate())) {
    age--;
  }
  return age;
}

function hasUSAddress(profile: TaxpayerProfile): boolean {
  const { state, zip } = profile.taxpayer.address ?? {};
  return Boolean(state?.trim() && zip?.trim());
}

function isLikelyQualifyingChild(dependent: TaxpayerProfile['dependents'][number], taxYear: number): boolean {
  const age = ageAtEndOfTaxYear(dependent.dateOfBirth, taxYear);
  if (age === null) return false;
  if (dependent.isPermanentlyTotallyDisabled) return true;
  if (age < 19) return true;
  return age < 24 && dependent.isFullTimeStudent === true;
}

function qualifiesForChildTaxCredit(
  dependent: TaxpayerProfile['dependents'][number],
  taxYear: number,
): boolean {
  const age = ageAtEndOfTaxYear(dependent.dateOfBirth, taxYear);
  if (age === null || age >= 17) return false;
  return dependent.hasRequiredSSN !== false;
}

function qualifiesForOtherDependentCredit(
  dependent: TaxpayerProfile['dependents'][number],
  taxYear: number,
): boolean {
  return !qualifiesForChildTaxCredit(dependent, taxYear);
}

function applyForm1040ProfileFields(
  fieldValues: Record<string, string>,
  profile: TaxpayerProfile,
): void {
  const P1 = 'topmostSubform[0].Page1[0]';
  const tp = profile.taxpayer;
  const middleInitial = ''; // not tracked in profile
  fieldValues[`${P1}.f1_14[0]`] = middleInitial
    ? `${tp.firstName} ${middleInitial}`
    : tp.firstName;
  fieldValues[`${P1}.f1_15[0]`] = tp.lastName;
  // SSN (f1_16) intentionally omitted — user fills in manually

  if (tp.address) {
    const addr = `${P1}.Address_ReadOrder[0]`;
    fieldValues[`${addr}.f1_20[0]`] = tp.address.street;
    fieldValues[`${addr}.f1_22[0]`] = tp.address.city;
    fieldValues[`${addr}.f1_23[0]`] = tp.address.state;
    fieldValues[`${addr}.f1_24[0]`] = tp.address.zip;
  }

  if (hasUSAddress(profile)) {
    fieldValues[`${P1}.c1_5[0]`] = 'checked';
  }

  if (profile.spouse) {
    const sp = profile.spouse;
    fieldValues[`${P1}.f1_17[0]`] = sp.firstName;
    fieldValues[`${P1}.f1_18[0]`] = sp.lastName;
    // Spouse SSN (f1_19) intentionally omitted
  }

  const filingStatusField = FORM_1040_FILING_STATUS_FIELDS[profile.filingStatus];
  if (filingStatusField) {
    fieldValues[filingStatusField] = 'checked';
  }

  profile.dependents.slice(0, 4).forEach((dependent, index) => {
    fieldValues[FORM_1040_DEPENDENT_FIRST_NAME_FIELDS[index]] = dependent.firstName;
    fieldValues[FORM_1040_DEPENDENT_LAST_NAME_FIELDS[index]] = dependent.lastName;
    fieldValues[FORM_1040_DEPENDENT_RELATIONSHIP_FIELDS[index]] = dependent.relationship;

    const livedWithTaxpayer = dependent.livedWithTaxpayerMoreThanHalfYear ?? isLikelyQualifyingChild(dependent, profile.taxYear);
    if (livedWithTaxpayer) {
      fieldValues[FORM_1040_DEPENDENT_LIVED_WITH_YOU_FIELDS[index]] = 'checked';
    }

    const livedInUS = dependent.livedInUSMoreThanHalfYear ?? (livedWithTaxpayer && hasUSAddress(profile));
    if (livedInUS) {
      fieldValues[FORM_1040_DEPENDENT_LIVED_IN_US_FIELDS[index]] = 'checked';
    }

    if (dependent.isFullTimeStudent) {
      fieldValues[FORM_1040_DEPENDENT_FULL_TIME_STUDENT_FIELDS[index]] = 'checked';
    }

    if (dependent.isPermanentlyTotallyDisabled) {
      fieldValues[FORM_1040_DEPENDENT_DISABLED_FIELDS[index]] = 'checked';
    }

    if (qualifiesForChildTaxCredit(dependent, profile.taxYear)) {
      fieldValues[FORM_1040_DEPENDENT_CHILD_TAX_CREDIT_FIELDS[index]] = 'checked';
    } else if (qualifiesForOtherDependentCredit(dependent, profile.taxYear)) {
      fieldValues[FORM_1040_DEPENDENT_OTHER_CREDIT_FIELDS[index]] = 'checked';
    }
  });
}

/**
 * Fills all applicable IRS PDF forms and writes a summary.txt.
 *
 * @param result        - The calculated TaxResult from the calculator stage
 * @param workspacePath - Root directory where output/ will be created
 * @param formsDir      - Directory containing blank IRS PDF templates (default: forms/)
 */
export async function fillAllForms(
  result: TaxResult,
  workspacePath: string,
  formsDir?: string,
  filingStatus?: string,
  profile?: TaxpayerProfile,
): Promise<{ outputDir: string; files: string[] }> {
  const outputDir = path.join(workspacePath, 'output');
  await fs.mkdir(outputDir, { recursive: true });

  const resolvedFormsDir = formsDir ?? DEFAULT_FORMS_DIR;
  const filledFiles: string[] = [];

  for (const formResult of result.forms) {
    const templateFile = FORM_TEMPLATES[formResult.formId];
    if (!templateFile) {
      console.warn(`No PDF template configured for form: ${formResult.formId}`);
      continue;
    }

    const templatePath = path.join(resolvedFormsDir, templateFile);
    const outputPath = buildOutputPath(outputDir, templateFile, formResult.instanceKey);

    try {
      await fs.access(templatePath);
    } catch {
      console.warn(`PDF template not found: ${templatePath}`);
      continue;
    }

    const mapper = FIELD_MAPPERS[formResult.formId];
    // Use specific mapper when available; otherwise fall back to line IDs as
    // field names so the form is still attempted (pdf-lib ignores unknown fields).
    const fieldValues = mapper
      ? mapper(formResult.lineItems)
      : Object.fromEntries(
          formResult.lineItems
            .filter(li => li.value !== 0)
            .map(li => [li.line, String(li.value)]),
        );
    // For non-1040 forms, fill the "Name(s) shown on Form 1040" header field
    if (formResult.formId !== '1040' && profile) {
      const nameField = NAME_HEADER_FIELDS[formResult.formId];
      if (nameField) {
        fieldValues[nameField] = getFormHeaderName(formResult.formId, formResult.owner, profile);
      }
    }

    // For the 1040, inject personal info fields from the profile (skip SSN)
    if (formResult.formId === '1040' && profile) {
      applyForm1040ProfileFields(fieldValues, profile);
    }

    // Forms that must be included even when the final result is $0, because
    // the IRS requires them whenever the underlying activity occurred (e.g.
    // HSA contributions, dependent care benefits, capital-asset sales).
    const ALWAYS_INCLUDE_FORMS = new Set([
      'form2441',   // Required if employer dependent care benefits received
      'form8889',   // Required if any HSA contributions or distributions
      'form8606',   // Required if non-deductible IRA contributions
      'form6251',   // Should include if AMT calculation was performed
      'scheduleD',  // Required if any capital asset sales occurred
      'form8949',   // Required if any asset sales reported
      'form8962',   // Required if marketplace health insurance subsidies
    ]);

    // Skip forms whose final (bottom-line) result is $0, unless the form is
    // one that must always be filed when the activity occurred. We check the
    // last line item since calculators build lines top-down, ending with the
    // form's summary/total line.
    const lastLine = formResult.lineItems.at(-1);
    const finalValueIsZero = !lastLine || lastLine.value === 0;
    if (finalValueIsZero && !ALWAYS_INCLUDE_FORMS.has(formResult.formId)) {
      console.log(`  Skipping ${templateFile} (final result is $0)`);
      continue;
    }

    const fieldCount = Object.keys(fieldValues).length;
    console.log(`  Filling ${templateFile} (${fieldCount} fields)...`);
    for (const [pdfField, value] of Object.entries(fieldValues)) {
      console.log(`    ${pdfField} = ${value}`);
    }
    await fillPdf(templatePath, outputPath, fieldValues);
    filledFiles.push(outputPath);
  }

  // Write summary
  const summaryPath = path.join(outputDir, 'summary.txt');
  await writeSummary(result, summaryPath, filingStatus);
  filledFiles.push(summaryPath);

  return { outputDir, files: filledFiles };
}
