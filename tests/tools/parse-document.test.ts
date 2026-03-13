import { describe, it, expect } from 'vitest';
import { createParseDocumentTool } from '../../src/tools/parse-document.js';

describe('createParseDocumentTool', () => {
  it('creates a tool with the correct name', () => {
    const mockModel = {} as any;
    const tool = createParseDocumentTool(mockModel, '/tmp/test-workspace');
    expect(tool.name).toBe('parseDocument');
  });
});
