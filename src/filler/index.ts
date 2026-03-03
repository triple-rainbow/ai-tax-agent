import fs from 'fs/promises';
import path from 'path';
import type { TaxResult } from '../models/tax-result.js';
import { mapResultToFields } from './field-maps/form-1040.js';
import { fillPdf } from './fill-pdf.js';
import { writeSummary } from './summary-writer.js';

/** Map from formId to the PDF template filename in forms/ */
const FORM_TEMPLATES: Record<string, string> = {
  '1040': 'f1040-2025.pdf',
  scheduleA: 'f1040sa-2025.pdf',
  scheduleB: 'f1040sb-2025.pdf',
  scheduleC: 'f1040sc-2025.pdf',
  scheduleD: 'f1040sd-2025.pdf',
  schedule1: 'f1040s1-2025.pdf',
};

/** Map from formId to the field-mapping function */
const FIELD_MAPPERS: Record<
  string,
  (lineItems: { line: string; value: number; label: string }[]) => Record<string, string>
> = {
  '1040': mapResultToFields,
  // Schedule mappers can be added here as they are implemented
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

  const resolvedFormsDir = formsDir ?? path.join(workspacePath, 'forms');
  const filledFiles: string[] = [];

  for (const formResult of result.forms) {
    const templateFile = FORM_TEMPLATES[formResult.formId];
    if (!templateFile) {
      console.warn(`No PDF template configured for form: ${formResult.formId}`);
      continue;
    }

    const mapper = FIELD_MAPPERS[formResult.formId];
    if (!mapper) {
      console.warn(`No field mapper configured for form: ${formResult.formId}`);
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

    const fieldValues = mapper(formResult.lineItems);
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
