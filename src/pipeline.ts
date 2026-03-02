import fs from 'fs/promises';
import path from 'path';
import { createLLMProvider } from './llm/factory.js';
import { parseDocument } from './parsers/index.js';
import { normalizeProfile } from './normalizer/index.js';
import { calculateTaxReturn } from './calculator/index.js';
import { fillAllForms } from './filler/index.js';
import { askUser } from './cli/prompts.js';
import type { LLMProvider } from './llm/provider.js';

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

  return createLLMProvider(providerName, apiKey);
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
export async function runPipeline(workspacePath: string): Promise<void> {
  // 1. Load config (LLM provider from env)
  const llm = createLLMProviderFromEnv();

  // 2. Scan documents/ directory
  const docFiles = await scanDocuments(workspacePath);
  console.log(`Found ${docFiles.length} document(s)`);

  // 3. Stage 1: Parse each document
  const parsedDocs = [];
  for (const file of docFiles) {
    console.log(`Parsing: ${path.basename(file)}`);
    const result = await parseDocument(llm, file);
    parsedDocs.push({
      documentType: result.documentType,
      data: result.data as Record<string, any>,
      validationErrors: result.validationErrors,
    });
  }

  // 4. Stage 2: Normalize + Q&A
  const profile = await normalizeProfile(parsedDocs, llm, askUser);

  // 5. Stage 3: Calculate
  const taxResult = calculateTaxReturn(profile);

  // 6. Stage 4: Fill PDFs
  await fillAllForms(taxResult, workspacePath);

  // 7. Print summary
  console.log(taxResult.summary);
  console.log(`\nOutput written to ${workspacePath}/output/`);
}
