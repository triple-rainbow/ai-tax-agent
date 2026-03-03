import type { FormResult } from '../models/tax-result.js';

const INDENT = '    ';
const INDENT2 = '      ';

export function logDetail(message: string): void {
  console.log(`${INDENT}${message}`);
}

export function logSub(message: string): void {
  console.log(`${INDENT2}${message}`);
}

/**
 * Logs a raw LLM response, truncated to avoid flooding the terminal.
 */
export function logLLMResponse(label: string, response: string): void {
  const trimmed = response.trim();
  const lines = trimmed.split('\n');
  logDetail(`LLM response (${label}):`);
  const maxLines = 20;
  for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
    const line = lines[i].length > 120 ? lines[i].slice(0, 120) + '...' : lines[i];
    logSub(line);
  }
  if (lines.length > maxLines) {
    logSub(`... (${lines.length - maxLines} more lines)`);
  }
}

/**
 * Logs extracted/parsed data as indented JSON.
 */
export function logParsedData(label: string, data: unknown): void {
  logDetail(`Parsed data (${label}):`);
  const json = JSON.stringify(data, null, 2);
  const lines = json.split('\n');
  const maxLines = 30;
  for (let i = 0; i < Math.min(lines.length, maxLines); i++) {
    logSub(lines[i]);
  }
  if (lines.length > maxLines) {
    logSub(`... (${lines.length - maxLines} more lines)`);
  }
}

/**
 * Logs all line items from a form result.
 */
export function logFormResult(form: FormResult): void {
  if (form.lineItems.length === 0) {
    logSub(`${form.formId}: (no line items)`);
    return;
  }
  for (const item of form.lineItems) {
    const derived = item.derivedFrom?.length ? ` <- ${item.derivedFrom.join(', ')}` : '';
    logSub(`${item.line} = $${item.value.toLocaleString('en-US', { minimumFractionDigits: 2 })}  (${item.label})${derived}`);
  }
}

/**
 * Formats a dollar amount for display.
 */
export function fmtUSD(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}
