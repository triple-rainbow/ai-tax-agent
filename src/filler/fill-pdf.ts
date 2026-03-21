import { PDFDocument } from 'pdf-lib';
import fs from 'fs/promises';

/**
 * Fills a PDF template with the given field values and writes the result
 * to outputPath.
 *
 * @param templatePath - Path to the blank IRS PDF form
 * @param outputPath   - Where to write the filled PDF
 * @param fieldValues  - Record of PDF AcroForm field name to string value
 */
export async function fillPdf(
  templatePath: string,
  outputPath: string,
  fieldValues: Record<string, string>,
): Promise<void> {
  const templateBytes = await fs.readFile(templatePath);
  const pdfDoc = await PDFDocument.load(templateBytes);
  const form = pdfDoc.getForm();

  for (const [fieldName, value] of Object.entries(fieldValues)) {
    try {
      const field = form.getTextField(fieldName);
      field.setText(value);
      continue;
    } catch {}

    try {
      const field = form.getCheckBox(fieldName);
      if (shouldCheck(value)) {
        field.check();
      } else {
        field.uncheck();
      }
    } catch {
      console.warn(`PDF field not found: ${fieldName}`);
    }
  }

  const pdfBytes = await pdfDoc.save();
  await fs.writeFile(outputPath, pdfBytes);
}

function shouldCheck(value: string): boolean {
  switch (value.trim().toLowerCase()) {
    case '1':
    case 'true':
    case 'yes':
    case 'on':
    case 'checked':
    case 'x':
      return true;
    default:
      return false;
  }
}
