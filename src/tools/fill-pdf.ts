import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { fillAllForms } from '../filler/index.js';
import type { TaxResult } from '../models/tax-result.js';

export const fillPDFTool = tool(
  async ({ taxResultJson, workspacePath, formsDir, filingStatus }): Promise<string> => {
    try {
      const taxResult = JSON.parse(taxResultJson) as TaxResult;
      const result = await fillAllForms(taxResult, workspacePath, formsDir, filingStatus);
      return JSON.stringify({ outputDir: result.outputDir, files: result.files });
    } catch (err: any) {
      return JSON.stringify({ error: `PDF filling failed: ${err.message}` });
    }
  },
  {
    name: 'fillPDF',
    description: 'Generate final IRS PDF forms from the completed tax calculation. Call this only when FilingFormStatus shows 100% completion with no validation errors.',
    schema: z.object({
      taxResultJson: z.string().describe('JSON string of the full TaxResult from calculateTaxes'),
      workspacePath: z.string().describe('Absolute path to the workspace directory'),
      formsDir: z.string().optional().describe('Path to directory containing blank IRS PDF templates'),
      filingStatus: z.string().optional().describe('Filing status for the return'),
    }),
  },
);
