import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getCurrentTaskInput } from '@langchain/langgraph';
import type { FilingFormStatus, TaxSituation } from '../agent/state.js';

export function formatProgress(status: FilingFormStatus, situations: TaxSituation[]): string {
  const lines: string[] = [];
  lines.push(`=== Form 1040 Progress: ${status.completionPct}% ===`);
  lines.push('');

  const filled = status.form1040.filter(l => l.status === 'filled');
  if (filled.length > 0) {
    lines.push('Filled:');
    for (const l of filled) {
      lines.push(`  ✓ ${l.line} — ${l.label}: $${l.value?.toLocaleString('en-US', { minimumFractionDigits: 2 }) ?? '?'}`);
    }
  }

  const missing = status.form1040.filter(l => l.status === 'missing');
  if (missing.length > 0) {
    lines.push('Missing:');
    for (const l of missing) {
      lines.push(`  ✗ ${l.line} — ${l.label} (missing)`);
    }
  }

  if (status.validationErrors.length > 0) {
    lines.push('');
    lines.push('Validation Errors:');
    for (const err of status.validationErrors) {
      lines.push(`  ⚠ ${err}`);
    }
  }

  const scheduleNames = Object.keys(status.schedules);
  if (scheduleNames.length > 0) {
    lines.push('');
    lines.push(`Schedules computed: ${scheduleNames.join(', ')}`);
  }

  const selected = situations.filter(s => s.selected);
  if (selected.length > 0) {
    lines.push('');
    lines.push('Tax Situations (selected):');
    for (const s of selected) {
      lines.push(`  • ${s.label}${s.relatedSchedule ? ` (${s.relatedSchedule})` : ''}`);
    }
  }

  return lines.join('\n');
}

export const showProgressTool = tool(
  async (): Promise<string> => {
    const state = getCurrentTaskInput<{ filingStatus: FilingFormStatus; taxSituations: TaxSituation[] }>();
    const filingStatus = state?.filingStatus ?? { form1040: [], schedules: {}, completionPct: 0, validationErrors: [] };
    const situations = state?.taxSituations ?? [];
    return formatProgress(filingStatus, situations);
  },
  {
    name: 'showProgress',
    description: 'Display the current filing progress to the user, including form completion percentage, missing lines, validation errors, and tax situation status. No arguments needed — reads from state.',
    schema: z.object({}),
  },
);
