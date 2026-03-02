import { describe, it, expect } from 'vitest';
import { createLLMProvider } from '../../src/llm/factory.js';

describe('LLM provider factory', () => {
  it('throws on unsupported provider', () => {
    expect(() => createLLMProvider('unsupported', 'key')).toThrow('Unsupported LLM provider');
  });

  it('creates claude provider', () => {
    const provider = createLLMProvider('claude', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('claude');
  });

  it('creates openai provider', () => {
    const provider = createLLMProvider('openai', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('openai');
  });

  it('creates gemini provider', () => {
    const provider = createLLMProvider('gemini', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('gemini');
  });
});
