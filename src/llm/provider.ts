export interface LLMProvider {
  name: string;
  complete(prompt: string): Promise<string>;
  completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string>;
}
