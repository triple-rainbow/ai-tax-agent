import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createChatModel } from '../../src/agent/model.js';

describe('createChatModel', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('throws when LLM_PROVIDER is not set', () => {
    delete process.env.LLM_PROVIDER;
    expect(() => createChatModel()).toThrow('LLM_PROVIDER');
  });

  it('throws when API key is not set for the provider', () => {
    process.env.LLM_PROVIDER = 'claude';
    delete process.env.ANTHROPIC_API_KEY;
    expect(() => createChatModel()).toThrow('ANTHROPIC_API_KEY');
  });

  it('throws for unsupported provider', () => {
    process.env.LLM_PROVIDER = 'cohere';
    expect(() => createChatModel()).toThrow('Unsupported');
  });

  it('creates a claude model when configured', () => {
    process.env.LLM_PROVIDER = 'claude';
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });

  it('creates an openai model when configured', () => {
    process.env.LLM_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });

  it('creates a gemini model when configured', () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });
});
