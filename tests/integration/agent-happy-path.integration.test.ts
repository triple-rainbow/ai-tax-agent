import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, it, expect, vi } from 'vitest';

const { mockCheckbox } = vi.hoisted(() => ({
  mockCheckbox: vi.fn(),
}));

vi.mock('@inquirer/prompts', () => ({
  checkbox: mockCheckbox,
}));

import { createTaxAgentGraph } from '../../src/agent/graph.js';
import { buildHappyPathScenario } from './fixtures/tax-agent-happy-path.fixture.js';
import { runAgentScenario } from './harness/run-agent-scenario.js';
import { seedWorkspace } from './harness/seeded-workspace.js';
import { TraceReplayModel } from './harness/trace-replay-model.js';

function parseJsonContent(content: unknown): any | null {
  if (typeof content !== 'string') return null;
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function extractText(message: any): string {
  if (!message) return '';
  if (typeof message.content === 'string') return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .map((part) => typeof part === 'string' ? part : part?.text ?? '')
      .join('');
  }
  return '';
}

describe('tax agent happy-path integration replay', () => {
  it('replays the successful filing flow end-to-end without live LLM calls', async () => {
    const workspacePath = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-tax-filing-integration-'));
    const scenario = buildHappyPathScenario(workspacePath);

    await seedWorkspace(workspacePath, scenario.documents);

    let checklistIndex = 0;
    mockCheckbox.mockImplementation(async () => {
      const selection = scenario.checklistSelections[checklistIndex];
      if (!selection) {
        throw new Error(`Unexpected checklist prompt at index ${checklistIndex}.`);
      }
      checklistIndex += 1;
      return selection;
    });

    const model = new TraceReplayModel(scenario.assistantTurns);
    const graph = createTaxAgentGraph(model as any, workspacePath);
    const { snapshot } = await runAgentScenario(graph as any, scenario);

    model.assertExhausted();
    expect(checklistIndex).toBe(scenario.checklistSelections.length);

    const state = snapshot.values;
    expect(state.workflowStatus).toEqual({
      finalSummaryShown: true,
      awaitingPdfFillApproval: false,
      pdfFillApproved: true,
    });
    expect(state.conversationPhase).toBe('post_fill_qa');
    expect(state.pdfFilled).toBe(true);
    expect(state.taxpayerProfile.filingStatus).toBe('married-filing-jointly');
    expect(state.taxpayerProfile.dependents).toHaveLength(2);
    expect(state.filingStatus.completionPct).toBe(100);

    const amountOwedLine = state.filingStatus.form1040.find((line: any) => line.line === '1040.line37');
    const totalTaxLine = state.filingStatus.form1040.find((line: any) => line.line === '1040.line24');
    const totalPaymentsLine = state.filingStatus.form1040.find((line: any) => line.line === '1040.line33');
    expect(totalTaxLine?.value).toBe(553505.79);
    expect(totalPaymentsLine?.value).toBe(500594.33);
    expect(amountOwedLine?.value).toBe(52911.46);

    const messages = state.messages;
    const taxSummaryPayload = messages
      .map((message: any) => parseJsonContent(extractText(message)))
      .find((payload: any) => payload?.totalTax === 553505.79);
    expect(taxSummaryPayload).toMatchObject({
      totalTax: 553505.79,
      totalWithheld: 500594.33,
      totalRefundOrOwed: -52911.46,
    });

    const fillPdfPayload = messages
      .map((message: any) => parseJsonContent(extractText(message)))
      .find((payload: any) => payload?.outputDir && Array.isArray(payload.files));

    expect(fillPdfPayload?.outputDir).toBe(path.join(workspacePath, 'output'));
    expect(fillPdfPayload?.files).toEqual(
      expect.arrayContaining([
        path.join(workspacePath, 'output', 'filled-f1040-2025.pdf'),
        path.join(workspacePath, 'output', 'summary.txt'),
      ]),
    );

    await expect(fs.access(path.join(workspacePath, 'output', 'filled-f1040-2025.pdf'))).resolves.toBeUndefined();
    const summaryPath = path.join(workspacePath, 'output', 'summary.txt');
    await expect(fs.access(summaryPath)).resolves.toBeUndefined();

    const summaryText = await fs.readFile(summaryPath, 'utf8');
    expect(summaryText).toContain('TAX RETURN SUMMARY');
    expect(summaryText).toContain('Filing Status: married-filing-jointly');
    expect(summaryText).toContain('AMOUNT OWED:     $52,911.46');

    const finalAssistantText = extractText(messages[messages.length - 1]);
    expect(finalAssistantText).toContain('line-by-line review');
  }, 60_000);
});
