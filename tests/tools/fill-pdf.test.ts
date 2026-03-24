import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetCurrentTaskInput, mockFillAllForms } = vi.hoisted(() => ({
  mockGetCurrentTaskInput: vi.fn(),
  mockFillAllForms: vi.fn(),
}));

vi.mock('@langchain/langgraph', async () => {
  const actual = await vi.importActual('@langchain/langgraph');
  return {
    ...actual,
    getCurrentTaskInput: mockGetCurrentTaskInput,
  };
});

vi.mock('../../src/filler/index.js', () => ({
  fillAllForms: mockFillAllForms,
}));

import { canFillPdf, fillPDFTool } from '../../src/tools/fill-pdf.js';

const fakeConfig = { toolCall: { id: 'test-call-id' } } as any;

function extractCommand(result: any): { pdfFilled: boolean; workflowStatus: any; conversationPhase: any; message: string } {
  const update = result.update ?? result._update;
  return {
    pdfFilled: update?.pdfFilled,
    workflowStatus: update?.workflowStatus,
    conversationPhase: update?.conversationPhase,
    message: update?.messages?.[0]?.content ?? '',
  };
}

function extractToolText(result: any): string {
  if (typeof result === 'string') return result;
  if (typeof result?.content === 'string') return result.content;
  return String(result);
}

describe('fillPDFTool', () => {
  const taxpayerProfile = {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'John',
      lastName: 'Doe',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    },
    dependents: [],
    income: {
      wages: [{
        employer: { name: 'Acme', ein: '12-3456789', address: '123 Main' },
        employee: { name: 'John Doe', address: '456 Oak' },
        wages: 75000, federalWithheld: 10000,
        socialSecurityWages: 75000, socialSecurityTax: 4650,
        medicareWages: 75000, medicareTax: 1087.50,
      }],
      interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
    },
    deductions: { strategy: 'standard' },
  };

  beforeEach(() => {
    mockFillAllForms.mockResolvedValue({
      outputDir: '/tmp/output',
      files: ['/tmp/output/filled-f1040-2025.pdf'],
    });
  });

  it('has the correct name', () => {
    expect(fillPDFTool.name).toBe('fillPDF');
  });

  it('refuses to fill PDFs before final summary approval', async () => {
    mockGetCurrentTaskInput.mockReturnValue({
      taxpayerProfile,
      workflowStatus: {
        finalSummaryShown: true,
        awaitingPdfFillApproval: true,
        pdfFillApproved: false,
      },
    });

    const result = await fillPDFTool.invoke({ workspacePath: '/workspace' }, fakeConfig);
    const parsed = JSON.parse(extractToolText(result));
    expect(parsed.error).toContain('APPROVE PDF FILL');
  });

  it('marks pdfFilled when generation succeeds after approval', async () => {
    mockGetCurrentTaskInput.mockReturnValue({
      taxpayerProfile,
      workflowStatus: {
        finalSummaryShown: true,
        awaitingPdfFillApproval: false,
        pdfFillApproved: true,
      },
    });

    const result = await fillPDFTool.invoke({ workspacePath: '/workspace' }, fakeConfig);
    const { pdfFilled, workflowStatus, conversationPhase, message } = extractCommand(result);
    const parsed = JSON.parse(message);

    expect(pdfFilled).toBe(true);
    expect(parsed.outputDir).toBe('/tmp/output');
    expect(conversationPhase).toBe('post_fill_qa');
    expect(workflowStatus).toEqual({
      finalSummaryShown: true,
      awaitingPdfFillApproval: false,
      pdfFillApproved: true,
    });
  });
});

describe('canFillPdf', () => {
  it('requires final summary and explicit approval', () => {
    expect(canFillPdf(undefined)).toBe(false);
    expect(canFillPdf({
      finalSummaryShown: true,
      awaitingPdfFillApproval: false,
      pdfFillApproved: true,
    })).toBe(true);
    expect(canFillPdf({
      finalSummaryShown: false,
      awaitingPdfFillApproval: false,
      pdfFillApproved: true,
    })).toBe(false);
  });
});
