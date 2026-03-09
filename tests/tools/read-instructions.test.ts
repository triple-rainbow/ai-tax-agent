import { describe, it, expect } from 'vitest';
import { readInstructionsTool } from '../../src/tools/read-instructions.js';

describe('readInstructionsTool', () => {
  it('has the correct name', () => {
    expect(readInstructionsTool.name).toBe('readInstructions');
  });

  it('returns error for missing file', async () => {
    const result = await readInstructionsTool.invoke({ pdfPath: '/nonexistent/file.pdf', pageStart: 1 });
    const parsed = JSON.parse(result);
    expect(parsed.error).toBeTruthy();
  });
});
