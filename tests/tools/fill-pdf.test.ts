import { describe, it, expect } from 'vitest';
import { fillPDFTool } from '../../src/tools/fill-pdf.js';

describe('fillPDFTool', () => {
  it('has the correct name', () => {
    expect(fillPDFTool.name).toBe('fillPDF');
  });
});
