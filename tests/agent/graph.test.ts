import { describe, it, expect } from 'vitest';
import {
  PDF_FILL_APPROVAL_PHRASE,
  assistantRequestedPdfFillApproval,
  computeHumanInputWorkflowUpdate,
  createTaxAgentGraph,
  userApprovedPdfFill,
} from '../../src/agent/graph.js';

describe('createTaxAgentGraph', () => {
  it('creates a compiled graph', () => {
    const mockModel = {
      invoke: async () => ({ content: 'hello' }),
      bindTools: function () { return this; },
      batch: async () => [],
      stream: async function* () {},
      getName: () => 'mock',
      pipe: function () { return this; },
    } as any;
    const graph = createTaxAgentGraph(mockModel, '/workspace');
    expect(graph).toBeDefined();
  });
});

describe('PDF approval helpers', () => {
  it('detects when the assistant requests explicit PDF approval', () => {
    expect(assistantRequestedPdfFillApproval(`Reply with ${PDF_FILL_APPROVAL_PHRASE} to continue.`)).toBe(true);
  });

  it('only treats the exact approval phrase as approval', () => {
    expect(userApprovedPdfFill(PDF_FILL_APPROVAL_PHRASE)).toBe(true);
    expect(userApprovedPdfFill('approve pdf fill please')).toBe(false);
  });

  it('sets approval only when approval is pending', () => {
    const result = computeHumanInputWorkflowUpdate({
      lastAssistantText: `If this looks right, reply with ${PDF_FILL_APPROVAL_PHRASE}.`,
      finalSummaryShown: false,
      awaitingPdfFillApproval: false,
      pdfFillApproved: false,
      userInput: PDF_FILL_APPROVAL_PHRASE,
    });

    expect(result).toEqual({
      finalSummaryShown: true,
      awaitingPdfFillApproval: false,
      pdfFillApproved: true,
    });
  });

  it('keeps the workflow in review mode when the user does not approve', () => {
    const result = computeHumanInputWorkflowUpdate({
      lastAssistantText: `Reply with ${PDF_FILL_APPROVAL_PHRASE} if you want me to generate the PDFs.`,
      finalSummaryShown: false,
      awaitingPdfFillApproval: false,
      pdfFillApproved: false,
      userInput: 'Please fix the summary first',
    });

    expect(result).toEqual({
      finalSummaryShown: true,
      awaitingPdfFillApproval: true,
      pdfFillApproved: false,
    });
  });
});
