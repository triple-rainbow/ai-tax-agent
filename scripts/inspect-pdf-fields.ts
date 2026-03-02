/**
 * Helper script to discover AcroForm field names in IRS PDF forms.
 *
 * Usage:
 *   npx tsx scripts/inspect-pdf-fields.ts forms/f1040-2025.pdf
 *
 * This loads the PDF with pdf-lib and lists all form fields,
 * their types, and their names — which are needed to build
 * the field mapping in src/filler/field-maps/form-1040.ts.
 */
import { PDFDocument } from 'pdf-lib';
import fs from 'fs/promises';

async function main(): Promise<void> {
  const pdfPath = process.argv[2];
  if (!pdfPath) {
    console.error('Usage: npx tsx scripts/inspect-pdf-fields.ts <path-to-pdf>');
    process.exit(1);
  }

  const bytes = await fs.readFile(pdfPath);
  const pdfDoc = await PDFDocument.load(bytes);
  const form = pdfDoc.getForm();
  const fields = form.getFields();

  console.log(`Found ${fields.length} fields in ${pdfPath}:\n`);

  for (const field of fields) {
    const type = field.constructor.name;
    const name = field.getName();
    console.log(`  [${type}] ${name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
