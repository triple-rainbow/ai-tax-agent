import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Command, getCurrentTaskInput } from '@langchain/langgraph';
import type { RunnableConfig } from '@langchain/core/runnables';
import { fillAllForms } from '../filler/index.js';
import { runCalculation, normalizeProfile } from './calculate-taxes.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { WorkflowStatus } from '../agent/state.js';

export function canFillPdf(workflowStatus: WorkflowStatus | undefined): boolean {
  if (!workflowStatus) return false;
  return workflowStatus.finalSummaryShown && workflowStatus.pdfFillApproved;
}

export const fillPDFTool = tool(
  async ({ workspacePath, formsDir }, config: RunnableConfig) => {
    try {
      // Read the taxpayer profile from agent state and run the calculator
      const state = getCurrentTaskInput<{
        taxpayerProfile: Partial<TaxpayerProfile>;
        workflowStatus: WorkflowStatus;
      }>();
      const rawProfile = state?.taxpayerProfile;
      const workflowStatus = state?.workflowStatus;

      if (!rawProfile || Object.keys(rawProfile).length === 0) {
        return JSON.stringify({ error: 'No taxpayer profile found in state. Use updateProfile to add data first.' });
      }

      if (!canFillPdf(workflowStatus)) {
        return JSON.stringify({
          error: 'PDF filling is locked until the final summary has been shown and the user replies with APPROVE PDF FILL.',
        });
      }

      const profile = normalizeProfile(rawProfile as Record<string, any>);
      const taxResult = runCalculation(profile);
      const result = await fillAllForms(taxResult, workspacePath, formsDir, profile.filingStatus, profile);
      return new Command({
        update: {
          pdfFilled: true,
          conversationPhase: 'post_fill_qa' as const,
          workflowStatus: {
            finalSummaryShown: true,
            awaitingPdfFillApproval: false,
            pdfFillApproved: true,
          },
          messages: [{
            role: 'tool' as const,
            content: JSON.stringify({ outputDir: result.outputDir, files: result.files }),
            tool_call_id: (config as any).toolCall?.id,
          }],
        },
      });
    } catch (err: any) {
      return JSON.stringify({ error: `PDF filling failed: ${err.message}` });
    }
  },
  {
    name: 'fillPDF',
    description:
      'Generate final IRS PDF forms from the current TaxpayerProfile (from state). ' +
      'Runs the tax calculator internally — no need to pass tax results. ' +
      'Call this only after the agent has shown the final summary and the user has replied APPROVE PDF FILL.',
    schema: z.object({
      workspacePath: z.string().describe('Absolute path to the workspace directory'),
      formsDir: z.string().optional().describe('Path to directory containing blank IRS PDF templates'),
    }),
  },
);
