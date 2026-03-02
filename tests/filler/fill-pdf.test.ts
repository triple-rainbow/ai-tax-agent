import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapResultToFields, getFieldMap } from '../../src/filler/field-maps/form-1040.js';
import { writeSummary } from '../../src/filler/summary-writer.js';
import { fillAllForms } from '../../src/filler/index.js';
import type { TaxResult, LineItem } from '../../src/models/tax-result.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('mapResultToFields', () => {
  it('maps 1040 line items to PDF field names', () => {
    const lineItems: LineItem[] = [
      { line: '1040.line1a', value: 75000, label: 'Wages' },
      { line: '1040.line11', value: 60000, label: 'AGI' },
    ];
    const fields = mapResultToFields(lineItems);
    expect(Object.keys(fields).length).toBeGreaterThan(0);
    // Each mapped field should have a string value (PDF fields are text)
    for (const value of Object.values(fields)) {
      expect(typeof value).toBe('string');
    }
  });

  it('returns empty record for unknown line items', () => {
    const lineItems: LineItem[] = [
      { line: 'unknown.lineX', value: 100, label: 'Unknown' },
    ];
    const fields = mapResultToFields(lineItems);
    expect(Object.keys(fields).length).toBe(0);
  });

  it('formats whole numbers without decimals', () => {
    const lineItems: LineItem[] = [
      { line: '1040.line1a', value: 75000, label: 'Wages' },
    ];
    const fields = mapResultToFields(lineItems);
    const values = Object.values(fields);
    expect(values.length).toBe(1);
    expect(values[0]).toBe('75,000');
  });

  it('formats decimal values with two decimal places', () => {
    const lineItems: LineItem[] = [
      { line: '1040.line1a', value: 75000.5, label: 'Wages' },
    ];
    const fields = mapResultToFields(lineItems);
    const values = Object.values(fields);
    expect(values[0]).toBe('75,000.50');
  });

  it('maps multiple line items correctly', () => {
    const lineItems: LineItem[] = [
      { line: '1040.line1a', value: 75000, label: 'Wages' },
      { line: '1040.line9', value: 80000, label: 'Total income' },
      { line: '1040.line11', value: 60000, label: 'AGI' },
      { line: '1040.line16', value: 8000, label: 'Tax' },
      { line: '1040.line24', value: 8000, label: 'Total tax' },
      { line: '1040.line25d', value: 10000, label: 'Total withholding' },
      { line: '1040.line35a', value: 2000, label: 'Refund' },
    ];
    const fields = mapResultToFields(lineItems);
    expect(Object.keys(fields).length).toBe(7);
  });

  it('getFieldMap returns a copy of the mapping', () => {
    const map = getFieldMap();
    expect(Object.keys(map).length).toBeGreaterThan(0);
    // Verify it's a copy (mutating doesn't affect the original)
    map['test'] = 'value';
    const map2 = getFieldMap();
    expect(map2['test']).toBeUndefined();
  });
});

describe('writeSummary', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tax-summary-'));
  });

  it('writes a summary file with correct sections', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: '1040',
          lineItems: [
            { line: '1040.line1a', value: 75000, label: 'Wages, salaries, tips' },
            { line: '1040.line9', value: 75000, label: 'Total income' },
            { line: '1040.line11', value: 75000, label: 'AGI' },
            { line: '1040.line12', value: 14600, label: 'Standard deduction' },
            { line: '1040.line14', value: 14600, label: 'Total deductions' },
            { line: '1040.line16', value: 8876, label: 'Tax' },
            { line: '1040.line24', value: 8876, label: 'Total tax' },
          ],
        },
      ],
      totalTax: 8876,
      totalWithheld: 12000,
      totalRefundOrOwed: 3124,
      summary: 'Test summary',
    };

    const outputPath = path.join(tmpDir, 'summary.txt');
    await writeSummary(result, outputPath);

    const content = await fs.readFile(outputPath, 'utf-8');
    expect(content).toContain('TAX RETURN SUMMARY');
    expect(content).toContain('INCOME');
    expect(content).toContain('DEDUCTIONS');
    expect(content).toContain('TAX COMPUTATION');
    expect(content).toContain('Total Tax:');
    expect(content).toContain('Total Withheld:');
    expect(content).toContain('REFUND:');
    expect(content).toContain('LINE-BY-LINE DETAIL');
    expect(content).toContain('Wages, salaries, tips');
    expect(content).toContain('Standard deduction');
  });

  it('shows amount owed when totalRefundOrOwed is negative', async () => {
    const result: TaxResult = {
      forms: [{ formId: '1040', lineItems: [] }],
      totalTax: 15000,
      totalWithheld: 12000,
      totalRefundOrOwed: -3000,
      summary: '',
    };

    const outputPath = path.join(tmpDir, 'summary.txt');
    await writeSummary(result, outputPath);

    const content = await fs.readFile(outputPath, 'utf-8');
    expect(content).toContain('AMOUNT OWED:');
    expect(content).not.toContain('REFUND:');
  });

  it('includes derivedFrom information in line detail', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: '1040',
          lineItems: [
            {
              line: '1040.line9',
              value: 80000,
              label: 'Total income',
              derivedFrom: ['1040.line1a', '1040.line2b'],
            },
          ],
        },
      ],
      totalTax: 10000,
      totalWithheld: 12000,
      totalRefundOrOwed: 2000,
      summary: '',
    };

    const outputPath = path.join(tmpDir, 'summary.txt');
    await writeSummary(result, outputPath);

    const content = await fs.readFile(outputPath, 'utf-8');
    expect(content).toContain('from: 1040.line1a, 1040.line2b');
  });
});

describe('fillAllForms', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tax-filler-'));
  });

  it('creates output directory and summary.txt even without PDF templates', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: '1040',
          lineItems: [
            { line: '1040.line1a', value: 75000, label: 'Wages' },
            { line: '1040.line11', value: 60000, label: 'AGI' },
          ],
        },
      ],
      totalTax: 8000,
      totalWithheld: 10000,
      totalRefundOrOwed: 2000,
      summary: 'Test',
    };

    // No forms directory with PDFs — should skip PDF filling but still write summary
    const formsDir = path.join(tmpDir, 'empty-forms');
    await fs.mkdir(formsDir, { recursive: true });

    const { outputDir, files } = await fillAllForms(result, tmpDir, formsDir);

    expect(outputDir).toBe(path.join(tmpDir, 'output'));
    // Should have created at least the summary
    expect(files.length).toBeGreaterThanOrEqual(1);
    const summaryPath = files.find((f) => f.endsWith('summary.txt'));
    expect(summaryPath).toBeDefined();

    const summaryContent = await fs.readFile(summaryPath!, 'utf-8');
    expect(summaryContent).toContain('TAX RETURN SUMMARY');
  });

  it('skips forms with no mapper configured', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: 'scheduleZ',
          lineItems: [{ line: 'scheduleZ.line1', value: 100, label: 'Test' }],
        },
      ],
      totalTax: 0,
      totalWithheld: 0,
      totalRefundOrOwed: 0,
      summary: '',
    };

    const formsDir = path.join(tmpDir, 'empty-forms');
    await fs.mkdir(formsDir, { recursive: true });

    const { files } = await fillAllForms(result, tmpDir, formsDir);
    // Only summary.txt, no PDF for unknown form
    expect(files.length).toBe(1);
    expect(files[0]).toContain('summary.txt');
  });
});
