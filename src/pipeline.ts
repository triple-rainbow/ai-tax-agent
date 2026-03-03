import fs from 'fs/promises';
import path from 'path';
import { createLLMProvider } from './llm/factory.js';
import { parseDocument } from './parsers/index.js';
import { normalizeProfile } from './normalizer/index.js';
import { calculateTaxReturn } from './calculator/index.js';
import { fillAllForms } from './filler/index.js';
import { askUser } from './cli/prompts.js';
import type { LLMProvider } from './llm/provider.js';

function log(message: string): void {
  console.log(`  ${message}`);
}

function logHeader(stage: string): void {
  console.log('');
  console.log(`--- ${stage} ---`);
}

/**
 * Reads LLM_PROVIDER and the corresponding API key from process.env,
 * then creates and returns an LLMProvider instance.
 */
export function createLLMProviderFromEnv(): LLMProvider {
  const providerName = process.env.LLM_PROVIDER;
  if (!providerName) {
    throw new Error('LLM_PROVIDER environment variable is not set. Expected "claude", "openai", or "gemini".');
  }

  const keyMap: Record<string, string> = {
    claude: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
  };

  const keyEnvVar = keyMap[providerName];
  if (!keyEnvVar) {
    throw new Error(`Unsupported LLM_PROVIDER: ${providerName}. Expected "claude", "openai", or "gemini".`);
  }

  const apiKey = process.env[keyEnvVar];
  if (!apiKey) {
    throw new Error(`${keyEnvVar} environment variable is not set.`);
  }

  const model = process.env.LLM_MODEL || undefined;
  return createLLMProvider(providerName, apiKey, model);
}

/**
 * Scans the documents/ subdirectory of the workspace and returns absolute file paths.
 */
export async function scanDocuments(workspacePath: string): Promise<string[]> {
  const docsDir = path.join(workspacePath, 'documents');
  const entries = await fs.readdir(docsDir, { withFileTypes: true });
  return entries
    .filter(e => e.isFile())
    .map(e => path.join(docsDir, e.name));
}

/**
 * Runs the full tax-filing pipeline:
 * 1. Load LLM provider from env
 * 2. Scan documents
 * 3. Parse each document
 * 4. Normalize into a TaxpayerProfile (with user Q&A)
 * 5. Calculate the tax return
 * 6. Fill IRS PDF forms
 * 7. Print summary
 */
export async function runPipeline(workspacePath: string, formsDir?: string): Promise<void> {
  logHeader('Configuration');

  // 1. Load config (LLM provider from env)
  const llm = createLLMProviderFromEnv();
  const providerName = process.env.LLM_PROVIDER!;
  const modelName = process.env.LLM_MODEL || '(default)';
  log(`LLM provider: ${providerName}`);
  log(`LLM model: ${modelName}`);
  log(`Workspace: ${path.resolve(workspacePath)}`);

  // 2. Scan documents/ directory
  logHeader('Stage 1: Document Parsing');
  const docFiles = await scanDocuments(workspacePath);
  log(`Found ${docFiles.length} document(s) in ${workspacePath}/documents/`);

  // Set up cache directory
  const cacheDir = path.join(workspacePath, '.cache');
  await fs.mkdir(cacheDir, { recursive: true });
  log(`Cache directory: ${path.resolve(cacheDir)}`);

  // 3. Stage 1: Parse each document
  const parsedDocs = [];
  for (const file of docFiles) {
    console.log('');
    log(`File: ${path.basename(file)}`);
    const result = await parseDocument(llm, file, cacheDir);
    log(`  Classified as: ${result.documentType} (confidence: ${(result.confidence * 100).toFixed(0)}%)`);
    if (result.validationErrors.length > 0) {
      log(`  Validation warnings: ${result.validationErrors.join('; ')}`);
    } else {
      log(`  Validation: passed`);
    }
    parsedDocs.push({
      documentType: result.documentType,
      data: result.data as Record<string, any>,
      validationErrors: result.validationErrors,
    });
  }

  // 4. Stage 2: Normalize + Q&A
  logHeader('Stage 2: Profile Normalization');
  const profile = await normalizeProfile(parsedDocs, llm, askUser);

  // 5. Stage 3: Calculate
  logHeader('Stage 3: Tax Calculation');
  log(`Filing status: ${profile.filingStatus}`);
  log(`Tax year: ${profile.taxYear}`);
  const taxResult = calculateTaxReturn(profile);
  log(`Total income: $${taxResult.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line9')?.value.toLocaleString('en-US', { minimumFractionDigits: 2 }) ?? '0.00'}`);
  log(`Total tax: $${taxResult.totalTax.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  log(`Total withheld: $${taxResult.totalWithheld.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  if (taxResult.totalRefundOrOwed >= 0) {
    log(`Refund: $${taxResult.totalRefundOrOwed.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  } else {
    log(`Amount owed: $${(-taxResult.totalRefundOrOwed).toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  }
  log(`Forms computed: ${taxResult.forms.map(f => f.formId).join(', ')}`);

  // 6. Stage 4: Fill PDFs
  logHeader('Stage 4: PDF Filling');
  const resolvedFormsDir = formsDir ?? path.join(workspacePath, 'forms');
  log(`Forms directory: ${path.resolve(resolvedFormsDir)}`);
  const fillResult = await fillAllForms(taxResult, workspacePath, resolvedFormsDir, profile.filingStatus);
  log(`Output directory: ${path.resolve(fillResult.outputDir)}`);
  log(`Files written: ${fillResult.files.length}`);
  for (const file of fillResult.files) {
    log(`  ${path.basename(file)}`);
  }

  // 7. Print summary
  logHeader('Summary');
  console.log(taxResult.summary);
}
