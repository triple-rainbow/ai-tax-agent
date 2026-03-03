import { LLMProvider } from './provider.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';

export function createLLMProvider(providerName: string, apiKey: string, model?: string): LLMProvider {
  switch (providerName) {
    case 'claude': return new ClaudeProvider(apiKey, model);
    case 'openai': return new OpenAIProvider(apiKey, model);
    case 'gemini': return new GeminiProvider(apiKey, model);
    default: throw new Error(`Unsupported LLM provider: ${providerName}`);
  }
}
