import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { calculateTaxReturn } from '../calculator/index.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { TaxResult, FormResult } from '../models/tax-result.js';
import type { FilingFormStatus, LineStatus } from '../agent/state.js';

const REQUIRED_1040_LINES = [
  '1040.line1', '1040.line9', '1040.line11', '1040.line12',
  '1040.line15', '1040.line16', '1040.line24', '1040.line33', '1040.line37',
];

/**
 * Runs the deterministic tax calculator on a TaxpayerProfile.
 */
export function runCalculation(profile: TaxpayerProfile): TaxResult {
  return calculateTaxReturn(profile);
}

/**
 * Converts a TaxResult into a FilingFormStatus tracking form completion.
 */
export function buildFilingStatus(result: TaxResult): FilingFormStatus {
  const form1040 = result.forms.find(f => f.formId === '1040');
  const form1040Lines: LineStatus[] = [];
  let filledCount = 0;

  for (const reqLine of REQUIRED_1040_LINES) {
    const lineItem = form1040?.lineItems.find(l => l.line === reqLine);
    if (lineItem) {
      form1040Lines.push({
        line: reqLine,
        label: lineItem.label,
        status: 'filled',
        value: lineItem.value,
      });
      filledCount++;
    } else {
      form1040Lines.push({
        line: reqLine,
        label: reqLine,
        status: 'missing',
      });
    }
  }

  const completionPct = Math.round((filledCount / REQUIRED_1040_LINES.length) * 100);

  // Validation: AGI should not exceed total income
  const validationErrors: string[] = [];
  const agi = form1040?.lineItems.find(l => l.line === '1040.line11')?.value ?? 0;
  const totalIncome = form1040?.lineItems.find(l => l.line === '1040.line9')?.value ?? 0;
  if (agi > totalIncome) {
    validationErrors.push(`AGI ($${agi}) exceeds total income ($${totalIncome})`);
  }

  // Collect schedule info
  const schedules: Record<string, LineStatus[]> = {};
  for (const form of result.forms) {
    if (form.formId !== '1040') {
      schedules[form.formId] = form.lineItems.map(li => ({
        line: li.line,
        label: li.label,
        status: 'filled' as const,
        value: li.value,
      }));
    }
  }

  return {
    form1040: form1040Lines,
    schedules,
    completionPct,
    validationErrors,
  };
}

export const calculateTaxesTool = tool(
  async ({ profileJson }): Promise<string> => {
    try {
      const profile: TaxpayerProfile = JSON.parse(profileJson);
      const result = runCalculation(profile);
      const filingStatus = buildFilingStatus(result);

      return JSON.stringify({
        summary: result.summary,
        totalTax: result.totalTax,
        totalWithheld: result.totalWithheld,
        totalRefundOrOwed: result.totalRefundOrOwed,
        filingStatus,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Tax calculation failed: ${err.message}` });
    }
  },
  {
    name: 'calculateTaxes',
    description:
      'Run the deterministic tax calculator on a TaxpayerProfile. Returns a JSON object with the tax summary, totals, and a FilingFormStatus tracking form completion.',
    schema: z.object({
      profileJson: z
        .string()
        .describe('JSON-serialized TaxpayerProfile object'),
    }),
  },
);
