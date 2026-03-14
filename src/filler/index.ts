import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import type { TaxResult } from '../models/tax-result.js';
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
import { fillPdf } from './fill-pdf.js';
import { writeSummary } from './summary-writer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Default forms directory: <project-root>/forms */
const DEFAULT_FORMS_DIR = path.resolve(__dirname, '../../forms');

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
};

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
    const outputPath = path.join(outputDir, `filled-${templateFile}`);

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
    // Skip forms with no meaningful data (all zeros or empty)
    const hasNonZeroValue = Object.values(fieldValues).some(
      v => v !== '' && v !== '0' && v !== '0.00',
    );
    if (!hasNonZeroValue) {
      console.log(`  Skipping ${templateFile} (no non-zero values)`);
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
