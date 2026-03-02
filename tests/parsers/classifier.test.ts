import { describe, it, expect } from 'vitest';
import { buildClassificationPrompt, parseClassificationResponse } from '../../src/parsers/classifier.js';

describe('classifier', () => {
  it('builds a classification prompt', () => {
    const prompt = buildClassificationPrompt('sample document text');
    expect(prompt).toContain('W-2');
    expect(prompt).toContain('1099-INT');
    expect(prompt).toContain('sample document text');
  });

  it('parses a valid classification response', () => {
    const result = parseClassificationResponse('{"documentType": "W-2", "confidence": 0.95}');
    expect(result.documentType).toBe('W-2');
    expect(result.confidence).toBe(0.95);
  });

  it('returns unknown for unparseable response', () => {
    const result = parseClassificationResponse('garbage text');
    expect(result.documentType).toBe('unknown');
  });
});
