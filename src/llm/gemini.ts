import { GoogleGenerativeAI } from '@google/generative-ai';
import { LLMProvider } from './provider.js';

export class GeminiProvider implements LLMProvider {
  public readonly name = 'gemini';
  private client: GoogleGenerativeAI;
  private modelName: string;

  constructor(apiKey: string, model?: string) {
    this.client = new GoogleGenerativeAI(apiKey);
    this.modelName = model ?? 'gemini-2.0-flash';
  }

  async complete(prompt: string): Promise<string> {
    const model = this.client.getGenerativeModel({ model: this.modelName });
    const result = await model.generateContent(prompt);
    return result.response.text();
  }

  async completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string> {
    const model = this.client.getGenerativeModel({ model: this.modelName });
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
