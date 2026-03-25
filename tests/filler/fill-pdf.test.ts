import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mapResultToFields, getFieldMap } from '../../src/filler/field-maps/form-1040.js';
import { writeSummary } from '../../src/filler/summary-writer.js';
import { fillAllForms } from '../../src/filler/index.js';
import type { TaxResult, LineItem } from '../../src/models/tax-result.js';
import type { TaxpayerProfile } from '../../src/models/taxpayer-profile.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { PDFDocument } from 'pdf-lib';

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

  it('fills taxpayer and spouse names into the 2025 Form 1040 name boxes', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: '1040',
          lineItems: [
            { line: '1040.line1a', value: 75000, label: 'Wages' },
            { line: '1040.line9', value: 75000, label: 'Total income' },
            { line: '1040.line24', value: 8000, label: 'Total tax' },
          ],
        },
      ],
      totalTax: 8000,
      totalWithheld: 10000,
      totalRefundOrOwed: 2000,
      summary: 'Test',
    };

    const profile: TaxpayerProfile = {
      taxYear: 2025,
      filingStatus: 'married-filing-jointly',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-01',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      spouse: {
        firstName: 'John',
        lastName: 'Doe',
        ssn: '987-65-4321',
        dateOfBirth: '1991-02-02',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      dependents: [],
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: { strategy: 'standard' },
    };

    const formsDir = path.resolve(process.cwd(), 'forms');
    const { files } = await fillAllForms(result, tmpDir, formsDir, profile.filingStatus, profile);
    const filledPath = files.find((file) => file.endsWith('filled-f1040-2025.pdf'));

    expect(filledPath).toBeDefined();

    const pdfBytes = await fs.readFile(filledPath!);
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const form = pdfDoc.getForm();

    expect(form.getTextField('topmostSubform[0].Page1[0].f1_14[0]').getText()).toBe('Jane');
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_15[0]').getText()).toBe('Doe');
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_17[0]').getText()).toBe('John');
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_18[0]').getText()).toBe('Doe');
    expect(form.getCheckBox('topmostSubform[0].Page1[0].c1_5[0]').isChecked()).toBe(true);

    expect(form.getTextField('topmostSubform[0].Page1[0].f1_07[0]').getText()).toBeUndefined();
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_08[0]').getText()).toBeUndefined();
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_10[0]').getText()).toBeUndefined();
    expect(form.getTextField('topmostSubform[0].Page1[0].f1_11[0]').getText()).toBeUndefined();
  });

  it('fills the 2025 Form 1040 filing status checkbox and dependent detail fields', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: '1040',
          lineItems: [
            { line: '1040.line1a', value: 75000, label: 'Wages' },
            { line: '1040.line9', value: 75000, label: 'Total income' },
            { line: '1040.line24', value: 8000, label: 'Total tax' },
          ],
        },
      ],
      totalTax: 8000,
      totalWithheld: 10000,
      totalRefundOrOwed: 2000,
      summary: 'Test',
    };

    const profile: TaxpayerProfile = {
      taxYear: 2025,
      filingStatus: 'married-filing-jointly',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-01',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      spouse: {
        firstName: 'John',
        lastName: 'Doe',
        ssn: '987-65-4321',
        dateOfBirth: '1991-02-02',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      dependents: [
        {
          firstName: 'Alice',
          lastName: 'Doe',
          ssn: '111-11-1111',
          dateOfBirth: '2015-06-01',
          relationship: 'daughter',
          hasRequiredSSN: true,
          livedWithTaxpayerMoreThanHalfYear: true,
          livedInUSMoreThanHalfYear: true,
        },
        {
          firstName: 'Bob',
          lastName: 'Doe',
          ssn: '222-22-2222',
          dateOfBirth: '2017-08-15',
          relationship: 'son',
          hasRequiredSSN: true,
          livedWithTaxpayerMoreThanHalfYear: true,
          livedInUSMoreThanHalfYear: true,
          isFullTimeStudent: true,
        },
        {
          firstName: 'Carol',
          lastName: 'Doe',
          ssn: '333-33-3333',
          dateOfBirth: '2003-02-03',
          relationship: 'daughter',
          hasRequiredSSN: false,
          livedWithTaxpayerMoreThanHalfYear: true,
          livedInUSMoreThanHalfYear: true,
          isPermanentlyTotallyDisabled: true,
        },
      ],
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: { strategy: 'standard' },
    };

    const formsDir = path.resolve(process.cwd(), 'forms');
    const { files } = await fillAllForms(result, tmpDir, formsDir, profile.filingStatus, profile);
    const filledPath = files.find((file) => file.endsWith('filled-f1040-2025.pdf'));

    expect(filledPath).toBeDefined();

    const pdfBytes = await fs.readFile(filledPath!);
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const form = pdfDoc.getForm();

    expect(form.getCheckBox('topmostSubform[0].Page1[0].Checkbox_ReadOrder[0].c1_8[1]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Checkbox_ReadOrder[0].c1_8[0]').isChecked()).toBe(false);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].c1_8[0]').isChecked()).toBe(false);

    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_31[0]').getText()).toBe('Alice');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_35[0]').getText()).toBe('Doe');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_43[0]').getText()).toBe('daughter');
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent1[0].c1_12[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent1[0].c1_13[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent1[0].c1_28[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent1[0].c1_28[1]').isChecked()).toBe(false);

    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_32[0]').getText()).toBe('Bob');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_36[0]').getText()).toBe('Doe');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_44[0]').getText()).toBe('son');
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent2[0].c1_14[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent2[0].c1_15[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent2[0].c1_22[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent2[0].c1_29[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent2[0].c1_29[1]').isChecked()).toBe(false);

    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_33[0]').getText()).toBe('Carol');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_37[0]').getText()).toBe('Doe');
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_45[0]').getText()).toBe('daughter');
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent3[0].c1_16[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row5[0].Dependent3[0].c1_17[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row6[0].Dependent3[0].c1_25[0]').isChecked()).toBe(true);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent3[0].c1_30[0]').isChecked()).toBe(false);
    expect(form.getCheckBox('topmostSubform[0].Page1[0].Table_Dependents[0].Row7[0].Dependent3[0].c1_30[1]').isChecked()).toBe(true);

    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row1[0].f1_34[0]').getText()).toBeUndefined();
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row2[0].f1_38[0]').getText()).toBeUndefined();
    expect(form.getTextField('topmostSubform[0].Page1[0].Table_Dependents[0].Row4[0].f1_46[0]').getText()).toBeUndefined();
  });

  it('writes separate Form 8606 PDFs for taxpayer and spouse on a joint return', async () => {
    const result: TaxResult = {
      forms: [
        {
          formId: 'form8606',
          owner: 'taxpayer',
          instanceKey: 'taxpayer',
          lineItems: [
            { line: 'form8606.line1', value: 7000, label: 'Nondeductible traditional IRA contributions' },
            { line: 'form8606.line2', value: 0, label: 'Basis' },
            { line: 'form8606.line3', value: 7000, label: 'Add lines 1 and 2' },
            { line: 'form8606.line14', value: 7000, label: 'Basis in traditional IRAs for future years' },
          ],
        },
        {
          formId: 'form8606',
          owner: 'spouse',
          instanceKey: 'spouse',
          lineItems: [
            { line: 'form8606.line1', value: 5000, label: 'Nondeductible traditional IRA contributions' },
            { line: 'form8606.line2', value: 0, label: 'Basis' },
            { line: 'form8606.line3', value: 5000, label: 'Add lines 1 and 2' },
            { line: 'form8606.line14', value: 5000, label: 'Basis in traditional IRAs for future years' },
          ],
        },
      ],
      totalTax: 0,
      totalWithheld: 0,
      totalRefundOrOwed: 0,
      summary: 'Test',
    };

    const profile: TaxpayerProfile = {
      taxYear: 2025,
      filingStatus: 'married-filing-jointly',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-01',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      spouse: {
        firstName: 'John',
        lastName: 'Doe',
        ssn: '987-65-4321',
        dateOfBirth: '1991-02-02',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      dependents: [],
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: { strategy: 'standard' },
      form8606: {
        taxpayer: { nondeductibleTraditionalContributions: 7000 },
        spouse: { nondeductibleTraditionalContributions: 5000 },
      },
    };

    const formsDir = path.resolve(process.cwd(), 'forms');
    const { files } = await fillAllForms(result, tmpDir, formsDir, profile.filingStatus, profile);
    const taxpayerPdf = files.find((file) => file.endsWith('filled-f8606-2025-taxpayer.pdf'));
    const spousePdf = files.find((file) => file.endsWith('filled-f8606-2025-spouse.pdf'));

    expect(taxpayerPdf).toBeDefined();
    expect(spousePdf).toBeDefined();

    const taxpayerDoc = await PDFDocument.load(await fs.readFile(taxpayerPdf!));
    const spouseDoc = await PDFDocument.load(await fs.readFile(spousePdf!));

    expect(taxpayerDoc.getForm().getTextField('topmostSubform[0].Page1[0].f1_01[0]').getText()).toBe('Jane Doe');
    expect(spouseDoc.getForm().getTextField('topmostSubform[0].Page1[0].f1_01[0]').getText()).toBe('John Doe');
  });
});
