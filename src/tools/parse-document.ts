import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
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
import path from 'path';

const SUPPORTED_DOC_TYPES = [
  'W-2', '1099-INT', '1099-DIV', '1099-NEC', '1099-B',
  '1099-R', 'SSA-1099', '1098-T', '1040-ES', 'prior-return', 'unknown',
] as const;

// Redact SSN patterns from text before sending to LLM.
// Matches XXX-XX-XXXX, XXX XX XXXX, and XXXXXXXXX formats.
// Skips invalid SSN area codes (000, 666, 900-999) and EINs (XX-XXXXXXX).

function isValidSSNArea(area: string): boolean {
  if (area === '000' || area === '666') return false;
  if (parseInt(area) >= 900) return false;
  return true;
}

export function redactSSNs(text: string): string {
  let result = text;
  // Dashed format: 123-45-6789 (but not EIN format XX-XXXXXXX)
  result = result.replace(/\b(\d{3})-(\d{2})-(\d{4})\b/g, (match, area) => {
    return isValidSSNArea(area) ? '***-**-****' : match;
  });
  // Spaced format: 123 45 6789
  result = result.replace(/\b(\d{3})\s(\d{2})\s(\d{4})\b/g, (match, area) => {
    return isValidSSNArea(area) ? '***-**-****' : match;
  });
  // 9 consecutive digits, not preceded/followed by more digits or dashes
  result = result.replace(/(?<![0-9-])\b(\d{9})\b(?![0-9-])/g, (match) => {
    const area = match.substring(0, 3);
    return isValidSSNArea(area) ? '***-**-****' : match;
  });
  return result;
}

const validators: Record<string, (data: Record<string, unknown>) => string[]> = {
  'W-2': (data) => validateW2(data as { wages: number; federalWithheld: number }),
  '1099-INT': (data) => validateInterest1099(data as { interestIncome: number; federalWithheld?: number }),
  '1099-DIV': (data) => validateDividend1099(data as { ordinaryDividends: number; qualifiedDividends?: number; federalWithheld?: number }),
  '1099-NEC': (data) => validateSelfEmployment(data as { nonemployeeCompensation: number; federalWithheld?: number }),
};

export function createParseDocumentTool(model: BaseChatModel, workspacePath: string) {
  const cacheDir = path.join(workspacePath, '.cache');

  return tool(
    async ({ filePath }): Promise<string> => {
      try {
        const fileName = path.basename(filePath);
        console.log(`\n📄 Parsing document: ${fileName} (${filePath})`);

        // Ensure cache dir exists
        await fs.mkdir(cacheDir, { recursive: true });

        // Check cache
        const hash = await computeFileHash(filePath);
        const cached = await loadCachedResult(cacheDir, hash);
        if (cached) {
          console.log(`  ↳ Cache hit for ${fileName} (type: ${(cached as any).documentType})`);
          return JSON.stringify({ cached: true, ...cached });
        }

        // Read the file
        const fileResult = await readDocumentFile(filePath);

        // Redact SSNs from text content before sending to LLM
        if (!fileResult.isImage && typeof fileResult.content === 'string') {
          const redacted = redactSSNs(fileResult.content);
          if (redacted !== fileResult.content) {
            console.log(`  ↳ Redacted SSN(s) from document text`);
            fileResult.content = redacted;
          }
        }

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

IMPORTANT: For every document type, include a "rawBoxes" field in data: a flat object mapping every visible box/field label to its content as a string (e.g. {"1": "52000.00", "2": "8500.00"}). This ensures no information is lost even if a typed field is missing. Do NOT include SSNs in rawBoxes — they have been redacted for privacy.

For W-2: extract employer (name, ein, address), employee (name, address), wages, federalWithheld, socialSecurityWages, socialSecurityTax, medicareWages, medicareTax, socialSecurityTips (box 7), allocatedTips (box 8), dependentCareBenefits (box 10), nonqualifiedPlans (box 11), box12 as array of {code, amount} for each entry (e.g. code "D" for 401k deferrals, "W" for HSA, "DD" for health coverage cost, "E" for 403b, "G" for 457b, "AA" for Roth 401k, "BB" for Roth 403b), statutoryEmployee/retirementPlan/thirdPartySickPay booleans (box 13 checkboxes), other (box 14 text), stateWages, stateWithheld.
For 1099-INT: extract payerName, interestIncome, earlyWithdrawalPenalty, federalWithheld.
For 1099-DIV: extract payerName, ordinaryDividends, qualifiedDividends, capitalGainDistributions, federalWithheld.
For 1099-NEC: extract payerName, nonemployeeCompensation, federalWithheld.
For 1099-B: extract transactions array with description, dateAcquired, dateSold, proceeds, costBasis, gainLoss, shortOrLongTerm.
For 1099-R: extract payerName, recipientName, grossDistribution, taxableAmount, taxableAmountNotDetermined, distributionCode, isIRA, iraType ("traditional" or "roth" if discernible), convertedToRoth (true only if the document clearly indicates a Roth conversion), federalWithheld.
For SSA-1099: extract totalBenefits, voluntaryWithheld.
For 1098-T: extract institutionName, qualifiedExpenses, scholarships, studentName, yearOfStudy, isHalfTime.
For 1040-ES: extract taxYear, quarter, paymentAmount.
For prior-return: extract taxYear, agi, totalTax, totalWithheld, refundOrOwed.
For unknown: extract formTitle (the form name/number as printed on the document), formYear (tax year if visible), and rawBoxes mapping every visible box/field label to its content as a string. This allows the data to be used later without asking the user.`;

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
        console.log(`  ↳ Classified as: ${result.documentType} (confidence: ${result.confidence})${validationErrors.length ? ` ⚠ ${validationErrors.length} validation error(s)` : ' ✓'}`);

        // Save to cache
        await saveCachedResult(cacheDir, hash, result);
        console.log(`  ↳ Cached result for ${fileName}`);

        return JSON.stringify(result);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return JSON.stringify({ error: `Failed to parse document: ${message}` });
      }
    },
    {
      name: 'parseDocument',
      description: 'Classify and extract structured data from a tax document (PDF, image, or text file). Returns JSON with documentType, confidence, data, and validationErrors. Results are automatically cached.',
      schema: z.object({
        filePath: z.string().describe('Absolute path to the document file'),
      }),
    },
  );
}
