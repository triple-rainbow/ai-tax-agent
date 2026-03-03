import type { LLMProvider } from '../llm/provider.js';
import { redactSSNs } from '../security/index.js';
import { logLLMResponse } from '../cli/logger.js';

const SUPPORTED_TYPES = [
  'W-2',
  '1099-INT',
  '1099-DIV',
  '1099-NEC',
  '1099-B',
  '1040-ES',
  'Prior Return',
] as const;

export interface ClassificationResult {
  documentType: string;
  confidence: number;
}

export function buildClassificationPrompt(textContent: string): string {
  return `You are a tax document classifier. Classify the following document as one of these types:
${SUPPORTED_TYPES.map((t) => `- ${t}`).join('\n')}

Respond with JSON only, no other text:
{"documentType": "<type>", "confidence": <0-1>}

If you cannot determine the document type, use "unknown" with confidence 0.

Document text:
${textContent}`;
}

export function parseClassificationResponse(response: string): ClassificationResult {
  try {
    // Try to extract JSON from the response (may be wrapped in markdown code blocks)
    const jsonMatch = response.match(/\{[\s\S]*?\}/);
    if (!jsonMatch) {
      return { documentType: 'unknown', confidence: 0 };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    if (
      typeof parsed.documentType === 'string' &&
      typeof parsed.confidence === 'number'
    ) {
      return {
        documentType: parsed.documentType,
        confidence: parsed.confidence,
      };
    }
    return { documentType: 'unknown', confidence: 0 };
  } catch {
    return { documentType: 'unknown', confidence: 0 };
  }
}

export async function classifyDocument(
  llm: LLMProvider,
  content: string | Buffer,
  mimeType?: string,
): Promise<ClassificationResult> {
  const isImage =
    mimeType !== undefined &&
    (mimeType.startsWith('image/') || mimeType === 'application/pdf');

  let response: string;
  if (isImage && Buffer.isBuffer(content)) {
    const prompt = buildClassificationPrompt('[See attached image/document]');
    response = await llm.completeWithImage(prompt, content, mimeType!);
  } else {
    const text = Buffer.isBuffer(content) ? content.toString('utf-8') : content;
    const { redactedText, redactions } = redactSSNs(text);
    if (redactions.length > 0) {
      console.log(`    SSN protection: redacted ${redactions.length} SSN(s) from text before classification`);
    }
    const prompt = buildClassificationPrompt(redactedText);
    response = await llm.complete(prompt);
  }

  logLLMResponse('classification', response);
  return parseClassificationResponse(response);
}
