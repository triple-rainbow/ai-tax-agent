import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from '../../src/agent/system-prompt.js';

describe('buildSystemPrompt', () => {
  it('includes CPA identity', () => {
    expect(buildSystemPrompt('/workspace')).toContain('CPA');
  });

  it('includes tool names', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('parseDocument');
    expect(p).toContain('calculateTaxes');
    expect(p).toContain('fillPDF');
    expect(p).toContain('showSituationChecklist');
  });

  it('includes tax situations list', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('Mortgage interest');
    expect(p).toContain('Charitable donations');
    expect(p).toContain('Form 8606');
    expect(p).toContain('Education expenses / credits');
    expect(p).not.toContain('Health insurance via marketplace');
  });

  it('includes workspace path', () => {
    expect(buildSystemPrompt('/my/workspace')).toContain('/my/workspace');
  });

  it('includes 1040 reference', () => {
    expect(buildSystemPrompt('/workspace')).toContain('1040 Reference');
  });

  it('asks for high-level intake before detailed questions', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('High-level intake first');
    expect(p).toContain('Start with a calm, high-level intake');
  });

  it('includes the max-3-questions pacing rule', () => {
    expect(buildSystemPrompt('/workspace')).toContain('Never ask more than 3 concrete questions in one assistant turn');
  });

  it('includes refinance follow-up guidance for mortgage interest', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('the unpaid principal balance of the old loan immediately before the refinance');
    expect(p).toContain('Do not assume a refinance automatically falls under the post-December 15, 2017 $750,000 limit');
  });

  it('includes summary-before-fill and explicit approval phrase', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('APPROVE PDF FILL');
    expect(p).toContain('Do NOT fill PDFs until you have shown a final summary');
  });

  it('tells the agent not to batch calculateTaxes with profile-mutating tools', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('Do not call `calculateTaxes` or `validateProfile` in the same assistant turn as any profile-mutating tool call');
    expect(p).toContain('First save data, wait for tool results, then call review/calculation tools in a later turn');
  });
});
