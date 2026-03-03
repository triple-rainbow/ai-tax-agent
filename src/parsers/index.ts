import type { LLMProvider } from '../llm/provider.js';
import { readDocumentFile } from './file-reader.js';
import { classifyDocument } from './classifier.js';
import { extractDocumentData } from './extractor.js';
import { validateW2, validateInterest1099, validateDividend1099, validateSelfEmployment, validateSSN } from './validators.js';
import { computeFileHash, loadCachedResult, saveCachedResult } from './cache.js';

export { buildClassificationPrompt, parseClassificationResponse, classifyDocument } from './classifier.js';
export { buildExtractionPrompt, extractDocumentData } from './extractor.js';
export { readPDF } from './pdf-reader.js';
export { readDocumentFile } from './file-reader.js';
export { validateSSN, validateW2, validateInterest1099, validateDividend1099, validateSelfEmployment } from './validators.js';

export interface ParseDocumentResult {
  documentType: string;
  confidence: number;
  data: unknown;
  validationErrors: string[];
}

type ValidatorFn = (data: Record<string, unknown>) => string[];

const validators: Record<string, ValidatorFn> = {
  'W-2': (data) => validateW2(data as { wages: number; federalWithheld: number }),
  '1099-INT': (data) => validateInterest1099(data as { interestIncome: number; federalWithheld?: number }),
  '1099-DIV': (data) =>
    validateDividend1099(
      data as { ordinaryDividends: number; qualifiedDividends?: number; federalWithheld?: number },
    ),
  '1099-NEC': (data) =>
    validateSelfEmployment(data as { nonemployeeCompensation: number; federalWithheld?: number }),
};

function log(message: string): void {
  console.log(`    ${message}`);
}

/**
 * Top-level document parsing pipeline:
 * readFile -> classify -> extract -> validate
 */
export async function parseDocument(
  llm: LLMProvider,
  filePath: string,
  cacheDir?: string,
): Promise<ParseDocumentResult> {
  // 0. Check cache
  if (cacheDir) {
    const hash = await computeFileHash(filePath);
    const cached = await loadCachedResult(cacheDir, hash);
    if (cached) {
      log('Cache hit — returning cached result');
      return cached;
    }
    log('Cache miss — running LLM pipeline');
  }

  // 1. Read the file
  const fileResult = await readDocumentFile(filePath);
  if (fileResult.isImage) {
    log(`Processing as image/PDF (${fileResult.mimeType}) — using vision API`);
  } else {
    const textLen = typeof fileResult.content === 'string' ? fileResult.content.length : 0;
    log(`Processing as text (${textLen} chars) — using text API`);
  }

  // 2. Classify the document
  log('Classifying document...');
  const classification = await classifyDocument(
    llm,
    fileResult.content,
    fileResult.isImage ? fileResult.mimeType : undefined,
  );

  // 3. Extract structured data
  log(`Extracting ${classification.documentType} data...`);
  const data = await extractDocumentData(
    llm,
    classification.documentType,
    fileResult.content,
    fileResult.isImage ? fileResult.mimeType : undefined,
  );

  // 4. Validate
  let validationErrors: string[] = [];
  const validator = validators[classification.documentType];
  if (validator && data && typeof data === 'object') {
    validationErrors = validator(data as Record<string, unknown>);
  }

  // SSN validation: skip if SSN was redacted/removed or not present
  if (data && typeof data === 'object' && 'employee' in (data as Record<string, unknown>)) {
    const employee = (data as Record<string, { ssn?: string }>).employee;
    if (employee?.ssn && employee.ssn !== '[SSN-REMOVED]' && !validateSSN(employee.ssn)) {
      validationErrors.push('Invalid SSN format');
    }
  }

  const result: ParseDocumentResult = {
    documentType: classification.documentType,
    confidence: classification.confidence,
    data,
    validationErrors,
  };

  // Save to cache
  if (cacheDir) {
    const hash = await computeFileHash(filePath);
    await saveCachedResult(cacheDir, hash, result);
  }

  return result;
}
