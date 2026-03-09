import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage } from '@langchain/core/messages';
import { readDocumentFile } from '../parsers/file-reader.js';
import {
  validateW2,
  validateInterest1099,
  validateDividend1099,
  validateSelfEmployment,
} from '../parsers/validators.js';
import { computeFileHash, loadCachedResult, saveCachedResult } from '../parsers/cache.js';
import type { ParseDocumentResult } from '../parsers/index.js';

const SUPPORTED_DOC_TYPES = [
  'W-2', '1099-INT', '1099-DIV', '1099-NEC', '1099-B',
  '1099-R', 'SSA-1099', '1098-T', '1040-ES', 'prior-return', 'unknown',
] as const;

const validators: Record<string, (data: Record<string, unknown>) => string[]> = {
  'W-2': (data) => validateW2(data as { wages: number; federalWithheld: number }),
  '1099-INT': (data) => validateInterest1099(data as { interestIncome: number; federalWithheld?: number }),
  '1099-DIV': (data) => validateDividend1099(data as { ordinaryDividends: number; qualifiedDividends?: number; federalWithheld?: number }),
  '1099-NEC': (data) => validateSelfEmployment(data as { nonemployeeCompensation: number; federalWithheld?: number }),
};

export function createParseDocumentTool(model: BaseChatModel) {
  return tool(
    async ({ filePath, cacheDir }): Promise<string> => {
      try {
        // Check cache
        if (cacheDir) {
          const hash = await computeFileHash(filePath);
          const cached = await loadCachedResult(cacheDir, hash);
          if (cached) {
            return JSON.stringify({ cached: true, ...cached });
          }
        }

        // Read the file
        const fileResult = await readDocumentFile(filePath);

        // Build classification + extraction prompt
        const prompt = `You are a tax document classifier and data extractor.

Classify this document as one of: ${SUPPORTED_DOC_TYPES.join(', ')}

Then extract all structured data from it.

Respond with JSON only:
{
  "documentType": "<type>",
  "confidence": <0-1>,
  "data": { ... extracted fields ... }
}

For W-2: extract employer (name, ein, address), employee (name, ssn, address), wages, federalWithheld, socialSecurityWages, socialSecurityTax, medicareWages, medicareTax, stateWages, stateWithheld.
For 1099-INT: extract payerName, interestIncome, earlyWithdrawalPenalty, federalWithheld.
For 1099-DIV: extract payerName, ordinaryDividends, qualifiedDividends, capitalGainDistributions, federalWithheld.
For 1099-NEC: extract payerName, nonemployeeCompensation, federalWithheld.
For 1099-B: extract transactions array with description, dateAcquired, dateSold, proceeds, costBasis, gainLoss, shortOrLongTerm.
For 1099-R: extract payerName, grossDistribution, taxableAmount, taxableAmountNotDetermined, distributionCode, isIRA, federalWithheld.
For SSA-1099: extract totalBenefits, voluntaryWithheld.
For 1098-T: extract institutionName, qualifiedExpenses, scholarships, studentName, yearOfStudy, isHalfTime.
For 1040-ES: extract taxYear, quarter, paymentAmount.
For prior-return: extract taxYear, agi, totalTax, totalWithheld, refundOrOwed.`;

        let response;
        if (fileResult.isImage) {
          response = await model.invoke([
            new HumanMessage({
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${fileResult.mimeType};base64,${(fileResult.content as Buffer).toString('base64')}` } },
              ],
            }),
          ]);
        } else {
          response = await model.invoke([
            new HumanMessage({
              content: `${prompt}\n\nDocument content:\n${fileResult.content}`,
            }),
          ]);
        }

        const text = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          return JSON.stringify({ error: 'Failed to parse LLM response as JSON' });
        }

        const parsed = JSON.parse(jsonMatch[0]);

        // Validate
        let validationErrors: string[] = [];
        const validator = validators[parsed.documentType];
        if (validator && parsed.data) {
          validationErrors = validator(parsed.data);
        }

        const result: ParseDocumentResult = {
          documentType: parsed.documentType,
          confidence: parsed.confidence,
          data: parsed.data,
          validationErrors,
        };

        // Save cache
        if (cacheDir) {
          const hash = await computeFileHash(filePath);
          await saveCachedResult(cacheDir, hash, result);
        }

        return JSON.stringify(result);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return JSON.stringify({ error: `Failed to parse document: ${message}` });
      }
    },
    {
      name: 'parseDocument',
      description: 'Classify and extract structured data from a tax document (PDF, image, or text file). Returns JSON with documentType, confidence, data, and validationErrors.',
      schema: z.object({
        filePath: z.string().describe('Absolute path to the document file'),
        cacheDir: z.string().optional().describe('Optional cache directory path for caching results'),
      }),
    },
  );
}
