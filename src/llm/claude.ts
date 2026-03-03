import Anthropic from '@anthropic-ai/sdk';
import { LLMProvider } from './provider.js';

export class ClaudeProvider implements LLMProvider {
  public readonly name = 'claude';
  private client: Anthropic;
  private modelName: string;

  constructor(apiKey: string, model?: string) {
    this.client = new Anthropic({ apiKey });
    this.modelName = model ?? 'claude-sonnet-4-20250514';
  }

  async complete(prompt: string): Promise<string> {
    const response = await this.client.messages.create({
      model: this.modelName,
      max_tokens: 4096,
      messages: [{ role: 'user', content: prompt }],
    });

    const block = response.content[0];
    if (block.type === 'text') {
      return block.text;
    }
    throw new Error('Unexpected response type from Claude');
  }

  async completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string> {
    const base64 = image.toString('base64');
    const response = await this.client.messages.create({
      model: this.modelName,
      max_tokens: 4096,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp',
                data: base64,
              },
            },
            { type: 'text', text: prompt },
          ],
        },
      ],
    });

    const block = response.content[0];
    if (block.type === 'text') {
      return block.text;
    }
    throw new Error('Unexpected response type from Claude');
  }
}
