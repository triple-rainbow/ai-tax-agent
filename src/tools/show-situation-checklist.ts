import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { Command, getCurrentTaskInput } from '@langchain/langgraph';
import type { RunnableConfig } from '@langchain/core/runnables';
import { checkbox } from '@inquirer/prompts';
import { type TaxSituation, DEFAULT_TAX_SITUATIONS } from '../agent/state.js';

export const SITUATION_EXPLANATIONS: Record<string, string> = {
  mortgage: 'Deduct interest paid on a mortgage for your primary or secondary home (Form 1098). May allow itemizing instead of standard deduction.',
  donations: 'Deduct cash or property donated to qualified charities. Need receipts for $250+ gifts and Form 8283 for non-cash donations over $500.',
  salt: 'Deduct up to $40,000 ($20,000 if MFS) of state income tax, property tax, and local taxes paid. Includes state estimated payments and prior-year refunds applied. Phases out for AGI over $500,000.',
  medical: 'Deduct unreimbursed medical/dental expenses exceeding 7.5% of AGI. Includes insurance premiums, prescriptions, and certain travel costs.',
  student_loan: 'Deduct up to $2,500 in student loan interest (Form 1098-E). Phases out at higher incomes. Taken as an above-the-line adjustment.',
  educator: 'K-12 teachers can deduct up to $300 of unreimbursed classroom supplies. Both spouses can claim if both are educators ($600 total).',
  hsa: 'Deduct contributions to a Health Savings Account (Form 8889). Must have a high-deductible health plan (HDHP). Limits vary by coverage type.',
  ira_401k: 'Form 8606 covers nondeductible traditional IRA contributions, basis tracking, traditional-to-Roth conversions, and taxable Roth IRA distributions. This usually comes up with backdoor Roths or IRA basis from prior years.',
  estimated_payments: 'Quarterly estimated tax payments (1040-ES) made during the year. Applied as credits against your total tax liability.',
  child_care: 'Credit for child/dependent care expenses so you (and spouse) can work. Up to $3,000 for one or $6,000 for two+ dependents (Form 2441).',
  home_office: 'Self-employed individuals can deduct home office expenses. Simplified method: $5/sq ft up to 300 sq ft. Regular method uses actual expenses.',
  capital_gains: 'Report sales of stocks, bonds, mutual funds, or other investments. This drives Form 8949 and Schedule D.',
  section1256: 'Report regulated futures contracts and certain options on Form 6781 using the 60/40 capital gain split.',
  digital_assets: 'Report crypto or other digital asset sales, exchanges, or dispositions, typically through Form 8949.',
  depreciation: 'Track business equipment, vehicles, or other depreciable property for Form 4562, including Section 179 elections.',
  se_health_insurance: 'Deduct eligible self-employed health insurance premiums on Form 7206, limited by business income.',
  education: 'Claim education credits such as the American Opportunity or Lifetime Learning Credit using Form 8863.',
  rental: 'Report rental property or royalty income and expenses on Schedule E.',
  farm: 'Report farm income and expenses on Schedule F.',
  household_employee: 'Report nanny, housekeeper, or other household employee taxes on Schedule H.',
  schedule1a: 'Special 2025 deductions including qualified tips, qualified overtime, and certain car loan interest on Schedule 1-A.',
};

export function reconcileSituations(current: TaxSituation[], selectedIds: string[]): TaxSituation[] {
  return current.map(s => ({
    ...s,
    selected: selectedIds.includes(s.id),
  }));
}

export const showSituationChecklistTool = tool(
  async (_input, config: RunnableConfig) => {
    // Read current situations from agent state
    const state = getCurrentTaskInput<{ taxSituations: TaxSituation[] }>();
    const situations = state?.taxSituations ?? [...DEFAULT_TAX_SITUATIONS];

    const choices = situations.map(s => ({
      name: `${s.label}${s.relatedSchedule ? ` (${s.relatedSchedule})` : ''}`,
      value: s.id,
      checked: s.selected,
      description: SITUATION_EXPLANATIONS[s.id],
    }));
    const selectedIds = await checkbox({
      message: 'Which of these tax situations apply to you? (navigate to see details)',
      choices,
      shortcuts: { all: null, invert: null },
      loop: false,
    });
    const updated = reconcileSituations(situations, selectedIds);
    const selectedLabels = updated.filter(s => s.selected).map(s => s.label);

    return new Command({
      update: {
        taxSituations: updated,
        conversationPhase: 'filing' as const,
        messages: [{
          role: 'tool' as const,
          content: `Tax situations updated. Selected: ${selectedLabels.join(', ') || 'none'}.`,
          tool_call_id: (config as any).toolCall?.id,
        }],
      },
    });
  },
  {
    name: 'showSituationChecklist',
    description: 'Present a multi-select checklist of common tax situations to the user. Reads current selections from state. No arguments needed. Updates taxSituations in state and returns the updated list.',
    schema: z.object({}),
  },
);
