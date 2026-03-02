import { z } from 'zod';
import type { LLMProvider } from '../llm/provider.js';
import {
  W2DataSchema,
  Interest1099DataSchema,
  Dividend1099DataSchema,
  SelfEmploymentDataSchema,
  CapitalGainsDataSchema,
  PriorReturnDataSchema,
} from '../models/tax-documents.js';

const schemaMap: Record<string, z.ZodType<unknown>> = {
  'W-2': W2DataSchema,
  '1099-INT': Interest1099DataSchema,
  '1099-DIV': Dividend1099DataSchema,
  '1099-NEC': SelfEmploymentDataSchema,
  '1099-B': CapitalGainsDataSchema,
  'Prior Return': PriorReturnDataSchema,
};

const fieldDescriptions: Record<string, string> = {
  'W-2': `{
  "employer": { "name": string, "ein": string, "address": string },
  "employee": { "name": string, "ssn": string, "address": string },
  "wages": number (Box 1),
  "federalWithheld": number (Box 2),
  "socialSecurityWages": number (Box 3),
  "socialSecurityTax": number (Box 4),
  "medicareWages": number (Box 5),
  "medicareTax": number (Box 6),
  "stateWages": number (optional),
  "stateWithheld": number (optional)
}`,
  '1099-INT': `{
  "payerName": string,
  "interestIncome": number,
  "earlyWithdrawalPenalty": number (optional),
  "federalWithheld": number (optional)
}`,
  '1099-DIV': `{
  "payerName": string,
  "ordinaryDividends": number,
  "qualifiedDividends": number (optional),
  "capitalGainDistributions": number (optional),
  "federalWithheld": number (optional)
}`,
  '1099-NEC': `{
  "payerName": string,
  "nonemployeeCompensation": number,
  "federalWithheld": number (optional)
}`,
  '1099-B': `{
  "transactions": [
    {
      "description": string,
      "dateAcquired": string,
      "dateSold": string,
      "proceeds": number,
      "costBasis": number,
      "gainLoss": number,
      "shortOrLongTerm": "short" | "long"
    }
  ]
}`,
  'Prior Return': `{
  "taxYear": number,
  "agi": number,
  "totalTax": number,
  "totalWithheld": number,
  "refundOrOwed": number
}`,
};

export function buildExtractionPrompt(documentType: string, textContent: string): string {
  const fields = fieldDescriptions[documentType] ?? 'Extract all relevant fields as JSON.';
  return `You are a tax document data extractor. Extract data from the following ${documentType} document.

Return the data as JSON matching this exact schema:
${fields}

Respond with JSON only, no other text.

Document text:
${textContent}`;
}

export async function extractDocumentData(
  llm: LLMProvider,
  documentType: string,
  content: string | Buffer,
  mimeType?: string,
): Promise<unknown> {
  const isImage =
    mimeType !== undefined &&
    (mimeType.startsWith('image/') || mimeType === 'application/pdf');

  let response: string;
  if (isImage && Buffer.isBuffer(content)) {
    const prompt = buildExtractionPrompt(documentType, '[See attached image/document]');
    response = await llm.completeWithImage(prompt, content, mimeType!);
  } else {
    const text = Buffer.isBuffer(content) ? content.toString('utf-8') : content;
    const prompt = buildExtractionPrompt(documentType, text);
    response = await llm.complete(prompt);
  }

  // Parse JSON from response
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`Failed to extract JSON from LLM response for ${documentType}`);
  }

  const parsed = JSON.parse(jsonMatch[0]);

  // Validate against Zod schema if available
  const schema = schemaMap[documentType];
  if (schema) {
    return schema.parse(parsed);
  }

  return parsed;
}
