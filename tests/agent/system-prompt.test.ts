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

  it('documents the explicit conversation phases', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('The conversation has 4 phases');
    expect(p).toContain('`intake`');
    expect(p).toContain('`filing`');
    expect(p).toContain('`awaiting_pdf_fill_approval`');
    expect(p).toContain('`post_fill_qa`');
  });

  it('includes the max-3-questions pacing rule', () => {
    expect(buildSystemPrompt('/workspace')).toContain('Never ask more than 3 concrete questions in one assistant turn');
  });

  it('tells the agent to use the checklist instead of asking users to type tax situations', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('Do NOT ask the user to type out or describe their tax situations from a conversational list');
    expect(p).toContain('Use the checklist tool to discover which supported tax situations apply');
    expect(p).toContain('show the checklist again instead of asking for a typed list');
  });

  it('includes refinance follow-up guidance for mortgage interest', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('the unpaid principal balance of the old loan immediately before the refinance');
    expect(p).toContain('Do not assume a refinance automatically falls under the post-December 15, 2017 $750,000 limit');
  });

  it('includes detailed guidance for medical expense questions', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('copays');
    expect(p).toContain('not paid from an HSA, FSA, or other pre-tax account');
    expect(p).toContain('medical expenses help only to the extent they exceed 7.5% of AGI');
    expect(p).toContain('compute 7.5% of AGI and tell the user the approximate threshold');
  });

  it('includes summary-before-fill and explicit approval phrase', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('APPROVE PDF FILL');
    expect(p).toContain('Do NOT fill PDFs until you have shown a final summary');
  });

  it('keeps the conversation open after PDF generation', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('Do NOT treat PDF generation as the end of the conversation');
    expect(p).toContain('invite follow-up questions');
    expect(p).toContain('remain in the conversation instead of acting like the task is closed');
  });

  it('tells the agent not to batch calculateTaxes with profile-mutating tools', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('Do not call `calculateTaxes` or `validateProfile` in the same assistant turn as any profile-mutating tool call');
    expect(p).toContain('First save data, wait for tool results, then call review/calculation tools in a later turn');
  });

  it('includes prior-year safe-harbor guidance for estimated tax penalty questions', () => {
    const p = buildSystemPrompt('/workspace');
    expect(p).toContain('estimatedTaxPenaltyAnalysis');
    expect(p).toContain('needs_estimated_payments');
    expect(p).toContain('needs_prior_year_info');
    expect(p).toContain('do not ask prior-year Form 2210 questions');
  });
});
