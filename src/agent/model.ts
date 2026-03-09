import { ChatAnthropic } from '@langchain/anthropic';
import { ChatOpenAI } from '@langchain/openai';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';

interface ProviderConfig {
  envKey: string;
  factory: (apiKey: string, model?: string) => BaseChatModel;
}

const PROVIDERS: Record<string, ProviderConfig> = {
  claude: {
    envKey: 'ANTHROPIC_API_KEY',
    factory: (apiKey, model) =>
      new ChatAnthropic({ anthropicApiKey: apiKey, model: model ?? 'claude-sonnet-4-20250514' }),
  },
  openai: {
    envKey: 'OPENAI_API_KEY',
    factory: (apiKey, model) =>
      new ChatOpenAI({ openAIApiKey: apiKey, model: model ?? 'gpt-4o' }),
  },
  gemini: {
    envKey: 'GEMINI_API_KEY',
    factory: (apiKey, model) =>
      new ChatGoogleGenerativeAI({ apiKey, model: model ?? 'gemini-2.0-flash' }),
  },
};

export function createChatModel(): BaseChatModel {
  const providerName = process.env.LLM_PROVIDER;
  if (!providerName) {
    throw new Error('LLM_PROVIDER environment variable is not set. Expected "claude", "openai", or "gemini".');
  }

  const config = PROVIDERS[providerName];
  if (!config) {
    throw new Error(`Unsupported LLM_PROVIDER: ${providerName}. Expected "claude", "openai", or "gemini".`);
  }

  const apiKey = process.env[config.envKey];
  if (!apiKey) {
    throw new Error(`${config.envKey} environment variable is not set.`);
  }

  const model = process.env.LLM_MODEL || undefined;
  return config.factory(apiKey, model);
}
