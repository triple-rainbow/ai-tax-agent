import { tool } from '@langchain/core/tools';
import { z } from 'zod';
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
    lines.push('Tax Situations:');
    for (const s of selected) {
      const icon = s.processed ? '✓' : '○';
      lines.push(`  ${icon} ${s.label}${s.processed ? ' (done)' : ' (pending)'}`);
    }
  }

  return lines.join('\n');
}

export const showProgressTool = tool(
  async ({ filingStatusJson, situationsJson }): Promise<string> => {
    const filingStatus = JSON.parse(filingStatusJson) as FilingFormStatus;
    const situations = JSON.parse(situationsJson) as TaxSituation[];
    return formatProgress(filingStatus, situations);
  },
  {
    name: 'showProgress',
    description: 'Display the current filing progress to the user, including form completion percentage, missing lines, validation errors, and tax situation status.',
    schema: z.object({
      filingStatusJson: z.string().describe('JSON string of the current FilingFormStatus'),
      situationsJson: z.string().describe('JSON string of the current TaxSituation array'),
    }),
  },
);
