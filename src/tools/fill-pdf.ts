import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getCurrentTaskInput } from '@langchain/langgraph';
import { fillAllForms } from '../filler/index.js';
import { runCalculation, normalizeProfile } from './calculate-taxes.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

export const fillPDFTool = tool(
  async ({ workspacePath, formsDir }): Promise<string> => {
    try {
      // Read the taxpayer profile from agent state and run the calculator
      const state = getCurrentTaskInput<{ taxpayerProfile: Partial<TaxpayerProfile> }>();
      const rawProfile = state?.taxpayerProfile;

      if (!rawProfile || Object.keys(rawProfile).length === 0) {
        return JSON.stringify({ error: 'No taxpayer profile found in state. Use updateProfile to add data first.' });
      }

      const profile = normalizeProfile(rawProfile as Record<string, any>);
      const taxResult = runCalculation(profile);
      const result = await fillAllForms(taxResult, workspacePath, formsDir, profile.filingStatus, profile);
      return JSON.stringify({ outputDir: result.outputDir, files: result.files });
    } catch (err: any) {
      return JSON.stringify({ error: `PDF filling failed: ${err.message}` });
    }
  },
  {
    name: 'fillPDF',
    description:
      'Generate final IRS PDF forms from the current TaxpayerProfile (from state). ' +
      'Runs the tax calculator internally — no need to pass tax results. ' +
      'Call this only when FilingFormStatus shows 100% completion with no validation errors.',
    schema: z.object({
      workspacePath: z.string().describe('Absolute path to the workspace directory'),
      formsDir: z.string().optional().describe('Path to directory containing blank IRS PDF templates'),
    }),
  },
);
