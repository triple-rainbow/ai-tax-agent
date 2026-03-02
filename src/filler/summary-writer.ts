import fs from 'fs/promises';
import type { TaxResult, FormResult, LineItem } from '../models/tax-result.js';

/**
 * Writes a human-readable plain-text summary of the tax calculation result.
 */
export async function writeSummary(
  result: TaxResult,
  outputPath: string,
): Promise<void> {
  const lines: string[] = [];

  lines.push('=' .repeat(60));
  lines.push('TAX RETURN SUMMARY');
  lines.push('='.repeat(60));
  lines.push('');

  // Filing overview
  const filingStatus = findLineValue(result, '1040.filingStatus');
  lines.push(`Filing Status: ${filingStatus ?? 'N/A'}`);
  lines.push(`Tax Year: 2025`);
  lines.push('');

  // Income breakdown
  lines.push('-'.repeat(40));
  lines.push('INCOME');
  lines.push('-'.repeat(40));
  const incomeLines = [
    { id: '1040.line1a', fallback: 'Wages, salaries, tips' },
    { id: '1040.line2b', fallback: 'Taxable interest' },
    { id: '1040.line3b', fallback: 'Ordinary dividends' },
    { id: '1040.line7', fallback: 'Capital gain or (loss)' },
    { id: '1040.line8', fallback: 'Other income' },
    { id: '1040.line9', fallback: 'Total income' },
  ];
  for (const { id, fallback } of incomeLines) {
    const item = findLineItem(result, id);
    if (item) {
      lines.push(`  ${item.label}: ${formatCurrency(item.value)}`);
    }
  }
  lines.push('');

  // Deductions
  lines.push('-'.repeat(40));
  lines.push('DEDUCTIONS');
  lines.push('-'.repeat(40));
  const deductionLines = [
    { id: '1040.line10', fallback: 'Adjustments to income' },
    { id: '1040.line12', fallback: 'Standard/itemized deduction' },
    { id: '1040.line13', fallback: 'Qualified business income deduction' },
    { id: '1040.line14', fallback: 'Total deductions' },
  ];
  for (const { id, fallback } of deductionLines) {
    const item = findLineItem(result, id);
    if (item) {
      lines.push(`  ${item.label}: ${formatCurrency(item.value)}`);
    }
  }
  lines.push('');

  // Tax computation
  lines.push('-'.repeat(40));
  lines.push('TAX COMPUTATION');
  lines.push('-'.repeat(40));
  lines.push(`  Total Tax:       ${formatCurrency(result.totalTax)}`);
  lines.push(`  Total Withheld:  ${formatCurrency(result.totalWithheld)}`);
  lines.push('');
  if (result.totalRefundOrOwed >= 0) {
    lines.push(`  REFUND:          ${formatCurrency(result.totalRefundOrOwed)}`);
  } else {
    lines.push(`  AMOUNT OWED:     ${formatCurrency(Math.abs(result.totalRefundOrOwed))}`);
  }
  lines.push('');

  // Line-by-line trace for each form
  lines.push('='.repeat(60));
  lines.push('LINE-BY-LINE DETAIL');
  lines.push('='.repeat(60));
  for (const form of result.forms) {
    lines.push('');
    lines.push(`--- ${form.formId} ---`);
    for (const item of form.lineItems) {
      const derived = item.derivedFrom?.length
        ? ` (from: ${item.derivedFrom.join(', ')})`
        : '';
      lines.push(`  ${item.line}: ${item.label} = ${formatCurrency(item.value)}${derived}`);
    }
  }

  lines.push('');
  lines.push('='.repeat(60));
  lines.push(`Generated: ${new Date().toISOString()}`);
  lines.push('');

  await fs.writeFile(outputPath, lines.join('\n'), 'utf-8');
}

function findLineItem(result: TaxResult, lineId: string): LineItem | undefined {
  for (const form of result.forms) {
    const item = form.lineItems.find((li) => li.line === lineId);
    if (item) return item;
  }
  return undefined;
}

function findLineValue(result: TaxResult, lineId: string): number | undefined {
  return findLineItem(result, lineId)?.value;
}

function formatCurrency(value: number): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
  });
  return value < 0 ? `(${formatted})` : formatted;
}
