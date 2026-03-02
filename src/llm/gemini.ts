import { GoogleGenerativeAI } from '@google/generative-ai';
import { LLMProvider } from './provider.js';

export class GeminiProvider implements LLMProvider {
  public readonly name = 'gemini';
  private client: GoogleGenerativeAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenerativeAI(apiKey);
  }

  async complete(prompt: string): Promise<string> {
    const model = this.client.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const result = await model.generateContent(prompt);
    return result.response.text();
  }

  async completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string> {
    const model = this.client.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const base64 = image.toString('base64');

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: base64,
          mimeType,
        },
      },
    ]);

    return result.response.text();
  }
}
