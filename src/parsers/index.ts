export { readPDF } from './pdf-reader.js';
export { readDocumentFile } from './file-reader.js';
export { validateSSN, validateW2, validateInterest1099, validateDividend1099, validateSelfEmployment } from './validators.js';
export { computeFileHash, loadCachedResult, saveCachedResult } from './cache.js';

export interface ParseDocumentResult {
  documentType: string;
  confidence: number;
  data: unknown;
  validationErrors: string[];
}
