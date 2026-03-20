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
  });

  it('includes workspace path', () => {
    expect(buildSystemPrompt('/my/workspace')).toContain('/my/workspace');
  });

  it('includes 1040 reference', () => {
    expect(buildSystemPrompt('/workspace')).toContain('1040 Reference');
  });
});
