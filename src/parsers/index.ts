import type { LLMProvider } from '../llm/provider.js';
import { readDocumentFile } from './file-reader.js';
import { classifyDocument } from './classifier.js';
import { extractDocumentData } from './extractor.js';
import { validateW2, validateInterest1099, validateDividend1099, validateSelfEmployment, validateSSN } from './validators.js';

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

/**
 * Top-level document parsing pipeline:
 * readFile -> classify -> extract -> validate
 */
export async function parseDocument(
  llm: LLMProvider,
  filePath: string,
): Promise<ParseDocumentResult> {
  // 1. Read the file
  const fileResult = await readDocumentFile(filePath);

  // 2. Classify the document
  const classification = await classifyDocument(
    llm,
    fileResult.content,
    fileResult.isImage ? fileResult.mimeType : undefined,
  );

  // 3. Extract structured data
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

  // Also validate SSN if present
  if (data && typeof data === 'object' && 'employee' in (data as Record<string, unknown>)) {
    const employee = (data as Record<string, { ssn?: string }>).employee;
    if (employee?.ssn && !validateSSN(employee.ssn)) {
      validationErrors.push('Invalid SSN format');
    }
  }

  return {
    documentType: classification.documentType,
    confidence: classification.confidence,
    data,
    validationErrors,
  };
}
