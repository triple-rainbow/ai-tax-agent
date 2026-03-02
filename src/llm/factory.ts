import { LLMProvider } from './provider.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';

export function createLLMProvider(providerName: string, apiKey: string): LLMProvider {
  switch (providerName) {
    case 'claude': return new ClaudeProvider(apiKey);
    case 'openai': return new OpenAIProvider(apiKey);
    case 'gemini': return new GeminiProvider(apiKey);
    default: throw new Error(`Unsupported LLM provider: ${providerName}`);
  }
}
