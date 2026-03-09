import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { checkbox } from '@inquirer/prompts';
import type { TaxSituation } from '../agent/state.js';

export function reconcileSituations(current: TaxSituation[], selectedIds: string[]): TaxSituation[] {
  return current.map(s => {
    const isNowSelected = selectedIds.includes(s.id);
    if (isNowSelected && s.selected) {
      return { ...s, selected: true };
    } else if (isNowSelected && !s.selected) {
      return { ...s, selected: true, processed: false };
    } else {
      return { ...s, selected: false, processed: false };
    }
  });
}

export const showSituationChecklistTool = tool(
  async ({ situationsJson }): Promise<string> => {
    const situations = JSON.parse(situationsJson) as TaxSituation[];
    const selectedIds = await checkbox({
      message: 'Which of these tax situations apply to you?',
      choices: situations.map(s => ({
        name: `${s.label}${s.relatedSchedule ? ` (${s.relatedSchedule})` : ''}`,
        value: s.id,
        checked: s.selected,
      })),
    });
    const updated = reconcileSituations(situations, selectedIds);
    return JSON.stringify(updated);
  },
  {
    name: 'showSituationChecklist',
    description: 'Present a multi-select checklist of common tax situations to the user. Returns the updated TaxSituation array with user selections.',
    schema: z.object({
      situationsJson: z.string().describe('JSON string of the current TaxSituation array'),
    }),
  },
);
