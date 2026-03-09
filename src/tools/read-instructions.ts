import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import { PDFDocument } from 'pdf-lib';

export const readInstructionsTool = tool(
  async ({ pdfPath, pageStart, pageEnd }): Promise<string> => {
    try {
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const totalPages = pdfDoc.getPageCount();
      const start = Math.max(1, pageStart);
      const end = Math.min(totalPages, pageEnd ?? pageStart);

      if (start > totalPages) {
        return JSON.stringify({ error: `PDF only has ${totalPages} pages, requested page ${start}` });
      }

      return JSON.stringify({
        totalPages,
        requestedRange: `${start}-${end}`,
        note: 'Use the LLM vision capability to read specific pages. Pass this PDF path and page range to parseDocument with the image extraction mode.',
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to read instructions: ${err.message}` });
    }
  },
  {
    name: 'readInstructions',
    description: 'Look up IRS 1040 instructions by page range. Provide the path to the instructions PDF and the page numbers to read.',
    schema: z.object({
      pdfPath: z.string().describe('Absolute path to the IRS 1040 instructions PDF'),
      pageStart: z.number().describe('First page number to read (1-indexed)'),
      pageEnd: z.number().optional().describe('Last page number to read (defaults to pageStart)'),
    }),
  },
);
