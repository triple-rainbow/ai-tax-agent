# Agentic Tax Filing — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the 4-stage pipeline with a single ReAct agent loop using LangGraph, providing a conversational CLI experience for tax filing.

**Architecture:** Single LangGraph `StateGraph` with agent/tools/humanInput nodes. State holds messages, `TaxpayerProfile`, `FilingFormStatus`, and `TaxSituation[]`. Nine tools wrap existing calculator/filler code and add new capabilities. The agent loops until the 1040 is 100% complete with no validation errors and all selected tax situations are processed.

**Tech Stack:** TypeScript, LangGraph (`@langchain/langgraph`), LangChain chat models (`@langchain/anthropic`, `@langchain/openai`, `@langchain/google-genai`), pdf-lib, Inquirer.js, Vitest

**Design Doc:** `docs/plans/2026-03-09-agentic-tax-filing-design.md`

---

### Task 1: Clean Up — Delete Pipeline Code and Old Plans

Remove all files that are being replaced by the new agentic architecture. The retained modules are: `src/calculator/`, `src/filler/`, `src/models/`, `src/security/`, `tax-rules/`, `forms/`.

**Files:**
- Delete: `src/pipeline.ts`
- Delete: `src/normalizer/optimizer.ts`
- Delete: `src/normalizer/profile-builder.ts`
- Delete: `src/normalizer/questions.ts`
- Delete: `src/normalizer/index.ts`
- Delete: `src/parsers/classifier.ts`
- Delete: `src/parsers/extractor.ts`
- Delete: `src/cli/cli.ts`
- Delete: `src/cli/prompts.ts`
- Delete: `src/cli/logger.ts`
- Delete: `src/llm/claude.ts`
- Delete: `src/llm/openai.ts`
- Delete: `src/llm/gemini.ts`
- Delete: `src/llm/factory.ts`
- Delete: `src/llm/provider.ts`
- Delete: `src/llm/index.ts`
- Delete: `src/index.ts`
- Delete: `docs/plans/2026-03-01-ai-tax-filing-design.md`
- Delete: `docs/plans/2026-03-01-ai-tax-filing-implementation.md`
- Delete: `tests/e2e/pipeline.test.ts`
- Delete: `tests/llm/factory.test.ts`
- Delete: `tests/normalizer/profile-builder.test.ts`
- Delete: `tests/normalizer/optimizer.test.ts`

**Step 1: Delete the files**

```bash
rm src/pipeline.ts
rm -r src/normalizer
rm src/parsers/classifier.ts src/parsers/extractor.ts
rm -r src/cli
rm -r src/llm
rm src/index.ts
rm docs/plans/2026-03-01-ai-tax-filing-design.md
rm docs/plans/2026-03-01-ai-tax-filing-implementation.md
rm tests/e2e/pipeline.test.ts
rm tests/llm/factory.test.ts
rm -r tests/normalizer
```

**Step 2: Update `src/parsers/index.ts` — remove references to deleted modules**

Remove the re-exports for `classifier.ts` and `extractor.ts`. Keep the `ParseDocumentResult` interface, `parseDocument` function, validators, and other retained exports.

The `parseDocument` function references `classifyDocument` from `./classifier.js` and `extractDocumentData` from `./extractor.js` — these are deleted. Remove the `parseDocument` function for now (it will be reimplemented as a LangGraph tool in Task 5). Keep only the file-reading and validation utilities:

```typescript
export { readPDF } from './pdf-reader.js';
export { readDocumentFile } from './file-reader.js';
export { validateSSN, validateW2, validateInterest1099, validateDividend1099, validateSelfEmployment } from './validators.js';
export { computeFileHash, loadCachedResult, saveCachedResult } from './cache.js';
```

**Step 3: Fix calculator import — `src/calculator/index.ts` imports from `../cli/logger.js`**

The calculator imports `logDetail`, `logSub`, `logFormResult`, `fmtUSD` from the deleted `src/cli/logger.ts`. Move `fmtUSD` into `src/calculator/utils.ts`. Replace the logging calls in `src/calculator/index.ts` with no-ops or remove them — the calculator is a pure function and should not log directly. The agent will handle displaying results.

Create a minimal logger in `src/calculator/logger.ts`:

```typescript
export function logDetail(_message: string): void {}
export function logSub(_message: string): void {}
export function logFormResult(_form: { lineItems: { line: string; value: number; label: string; derivedFrom?: string[] }[] }): void {}
```

Update import in `src/calculator/index.ts`:
```typescript
// Change from:
import { logDetail, logSub, logFormResult, fmtUSD } from '../cli/logger.js';
// To:
import { logDetail, logSub, logFormResult } from './logger.js';
import { fmtUSD } from './utils.js';
```

Add `fmtUSD` to `src/calculator/utils.ts`:
```typescript
export function fmtUSD(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}
```

**Step 4: Swap dependencies in `package.json`**

```bash
npm uninstall @anthropic-ai/sdk openai @google/generative-ai commander
npm install @langchain/langgraph @langchain/anthropic @langchain/openai @langchain/google-genai @langchain/core
```

**Step 5: Verify the retained modules compile**

```bash
npx tsc --noEmit
```

Expected: No errors (there will be no `src/index.ts` yet, but `tsconfig.json` includes `src/` so it compiles whatever is there).

**Step 6: Run retained tests**

```bash
npx vitest run tests/calculator tests/parsers/validators.test.ts tests/parsers/cache.test.ts tests/security tests/tax-rules
```

Expected: All pass.

**Step 7: Commit**

```bash
git add -A
git commit -m "chore: remove pipeline, normalizer, CLI, and LLM modules; swap to LangChain deps"
```

---

### Task 2: Define Agent State

Create the state types that drive the agent loop: `AgentState`, `FilingFormStatus`, `TaxSituation`, and `LineStatus`.

**Files:**
- Create: `src/agent/state.ts`
- Test: `tests/agent/state.test.ts`

**Step 1: Write the test**

```typescript
// tests/agent/state.test.ts
import { describe, it, expect } from 'vitest';
import {
  type TaxSituation,
  type FilingFormStatus,
  type LineStatus,
  DEFAULT_TAX_SITUATIONS,
  createInitialFilingStatus,
  isComplete,
  allSituationsProcessed,
} from '../src/agent/state.js';

describe('TaxSituation', () => {
  it('DEFAULT_TAX_SITUATIONS has all situations unselected and unprocessed', () => {
    for (const s of DEFAULT_TAX_SITUATIONS) {
      expect(s.selected).toBe(false);
      expect(s.processed).toBe(false);
      expect(s.id).toBeTruthy();
      expect(s.label).toBeTruthy();
    }
  });

  it('includes mortgage, donations, SALT, medical, student_loan, educator, hsa, ira_401k, estimated_payments, child_care, home_office, marketplace_insurance', () => {
    const ids = DEFAULT_TAX_SITUATIONS.map(s => s.id);
    expect(ids).toContain('mortgage');
    expect(ids).toContain('donations');
    expect(ids).toContain('salt');
    expect(ids).toContain('medical');
    expect(ids).toContain('student_loan');
    expect(ids).toContain('educator');
    expect(ids).toContain('hsa');
    expect(ids).toContain('ira_401k');
    expect(ids).toContain('estimated_payments');
    expect(ids).toContain('child_care');
    expect(ids).toContain('home_office');
    expect(ids).toContain('marketplace_insurance');
  });
});

describe('FilingFormStatus', () => {
  it('createInitialFilingStatus returns 0% completion', () => {
    const status = createInitialFilingStatus();
    expect(status.completionPct).toBe(0);
    expect(status.validationErrors).toEqual([]);
  });
});

describe('isComplete', () => {
  it('returns false when completionPct < 100', () => {
    const status = createInitialFilingStatus();
    const situations: TaxSituation[] = [];
    expect(isComplete(status, situations, false)).toBe(false);
  });

  it('returns false when there are validation errors', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: ['line 9 mismatch'],
    };
    expect(isComplete(status, [], false)).toBe(false);
  });

  it('returns false when selected situations are not all processed', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: [],
    };
    const situations: TaxSituation[] = [
      { id: 'mortgage', label: 'Mortgage interest', selected: true, processed: false },
    ];
    expect(isComplete(status, situations, false)).toBe(false);
  });

  it('returns false when PDF has not been filled', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: [],
    };
    expect(isComplete(status, [], false)).toBe(false);
  });

  it('returns true when all criteria are met', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: [],
    };
    const situations: TaxSituation[] = [
      { id: 'mortgage', label: 'Mortgage interest', selected: true, processed: true },
    ];
    expect(isComplete(status, situations, true)).toBe(true);
  });

  it('ignores unselected situations', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: [],
    };
    const situations: TaxSituation[] = [
      { id: 'mortgage', label: 'Mortgage interest', selected: false, processed: false },
    ];
    expect(isComplete(status, situations, true)).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/agent/state.test.ts
```

Expected: FAIL — module not found.

**Step 3: Implement `src/agent/state.ts`**

```typescript
import { Annotation, MessagesAnnotation } from '@langchain/langgraph';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

// --- LineStatus ---

export interface LineStatus {
  line: string;
  label: string;
  status: 'filled' | 'missing' | 'error';
  value?: number;
  error?: string;
}

// --- FilingFormStatus ---

export interface FilingFormStatus {
  form1040: LineStatus[];
  schedules: Record<string, LineStatus[]>;
  completionPct: number;
  validationErrors: string[];
}

export function createInitialFilingStatus(): FilingFormStatus {
  return {
    form1040: [],
    schedules: {},
    completionPct: 0,
    validationErrors: [],
  };
}

// --- TaxSituation ---

export interface TaxSituation {
  id: string;
  label: string;
  relatedSchedule?: string;
  selected: boolean;
  processed: boolean;
}

export const DEFAULT_TAX_SITUATIONS: TaxSituation[] = [
  { id: 'mortgage', label: 'Mortgage interest', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'donations', label: 'Charitable donations', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'salt', label: 'State/local tax payments (SALT)', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'medical', label: 'Medical expenses', relatedSchedule: 'Schedule A', selected: false, processed: false },
  { id: 'student_loan', label: 'Student loan interest', relatedSchedule: 'Schedule 1', selected: false, processed: false },
  { id: 'educator', label: 'Educator expenses', relatedSchedule: 'Schedule 1', selected: false, processed: false },
  { id: 'hsa', label: 'HSA contributions', selected: false, processed: false },
  { id: 'ira_401k', label: 'IRA/401k contributions', selected: false, processed: false },
  { id: 'estimated_payments', label: 'Estimated tax payments', selected: false, processed: false },
  { id: 'child_care', label: 'Child care expenses', selected: false, processed: false },
  { id: 'home_office', label: 'Home office (self-employed)', relatedSchedule: 'Schedule C', selected: false, processed: false },
  { id: 'marketplace_insurance', label: 'Health insurance via marketplace', selected: false, processed: false },
];

// --- Completion checks ---

export function allSituationsProcessed(situations: TaxSituation[]): boolean {
  return situations.filter(s => s.selected).every(s => s.processed);
}

export function isComplete(
  filingStatus: FilingFormStatus,
  taxSituations: TaxSituation[],
  pdfFilled: boolean,
): boolean {
  return (
    filingStatus.completionPct === 100 &&
    filingStatus.validationErrors.length === 0 &&
    allSituationsProcessed(taxSituations) &&
    pdfFilled
  );
}

// --- Agent State Annotation ---

export const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  taxpayerProfile: Annotation<Partial<TaxpayerProfile>>({
    default: () => ({}),
    reducer: (prev, next) => ({ ...prev, ...next }),
  }),
  filingStatus: Annotation<FilingFormStatus>({
    default: createInitialFilingStatus,
    reducer: (_prev, next) => next,
  }),
  taxSituations: Annotation<TaxSituation[]>({
    default: () => [...DEFAULT_TAX_SITUATIONS],
    reducer: (_prev, next) => next,
  }),
  pdfFilled: Annotation<boolean>({
    default: () => false,
    reducer: (_prev, next) => next,
  }),
});
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/agent/state.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/agent/state.ts tests/agent/state.test.ts
git commit -m "feat: add agent state types — FilingFormStatus, TaxSituation, AgentState"
```

---

### Task 3: LLM Model Factory

Create a factory that returns a LangChain `BaseChatModel` based on `LLM_PROVIDER` env var.

**Files:**
- Create: `src/agent/model.ts`
- Test: `tests/agent/model.test.ts`

**Step 1: Write the test**

```typescript
// tests/agent/model.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createChatModel } from '../src/agent/model.js';

describe('createChatModel', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('throws when LLM_PROVIDER is not set', () => {
    delete process.env.LLM_PROVIDER;
    expect(() => createChatModel()).toThrow('LLM_PROVIDER');
  });

  it('throws when API key is not set for the provider', () => {
    process.env.LLM_PROVIDER = 'claude';
    delete process.env.ANTHROPIC_API_KEY;
    expect(() => createChatModel()).toThrow('ANTHROPIC_API_KEY');
  });

  it('throws for unsupported provider', () => {
    process.env.LLM_PROVIDER = 'cohere';
    expect(() => createChatModel()).toThrow('Unsupported');
  });

  it('creates a claude model when configured', () => {
    process.env.LLM_PROVIDER = 'claude';
    process.env.ANTHROPIC_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });

  it('creates an openai model when configured', () => {
    process.env.LLM_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });

  it('creates a gemini model when configured', () => {
    process.env.LLM_PROVIDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-key';
    const model = createChatModel();
    expect(model).toBeDefined();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/agent/model.test.ts
```

Expected: FAIL — module not found.

**Step 3: Implement `src/agent/model.ts`**

```typescript
import { ChatAnthropic } from '@langchain/anthropic';
import { ChatOpenAI } from '@langchain/openai';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';

interface ProviderConfig {
  envKey: string;
  factory: (apiKey: string, model?: string) => BaseChatModel;
}

const PROVIDERS: Record<string, ProviderConfig> = {
  claude: {
    envKey: 'ANTHROPIC_API_KEY',
    factory: (apiKey, model) =>
      new ChatAnthropic({
        anthropicApiKey: apiKey,
        model: model ?? 'claude-sonnet-4-20250514',
      }),
  },
  openai: {
    envKey: 'OPENAI_API_KEY',
    factory: (apiKey, model) =>
      new ChatOpenAI({
        openAIApiKey: apiKey,
        model: model ?? 'gpt-4o',
      }),
  },
  gemini: {
    envKey: 'GEMINI_API_KEY',
    factory: (apiKey, model) =>
      new ChatGoogleGenerativeAI({
        apiKey,
        model: model ?? 'gemini-2.0-flash',
      }),
  },
};

export function createChatModel(): BaseChatModel {
  const providerName = process.env.LLM_PROVIDER;
  if (!providerName) {
    throw new Error('LLM_PROVIDER environment variable is not set. Expected "claude", "openai", or "gemini".');
  }

  const config = PROVIDERS[providerName];
  if (!config) {
    throw new Error(`Unsupported LLM_PROVIDER: ${providerName}. Expected "claude", "openai", or "gemini".`);
  }

  const apiKey = process.env[config.envKey];
  if (!apiKey) {
    throw new Error(`${config.envKey} environment variable is not set.`);
  }

  const model = process.env.LLM_MODEL || undefined;
  return config.factory(apiKey, model);
}
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/agent/model.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/agent/model.ts tests/agent/model.test.ts
git commit -m "feat: add LangChain chat model factory with Claude/OpenAI/Gemini support"
```

---

### Task 4: Tool — scanDocuments

Wraps the workspace directory scan as a LangGraph tool.

**Files:**
- Create: `src/tools/scan-documents.ts`
- Test: `tests/tools/scan-documents.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/scan-documents.test.ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { scanDocumentsTool } from '../src/tools/scan-documents.js';

describe('scanDocumentsTool', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scan-docs-'));
    const docsDir = path.join(tmpDir, 'documents');
    await fs.mkdir(docsDir);
    await fs.writeFile(path.join(docsDir, 'w2.pdf'), 'fake');
    await fs.writeFile(path.join(docsDir, '1099.pdf'), 'fake');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true });
  });

  it('lists files in the documents/ directory', async () => {
    const result = await scanDocumentsTool.invoke({ workspacePath: tmpDir });
    const parsed = JSON.parse(result);
    expect(parsed.files).toHaveLength(2);
    expect(parsed.files.map((f: string) => path.basename(f)).sort()).toEqual(['1099.pdf', 'w2.pdf']);
  });

  it('returns error when documents/ does not exist', async () => {
    const result = await scanDocumentsTool.invoke({ workspacePath: '/nonexistent' });
    const parsed = JSON.parse(result);
    expect(parsed.error).toBeTruthy();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/scan-documents.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/scan-documents.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

export const scanDocumentsTool = tool(
  async ({ workspacePath }): Promise<string> => {
    try {
      const docsDir = path.join(workspacePath, 'documents');
      const entries = await fs.readdir(docsDir, { withFileTypes: true });
      const files = entries
        .filter(e => e.isFile())
        .map(e => path.join(docsDir, e.name));
      return JSON.stringify({ files });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to scan documents: ${err.message}` });
    }
  },
  {
    name: 'scanDocuments',
    description: 'List all files in the workspace documents/ directory. Returns a JSON array of absolute file paths.',
    schema: z.object({
      workspacePath: z.string().describe('Absolute path to the user workspace directory'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/scan-documents.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/scan-documents.ts tests/tools/scan-documents.test.ts
git commit -m "feat: add scanDocuments LangGraph tool"
```

---

### Task 5: Tool — parseDocument

Wraps document classification and extraction as a LangGraph tool. Uses the LLM (via LangChain chat model) to classify the document type and extract structured data.

**Files:**
- Create: `src/tools/parse-document.ts`
- Test: `tests/tools/parse-document.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/parse-document.test.ts
import { describe, it, expect, vi } from 'vitest';
import { createParseDocumentTool } from '../src/tools/parse-document.js';

describe('createParseDocumentTool', () => {
  it('creates a tool with the correct name', () => {
    const mockModel = {} as any;
    const tool = createParseDocumentTool(mockModel);
    expect(tool.name).toBe('parseDocument');
  });
});
```

Note: Full integration tests require an LLM and actual document files. This test verifies the tool can be instantiated. More detailed tests should be added during integration testing.

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/parse-document.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/parse-document.ts`**

This tool reuses the existing `readDocumentFile` function from `src/parsers/file-reader.ts` for reading files, and the validators from `src/parsers/validators.ts`. Classification and extraction are done via structured LLM calls instead of the deleted classifier/extractor modules.

```typescript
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
  validateSSN,
} from '../parsers/validators.js';
import { computeFileHash, loadCachedResult, saveCachedResult } from '../parsers/cache.js';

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

        const result = { ...parsed, validationErrors };

        // Save cache
        if (cacheDir) {
          const hash = await computeFileHash(filePath);
          await saveCachedResult(cacheDir, hash, result);
        }

        return JSON.stringify(result);
      } catch (err: any) {
        return JSON.stringify({ error: `Failed to parse document: ${err.message}` });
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
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/parse-document.test.ts
```

Expected: Pass.

**Step 5: Commit**

```bash
git add src/tools/parse-document.ts tests/tools/parse-document.test.ts
git commit -m "feat: add parseDocument LangGraph tool with LLM classification and extraction"
```

---

### Task 6: Tool — updateProfile

Merges extracted document data into the `TaxpayerProfile` in the agent state.

**Files:**
- Create: `src/tools/update-profile.ts`
- Test: `tests/tools/update-profile.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/update-profile.test.ts
import { describe, it, expect } from 'vitest';
import { mergeProfileData } from '../src/tools/update-profile.js';
import type { TaxpayerProfile } from '../src/models/taxpayer-profile.js';

describe('mergeProfileData', () => {
  it('merges W-2 data into empty profile', () => {
    const profile: Partial<TaxpayerProfile> = {};
    const w2Data = {
      employer: { name: 'Acme', ein: '12-3456789', address: '123 Main St' },
      employee: { name: 'John Doe', address: '456 Oak Ave' },
      wages: 50000,
      federalWithheld: 5000,
      socialSecurityWages: 50000,
      socialSecurityTax: 3100,
      medicareWages: 50000,
      medicareTax: 725,
    };
    const result = mergeProfileData(profile, 'W-2', w2Data);
    expect(result.income?.wages).toHaveLength(1);
    expect(result.income?.wages[0].wages).toBe(50000);
  });

  it('appends second W-2 to existing wages', () => {
    const profile: Partial<TaxpayerProfile> = {
      income: {
        wages: [{ employer: { name: 'A', ein: '1', address: '' }, employee: { name: 'J', address: '' }, wages: 10000, federalWithheld: 1000, socialSecurityWages: 10000, socialSecurityTax: 620, medicareWages: 10000, medicareTax: 145 }],
        interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [],
      },
    };
    const w2Data = { employer: { name: 'B', ein: '2', address: '' }, employee: { name: 'J', address: '' }, wages: 20000, federalWithheld: 2000, socialSecurityWages: 20000, socialSecurityTax: 1240, medicareWages: 20000, medicareTax: 290 };
    const result = mergeProfileData(profile, 'W-2', w2Data);
    expect(result.income?.wages).toHaveLength(2);
  });

  it('merges filing status', () => {
    const profile: Partial<TaxpayerProfile> = {};
    const result = mergeProfileData(profile, 'filingStatus', { filingStatus: 'single' });
    expect(result.filingStatus).toBe('single');
  });

  it('merges 1099-INT data', () => {
    const profile: Partial<TaxpayerProfile> = {};
    const data = { payerName: 'Bank', interestIncome: 500 };
    const result = mergeProfileData(profile, '1099-INT', data);
    expect(result.income?.interest).toHaveLength(1);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/update-profile.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/update-profile.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { TaxpayerProfile, Income } from '../models/taxpayer-profile.js';

function ensureIncome(profile: Partial<TaxpayerProfile>): Income {
  return profile.income ?? {
    wages: [],
    interest: [],
    dividends: [],
    selfEmployment: [],
    capitalGains: [],
    otherIncome: [],
  };
}

export function mergeProfileData(
  profile: Partial<TaxpayerProfile>,
  documentType: string,
  data: Record<string, any>,
): Partial<TaxpayerProfile> {
  const updated = { ...profile };
  const income = ensureIncome(updated);

  switch (documentType) {
    case 'W-2':
      income.wages = [...income.wages, data];
      break;
    case '1099-INT':
      income.interest = [...income.interest, data];
      break;
    case '1099-DIV':
      income.dividends = [...income.dividends, data];
      break;
    case '1099-NEC':
      income.selfEmployment = [...income.selfEmployment, data];
      break;
    case '1099-B':
      income.capitalGains = [...income.capitalGains, data];
      break;
    case '1099-R': {
      if (data.isIRA) {
        income.iraDistributions = [...(income.iraDistributions ?? []), data];
      } else {
        income.pensionAnnuities = [...(income.pensionAnnuities ?? []), data];
      }
      break;
    }
    case 'SSA-1099':
      income.socialSecurity = [...(income.socialSecurity ?? []), data];
      break;
    case 'filingStatus':
      updated.filingStatus = data.filingStatus;
      return updated;
    case 'taxpayerInfo':
      updated.taxpayer = { ...updated.taxpayer, ...data };
      return updated;
    case 'spouseInfo':
      updated.spouse = { ...updated.spouse, ...data };
      return updated;
    case 'dependents':
      updated.dependents = data.dependents ?? [];
      return updated;
    case 'deductions':
      updated.deductions = data;
      return updated;
    case 'estimatedPayments':
      updated.estimatedPayments = data;
      return updated;
    default:
      break;
  }

  updated.income = income;
  return updated;
}

export const updateProfileTool = tool(
  async ({ documentType, data }): Promise<string> => {
    // This tool is a "state updater" — it returns the data to merge.
    // The actual state update happens in the graph node that calls this tool.
    // Here we just validate and return the merge instruction.
    return JSON.stringify({ action: 'updateProfile', documentType, data });
  },
  {
    name: 'updateProfile',
    description: 'Merge extracted data into the TaxpayerProfile. Specify the documentType (W-2, 1099-INT, etc.) and the data object to merge.',
    schema: z.object({
      documentType: z.string().describe('The type of data being merged (W-2, 1099-INT, filingStatus, taxpayerInfo, etc.)'),
      data: z.record(z.any()).describe('The data object to merge into the profile'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/update-profile.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/update-profile.ts tests/tools/update-profile.test.ts
git commit -m "feat: add updateProfile tool with profile data merging"
```

---

### Task 7: Tool — validateProfile

Checks the `TaxpayerProfile` for data consistency errors.

**Files:**
- Create: `src/tools/validate-profile.ts`
- Test: `tests/tools/validate-profile.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/validate-profile.test.ts
import { describe, it, expect } from 'vitest';
import { validateProfileData } from '../src/tools/validate-profile.js';
import type { TaxpayerProfile } from '../src/models/taxpayer-profile.js';

describe('validateProfileData', () => {
  const baseProfile: Partial<TaxpayerProfile> = {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'John',
      lastName: 'Doe',
      ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    },
    dependents: [],
    income: { wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
    deductions: { strategy: 'standard' },
  };

  it('returns no errors for a valid profile', () => {
    const errors = validateProfileData(baseProfile);
    expect(errors).toEqual([]);
  });

  it('reports missing filing status', () => {
    const profile = { ...baseProfile, filingStatus: undefined };
    const errors = validateProfileData(profile);
    expect(errors).toContain('Missing filing status');
  });

  it('reports missing taxpayer info', () => {
    const profile = { ...baseProfile, taxpayer: undefined };
    const errors = validateProfileData(profile);
    expect(errors.some(e => e.includes('taxpayer'))).toBe(true);
  });

  it('reports missing spouse for MFJ', () => {
    const profile = { ...baseProfile, filingStatus: 'married-filing-jointly' as const, spouse: undefined };
    const errors = validateProfileData(profile);
    expect(errors).toContain('Filing status is married-filing-jointly but no spouse information provided');
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/validate-profile.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/validate-profile.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';

export function validateProfileData(profile: Partial<TaxpayerProfile>): string[] {
  const errors: string[] = [];

  if (!profile.filingStatus) {
    errors.push('Missing filing status');
  }

  if (!profile.taxpayer) {
    errors.push('Missing taxpayer information');
  } else {
    if (!profile.taxpayer.firstName) errors.push('Missing taxpayer first name');
    if (!profile.taxpayer.lastName) errors.push('Missing taxpayer last name');
    if (!profile.taxpayer.ssn) errors.push('Missing taxpayer SSN');
    if (!profile.taxpayer.dateOfBirth) errors.push('Missing taxpayer date of birth');
    if (!profile.taxpayer.address) errors.push('Missing taxpayer address');
  }

  if (
    profile.filingStatus === 'married-filing-jointly' ||
    profile.filingStatus === 'married-filing-separately'
  ) {
    if (!profile.spouse) {
      errors.push(`Filing status is ${profile.filingStatus} but no spouse information provided`);
    }
  }

  // W-2 validation
  if (profile.income?.wages) {
    for (const w2 of profile.income.wages) {
      if (w2.federalWithheld > w2.wages) {
        errors.push(`W-2 from ${w2.employer.name}: withholding ($${w2.federalWithheld}) exceeds wages ($${w2.wages})`);
      }
    }
  }

  return errors;
}

export const validateProfileTool = tool(
  async ({ profileJson }): Promise<string> => {
    const profile = JSON.parse(profileJson) as Partial<TaxpayerProfile>;
    const errors = validateProfileData(profile);
    return JSON.stringify({
      valid: errors.length === 0,
      errors,
    });
  },
  {
    name: 'validateProfile',
    description: 'Check the TaxpayerProfile for data consistency errors. Returns a list of validation errors, or an empty list if valid.',
    schema: z.object({
      profileJson: z.string().describe('JSON string of the current TaxpayerProfile'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/validate-profile.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/validate-profile.ts tests/tools/validate-profile.test.ts
git commit -m "feat: add validateProfile tool for data consistency checks"
```

---

### Task 8: Tool — calculateTaxes

Wraps the existing deterministic tax calculator as a LangGraph tool. Updates `FilingFormStatus` based on results.

**Files:**
- Create: `src/tools/calculate-taxes.ts`
- Test: `tests/tools/calculate-taxes.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/calculate-taxes.test.ts
import { describe, it, expect } from 'vitest';
import { runCalculation, buildFilingStatus } from '../src/tools/calculate-taxes.js';
import type { TaxpayerProfile } from '../src/models/taxpayer-profile.js';

describe('runCalculation', () => {
  const minimalProfile: TaxpayerProfile = {
    taxYear: 2025,
    filingStatus: 'single',
    taxpayer: {
      firstName: 'John',
      lastName: 'Doe',
      ssn: '123-45-6789',
      dateOfBirth: '1990-01-01',
      address: { street: '123 Main', city: 'NYC', state: 'NY', zip: '10001' },
    },
    dependents: [],
    income: {
      wages: [{
        employer: { name: 'Acme', ein: '12-3456789', address: '123 Main' },
        employee: { name: 'John Doe', address: '456 Oak' },
        wages: 75000,
        federalWithheld: 10000,
        socialSecurityWages: 75000,
        socialSecurityTax: 4650,
        medicareWages: 75000,
        medicareTax: 1087.50,
      }],
      interest: [],
      dividends: [],
      selfEmployment: [],
      capitalGains: [],
      otherIncome: [],
    },
    deductions: { strategy: 'standard' },
  };

  it('produces a TaxResult with form 1040', () => {
    const result = runCalculation(minimalProfile);
    expect(result.forms.some(f => f.formId === '1040')).toBe(true);
    expect(result.totalTax).toBeGreaterThan(0);
  });

  it('buildFilingStatus produces status with completion percentage', () => {
    const result = runCalculation(minimalProfile);
    const status = buildFilingStatus(result);
    expect(status.completionPct).toBeGreaterThan(0);
    expect(status.form1040.length).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/calculate-taxes.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/calculate-taxes.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { calculateTaxReturn } from '../calculator/index.js';
import type { TaxpayerProfile } from '../models/taxpayer-profile.js';
import type { TaxResult } from '../models/tax-result.js';
import type { FilingFormStatus, LineStatus } from '../agent/state.js';

// Key 1040 lines that must be filled for a complete return
const REQUIRED_1040_LINES = [
  '1040.line1',  // Wages
  '1040.line9',  // Total income
  '1040.line11', // AGI
  '1040.line12', // Deductions
  '1040.line15', // Taxable income
  '1040.line16', // Tax
  '1040.line24', // Total tax
  '1040.line33', // Total payments
  '1040.line37', // Refund or amount owed
];

export function runCalculation(profile: TaxpayerProfile): TaxResult {
  return calculateTaxReturn(profile);
}

export function buildFilingStatus(result: TaxResult): FilingFormStatus {
  const form1040Result = result.forms.find(f => f.formId === '1040');
  const form1040Lines: LineStatus[] = [];

  if (form1040Result) {
    for (const reqLine of REQUIRED_1040_LINES) {
      const lineItem = form1040Result.lineItems.find(l => l.line === reqLine);
      if (lineItem) {
        form1040Lines.push({
          line: reqLine,
          label: lineItem.label,
          status: 'filled',
          value: lineItem.value,
        });
      } else {
        form1040Lines.push({
          line: reqLine,
          label: reqLine,
          status: 'missing',
        });
      }
    }
  }

  const schedules: Record<string, LineStatus[]> = {};
  for (const form of result.forms) {
    if (form.formId !== '1040') {
      schedules[form.formId] = form.lineItems.map(li => ({
        line: li.line,
        label: li.label,
        status: 'filled' as const,
        value: li.value,
      }));
    }
  }

  const filledCount = form1040Lines.filter(l => l.status === 'filled').length;
  const completionPct = REQUIRED_1040_LINES.length > 0
    ? Math.round((filledCount / REQUIRED_1040_LINES.length) * 100)
    : 0;

  // Validation: check that key sums add up
  const validationErrors: string[] = [];
  if (form1040Result) {
    const line9 = form1040Result.lineItems.find(l => l.line === '1040.line9')?.value;
    const line11 = form1040Result.lineItems.find(l => l.line === '1040.line11')?.value;
    if (line9 !== undefined && line11 !== undefined && line11 > line9) {
      validationErrors.push('AGI (line 11) exceeds total income (line 9) — check adjustments');
    }
  }

  return {
    form1040: form1040Lines,
    schedules,
    completionPct,
    validationErrors,
  };
}

export const calculateTaxesTool = tool(
  async ({ profileJson }): Promise<string> => {
    try {
      const profile = JSON.parse(profileJson) as TaxpayerProfile;
      const result = runCalculation(profile);
      const filingStatus = buildFilingStatus(result);
      return JSON.stringify({
        taxResult: {
          totalTax: result.totalTax,
          totalWithheld: result.totalWithheld,
          totalRefundOrOwed: result.totalRefundOrOwed,
          summary: result.summary,
          formIds: result.forms.map(f => f.formId),
        },
        filingStatus,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Calculation failed: ${err.message}` });
    }
  },
  {
    name: 'calculateTaxes',
    description: 'Run the deterministic tax calculator on the current TaxpayerProfile. Returns tax results and updated FilingFormStatus with completion percentage and validation errors.',
    schema: z.object({
      profileJson: z.string().describe('JSON string of the complete TaxpayerProfile'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/calculate-taxes.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/calculate-taxes.ts tests/tools/calculate-taxes.test.ts
git commit -m "feat: add calculateTaxes tool wrapping deterministic calculator"
```

---

### Task 9: Tool — fillPDF

Wraps the existing PDF filler as a LangGraph tool.

**Files:**
- Create: `src/tools/fill-pdf.ts`
- Test: `tests/tools/fill-pdf.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/fill-pdf.test.ts
import { describe, it, expect } from 'vitest';
import { fillPDFTool } from '../src/tools/fill-pdf.js';

describe('fillPDFTool', () => {
  it('has the correct name', () => {
    expect(fillPDFTool.name).toBe('fillPDF');
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/fill-pdf.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/fill-pdf.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { fillAllForms } from '../filler/index.js';
import type { TaxResult } from '../models/tax-result.js';

export const fillPDFTool = tool(
  async ({ taxResultJson, workspacePath, formsDir, filingStatus }): Promise<string> => {
    try {
      const taxResult = JSON.parse(taxResultJson) as TaxResult;
      const result = await fillAllForms(taxResult, workspacePath, formsDir, filingStatus);
      return JSON.stringify({
        outputDir: result.outputDir,
        files: result.files,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `PDF filling failed: ${err.message}` });
    }
  },
  {
    name: 'fillPDF',
    description: 'Generate final IRS PDF forms from the completed tax calculation. Call this only when FilingFormStatus shows 100% completion with no validation errors.',
    schema: z.object({
      taxResultJson: z.string().describe('JSON string of the full TaxResult from calculateTaxes'),
      workspacePath: z.string().describe('Absolute path to the workspace directory'),
      formsDir: z.string().optional().describe('Path to directory containing blank IRS PDF templates'),
      filingStatus: z.string().optional().describe('Filing status for the return'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/fill-pdf.test.ts
```

Expected: Pass.

**Step 5: Commit**

```bash
git add src/tools/fill-pdf.ts tests/tools/fill-pdf.test.ts
git commit -m "feat: add fillPDF tool wrapping existing PDF filler"
```

---

### Task 10: Tool — showProgress

Formats and returns the current `FilingFormStatus` as a human-readable summary.

**Files:**
- Create: `src/tools/show-progress.ts`
- Test: `tests/tools/show-progress.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/show-progress.test.ts
import { describe, it, expect } from 'vitest';
import { formatProgress } from '../src/tools/show-progress.js';
import type { FilingFormStatus } from '../src/agent/state.js';
import type { TaxSituation } from '../src/agent/state.js';

describe('formatProgress', () => {
  it('shows completion percentage', () => {
    const status: FilingFormStatus = {
      form1040: [
        { line: '1040.line1', label: 'Wages', status: 'filled', value: 50000 },
        { line: '1040.line9', label: 'Total income', status: 'missing' },
      ],
      schedules: {},
      completionPct: 50,
      validationErrors: [],
    };
    const situations: TaxSituation[] = [];
    const output = formatProgress(status, situations);
    expect(output).toContain('50%');
  });

  it('lists missing lines', () => {
    const status: FilingFormStatus = {
      form1040: [
        { line: '1040.line9', label: 'Total income', status: 'missing' },
      ],
      schedules: {},
      completionPct: 0,
      validationErrors: [],
    };
    const output = formatProgress(status, []);
    expect(output).toContain('1040.line9');
    expect(output).toContain('missing');
  });

  it('shows validation errors', () => {
    const status: FilingFormStatus = {
      form1040: [],
      schedules: {},
      completionPct: 100,
      validationErrors: ['AGI exceeds total income'],
    };
    const output = formatProgress(status, []);
    expect(output).toContain('AGI exceeds total income');
  });

  it('shows situation progress', () => {
    const status: FilingFormStatus = { form1040: [], schedules: {}, completionPct: 50, validationErrors: [] };
    const situations: TaxSituation[] = [
      { id: 'mortgage', label: 'Mortgage interest', selected: true, processed: true },
      { id: 'donations', label: 'Charitable donations', selected: true, processed: false },
      { id: 'salt', label: 'SALT', selected: false, processed: false },
    ];
    const output = formatProgress(status, situations);
    expect(output).toContain('Mortgage interest');
    expect(output).toContain('Charitable donations');
    expect(output).not.toContain('SALT');
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/show-progress.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/show-progress.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import type { FilingFormStatus, TaxSituation } from '../agent/state.js';

export function formatProgress(status: FilingFormStatus, situations: TaxSituation[]): string {
  const lines: string[] = [];

  lines.push(`=== Form 1040 Progress: ${status.completionPct}% ===`);
  lines.push('');

  // Show filled lines
  const filled = status.form1040.filter(l => l.status === 'filled');
  if (filled.length > 0) {
    lines.push('Filled:');
    for (const l of filled) {
      lines.push(`  ✓ ${l.line} — ${l.label}: $${l.value?.toLocaleString('en-US', { minimumFractionDigits: 2 }) ?? '?'}`);
    }
  }

  // Show missing lines
  const missing = status.form1040.filter(l => l.status === 'missing');
  if (missing.length > 0) {
    lines.push('Missing:');
    for (const l of missing) {
      lines.push(`  ✗ ${l.line} — ${l.label} (missing)`);
    }
  }

  // Validation errors
  if (status.validationErrors.length > 0) {
    lines.push('');
    lines.push('Validation Errors:');
    for (const err of status.validationErrors) {
      lines.push(`  ⚠ ${err}`);
    }
  }

  // Schedules
  const scheduleNames = Object.keys(status.schedules);
  if (scheduleNames.length > 0) {
    lines.push('');
    lines.push(`Schedules computed: ${scheduleNames.join(', ')}`);
  }

  // Tax situations
  const selected = situations.filter(s => s.selected);
  if (selected.length > 0) {
    lines.push('');
    lines.push('Tax Situations:');
    for (const s of selected) {
      const icon = s.processed ? '✓' : '○';
      lines.push(`  ${icon} ${s.label}${s.processed ? ' (done)' : ' (pending)'}`);
    }
  }

  return lines.join('\n');
}

export const showProgressTool = tool(
  async ({ filingStatusJson, situationsJson }): Promise<string> => {
    const filingStatus = JSON.parse(filingStatusJson) as FilingFormStatus;
    const situations = JSON.parse(situationsJson) as TaxSituation[];
    return formatProgress(filingStatus, situations);
  },
  {
    name: 'showProgress',
    description: 'Display the current filing progress to the user, including form completion percentage, missing lines, validation errors, and tax situation status.',
    schema: z.object({
      filingStatusJson: z.string().describe('JSON string of the current FilingFormStatus'),
      situationsJson: z.string().describe('JSON string of the current TaxSituation array'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/show-progress.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/show-progress.ts tests/tools/show-progress.test.ts
git commit -m "feat: add showProgress tool for displaying filing status"
```

---

### Task 11: Tool — showSituationChecklist

Presents a multi-select dialog of common tax situations using `@inquirer/prompts`.

**Files:**
- Create: `src/tools/show-situation-checklist.ts`
- Test: `tests/tools/show-situation-checklist.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/show-situation-checklist.test.ts
import { describe, it, expect } from 'vitest';
import { reconcileSituations } from '../src/tools/show-situation-checklist.js';
import type { TaxSituation } from '../src/agent/state.js';

describe('reconcileSituations', () => {
  const situations: TaxSituation[] = [
    { id: 'mortgage', label: 'Mortgage interest', selected: false, processed: false },
    { id: 'donations', label: 'Charitable donations', selected: true, processed: true },
    { id: 'salt', label: 'SALT', selected: true, processed: false },
  ];

  it('marks newly selected items as selected + unprocessed', () => {
    const selectedIds = ['mortgage', 'donations', 'salt'];
    const result = reconcileSituations(situations, selectedIds);
    const mortgage = result.find(s => s.id === 'mortgage')!;
    expect(mortgage.selected).toBe(true);
    expect(mortgage.processed).toBe(false);
  });

  it('preserves processed state for already-selected items', () => {
    const selectedIds = ['donations', 'salt'];
    const result = reconcileSituations(situations, selectedIds);
    const donations = result.find(s => s.id === 'donations')!;
    expect(donations.selected).toBe(true);
    expect(donations.processed).toBe(true); // was already processed
  });

  it('deselects and resets items not in selection', () => {
    const selectedIds = ['mortgage'];
    const result = reconcileSituations(situations, selectedIds);
    const donations = result.find(s => s.id === 'donations')!;
    expect(donations.selected).toBe(false);
    expect(donations.processed).toBe(false);
    const salt = result.find(s => s.id === 'salt')!;
    expect(salt.selected).toBe(false);
    expect(salt.processed).toBe(false);
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/show-situation-checklist.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/show-situation-checklist.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { checkbox } from '@inquirer/prompts';
import type { TaxSituation } from '../agent/state.js';

export function reconcileSituations(
  current: TaxSituation[],
  selectedIds: string[],
): TaxSituation[] {
  return current.map(s => {
    const isNowSelected = selectedIds.includes(s.id);
    if (isNowSelected && s.selected) {
      // Was already selected — preserve processed state
      return { ...s, selected: true };
    } else if (isNowSelected && !s.selected) {
      // Newly selected
      return { ...s, selected: true, processed: false };
    } else {
      // Deselected or was never selected
      return { ...s, selected: false, processed: false };
    }
  });
}

export const showSituationChecklistTool = tool(
  async ({ situationsJson }): Promise<string> => {
    const situations = JSON.parse(situationsJson) as TaxSituation[];

    const selectedIds = await checkbox({
      message: 'Which of these tax situations apply to you?',
      choices: situations.map(s => ({
        name: `${s.label}${s.relatedSchedule ? ` (${s.relatedSchedule})` : ''}`,
        value: s.id,
        checked: s.selected,
      })),
    });

    const updated = reconcileSituations(situations, selectedIds);
    return JSON.stringify(updated);
  },
  {
    name: 'showSituationChecklist',
    description: 'Present a multi-select checklist of common tax situations to the user. Returns the updated TaxSituation array with user selections.',
    schema: z.object({
      situationsJson: z.string().describe('JSON string of the current TaxSituation array'),
    }),
  },
);
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/tools/show-situation-checklist.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/tools/show-situation-checklist.ts tests/tools/show-situation-checklist.test.ts
git commit -m "feat: add showSituationChecklist tool with multi-select dialog"
```

---

### Task 12: Tool — readInstructions

Reads specific pages from the IRS 1040 instructions PDF.

**Files:**
- Create: `src/tools/read-instructions.ts`
- Create: `reference/` directory (user must add `1040-instructions.pdf` manually)
- Test: `tests/tools/read-instructions.test.ts`

**Step 1: Write the test**

```typescript
// tests/tools/read-instructions.test.ts
import { describe, it, expect } from 'vitest';
import { readInstructionsTool } from '../src/tools/read-instructions.js';

describe('readInstructionsTool', () => {
  it('has the correct name', () => {
    expect(readInstructionsTool.name).toBe('readInstructions');
  });

  it('returns error for missing file', async () => {
    const result = await readInstructionsTool.invoke({
      pdfPath: '/nonexistent/instructions.pdf',
      pageStart: 1,
      pageEnd: 2,
    });
    const parsed = JSON.parse(result);
    expect(parsed.error).toBeTruthy();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/tools/read-instructions.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/tools/read-instructions.ts`**

```typescript
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import { PDFDocument } from 'pdf-lib';

export const readInstructionsTool = tool(
  async ({ pdfPath, pageStart, pageEnd }): Promise<string> => {
    try {
      const pdfBytes = await fs.readFile(pdfPath);
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const totalPages = pdfDoc.getPageCount();

      const start = Math.max(1, pageStart);
      const end = Math.min(totalPages, pageEnd ?? pageStart);

      if (start > totalPages) {
        return JSON.stringify({ error: `PDF only has ${totalPages} pages, requested page ${start}` });
      }

      // Extract text content from pages
      // Note: pdf-lib doesn't support text extraction natively.
      // For now, return page metadata. Full text extraction would require
      // a library like pdf-parse or passing pages to the LLM via vision.
      return JSON.stringify({
        totalPages,
        requestedRange: `${start}-${end}`,
        note: 'Use the LLM vision capability to read specific pages. Pass this PDF path and page range to parseDocument with the image extraction mode.',
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to read instructions: ${err.message}` });
    }
  },
  {
    name: 'readInstructions',
    description: 'Look up IRS 1040 instructions by page range. Provide the path to the instructions PDF and the page numbers to read.',
    schema: z.object({
      pdfPath: z.string().describe('Absolute path to the IRS 1040 instructions PDF'),
      pageStart: z.number().describe('First page number to read (1-indexed)'),
      pageEnd: z.number().optional().describe('Last page number to read (defaults to pageStart)'),
    }),
  },
);
```

**Step 4: Create the `reference/` directory**

```bash
mkdir -p reference
echo "Place the IRS 1040 instructions PDF (i1040gi.pdf) in this directory." > reference/README.txt
```

**Step 5: Run test to verify it passes**

```bash
npx vitest run tests/tools/read-instructions.test.ts
```

Expected: All tests pass.

**Step 6: Commit**

```bash
git add src/tools/read-instructions.ts tests/tools/read-instructions.test.ts reference/README.txt
git commit -m "feat: add readInstructions tool for IRS 1040 instructions PDF lookup"
```

---

### Task 13: System Prompt

Create the system prompt with CPA identity, process instructions, tax situations checklist, and curated 1040 reference.

**Files:**
- Create: `src/agent/system-prompt.ts`
- Test: `tests/agent/system-prompt.test.ts`

**Step 1: Write the test**

```typescript
// tests/agent/system-prompt.test.ts
import { describe, it, expect } from 'vitest';
import { buildSystemPrompt } from '../src/agent/system-prompt.js';

describe('buildSystemPrompt', () => {
  it('includes CPA identity', () => {
    const prompt = buildSystemPrompt('/workspace');
    expect(prompt).toContain('CPA');
  });

  it('includes tool descriptions', () => {
    const prompt = buildSystemPrompt('/workspace');
    expect(prompt).toContain('scanDocuments');
    expect(prompt).toContain('calculateTaxes');
    expect(prompt).toContain('fillPDF');
    expect(prompt).toContain('showSituationChecklist');
  });

  it('includes tax situations list', () => {
    const prompt = buildSystemPrompt('/workspace');
    expect(prompt).toContain('Mortgage interest');
    expect(prompt).toContain('Charitable donations');
    expect(prompt).toContain('Student loan interest');
  });

  it('includes the workspace path', () => {
    const prompt = buildSystemPrompt('/my/workspace');
    expect(prompt).toContain('/my/workspace');
  });

  it('includes 1040 reference section', () => {
    const prompt = buildSystemPrompt('/workspace');
    expect(prompt).toContain('1040 Reference');
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/agent/system-prompt.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/agent/system-prompt.ts`**

```typescript
export function buildSystemPrompt(workspacePath: string): string {
  return `You are a helpful CPA assistant guiding a user through filing their 2025 US federal tax return (IRS Form 1040).

## Workspace
The user's workspace is at: ${workspacePath}
- Tax documents are in: ${workspacePath}/documents/
- Output PDFs will be written to: ${workspacePath}/output/

## Your Process

Follow these steps in order. You may loop back to earlier steps at any time if new information requires it.

1. **Scan documents**: Use scanDocuments to find all files in the documents/ directory.
2. **Parse documents**: Use parseDocument on each file to classify and extract structured data.
3. **Update profile**: Use updateProfile to merge each document's data into the TaxpayerProfile.
4. **Tax situations checklist**: Use showSituationChecklist to present the multi-select dialog. Let the user pick which situations apply to them.
5. **Gather details**: For each selected tax situation, ask the user for specific details. If they need to add more documents, tell them to place files in documents/ and you will re-scan.
6. **Ask essential questions**: Ask for any missing required information:
   - Filing status (single, married filing jointly, etc.)
   - Personal info (name, SSN, date of birth, address)
   - Spouse info (if married)
   - Dependents
7. **Calculate**: Use calculateTaxes to run the tax calculator. Use showProgress to display results.
8. **Optimize**: When multiple options exist (e.g., standard vs itemized deduction), run calculateTaxes with each option and recommend the one that results in lower tax.
9. **Validate**: Use validateProfile to check for data consistency errors. Fix any issues with the user.
10. **Repeat** steps 5-9 until all selected tax situations are processed and FilingFormStatus shows 100% completion with no validation errors.
11. **Fill PDF**: Use fillPDF to generate the final IRS forms.
12. **Done**: Tell the user where their completed forms are and summarize their return.

## Tax Situations Checklist

After scanning documents, present this checklist to the user. These are common tax situations that may apply:

- Mortgage interest (Schedule A)
- Charitable donations (Schedule A)
- State/local tax payments — SALT (Schedule A)
- Medical expenses (Schedule A)
- Student loan interest (Schedule 1)
- Educator expenses (Schedule 1)
- HSA contributions
- IRA/401k contributions
- Estimated tax payments
- Child care expenses (Child/Dependent Care Credit)
- Home office — for self-employed (Schedule C)
- Health insurance via marketplace

## CPA Guidelines

- **Plain language**: Explain tax concepts simply. Not everyone knows what AGI or SALT means.
- **Compare options**: When multiple filing strategies exist, run calculations for each and show the comparison with your recommendation.
- **Never guess**: If you don't have enough information, ask the user. Do not assume or fabricate numbers.
- **Show progress**: After each calculation run, show the user their filing progress using showProgress.
- **New documents**: If the user adds documents to the folder, re-scan and re-parse them.
- **Privacy**: Be careful with sensitive data like SSNs. Only ask when necessary and acknowledge their sensitivity.

## 1040 Reference — Key Line Descriptions

### Form 1040 Lines
- Line 1: Wages, salaries, tips (from W-2 box 1)
- Line 2a: Tax-exempt interest
- Line 2b: Taxable interest (from 1099-INT)
- Line 3a: Qualified dividends
- Line 3b: Ordinary dividends (from 1099-DIV)
- Line 4a: IRA distributions (gross)
- Line 4b: IRA distributions (taxable)
- Line 5a: Pensions and annuities (gross)
- Line 5b: Pensions and annuities (taxable)
- Line 6a: Social Security benefits (gross)
- Line 6b: Social Security benefits (taxable)
- Line 7: Capital gain or loss (from Schedule D)
- Line 8: Other income (from Schedule 1, line 10)
- Line 9: Total income (sum of lines 1-8)
- Line 10: Adjustments to income (from Schedule 1, line 26)
- Line 11: Adjusted Gross Income (AGI) = line 9 - line 10
- Line 12: Standard deduction or itemized deductions (Schedule A)
- Line 13: Qualified business income deduction (Section 199A)
- Line 14: Total deductions = line 12 + line 13
- Line 15: Taxable income = line 11 - line 14
- Line 16: Tax (from tax tables or qualified dividends worksheet)
- Line 17-23: Credits and other taxes
- Line 24: Total tax
- Line 25-32: Payments (withholding, estimated payments, credits)
- Line 33: Total payments
- Line 34: Overpayment (if payments > tax)
- Line 37: Amount you owe (if tax > payments)

### When Schedules Are Required
- **Schedule A**: If itemizing deductions (mortgage interest, SALT, charitable, medical)
- **Schedule B**: If interest or ordinary dividends exceed $1,500
- **Schedule C**: If self-employed or freelance income
- **Schedule D**: If capital gains or losses from investments
- **Schedule 1**: If additional income (unemployment, alimony) or adjustments (student loan interest, IRA deduction, self-employment tax deduction)
- **Schedule SE**: If net self-employment income ≥ $400

### Standard Deduction (2025)
- Single: $15,000
- Married Filing Jointly: $30,000
- Married Filing Separately: $15,000
- Head of Household: $22,500
- Additional for age 65+ or blind: $1,600 (single), $1,300 (married)

### Key Tax Rules
- SALT deduction capped at $10,000 ($5,000 if MFS)
- Qualified dividends and long-term capital gains taxed at preferential rates (0%, 15%, or 20%)
- Self-employment tax: 15.3% (12.4% Social Security + 2.9% Medicare) on 92.35% of net SE income
- Social Security tax wage base: $176,100 (2025)`;
}
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/agent/system-prompt.test.ts
```

Expected: All tests pass.

**Step 5: Commit**

```bash
git add src/agent/system-prompt.ts tests/agent/system-prompt.test.ts
git commit -m "feat: add system prompt with CPA identity, process instructions, and 1040 reference"
```

---

### Task 14: Agent Graph

Wire everything together into the LangGraph `StateGraph` with agent, tools, and humanInput nodes.

**Files:**
- Create: `src/agent/graph.ts`
- Test: `tests/agent/graph.test.ts`

**Step 1: Write the test**

```typescript
// tests/agent/graph.test.ts
import { describe, it, expect } from 'vitest';
import { createTaxAgentGraph } from '../src/agent/graph.js';

describe('createTaxAgentGraph', () => {
  it('creates a compiled graph', () => {
    // Use a mock model — we just want to verify the graph compiles
    const mockModel = {
      invoke: async () => ({ content: 'hello' }),
      bindTools: () => mockModel,
      batch: async () => [],
      stream: async function* () {},
      getName: () => 'mock',
      pipe: () => mockModel,
    } as any;

    const graph = createTaxAgentGraph(mockModel, '/workspace');
    expect(graph).toBeDefined();
  });
});
```

**Step 2: Run test to verify it fails**

```bash
npx vitest run tests/agent/graph.test.ts
```

Expected: FAIL.

**Step 3: Implement `src/agent/graph.ts`**

```typescript
import { StateGraph, START, END, MemorySaver, interrupt } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage } from '@langchain/core/messages';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AgentState, isComplete } from './state.js';
import { buildSystemPrompt } from './system-prompt.js';
import { scanDocumentsTool } from '../tools/scan-documents.js';
import { createParseDocumentTool } from '../tools/parse-document.js';
import { updateProfileTool } from '../tools/update-profile.js';
import { validateProfileTool } from '../tools/validate-profile.js';
import { calculateTaxesTool } from '../tools/calculate-taxes.js';
import { fillPDFTool } from '../tools/fill-pdf.js';
import { showProgressTool } from '../tools/show-progress.js';
import { showSituationChecklistTool } from '../tools/show-situation-checklist.js';
import { readInstructionsTool } from '../tools/read-instructions.js';

export function createTaxAgentGraph(model: BaseChatModel, workspacePath: string) {
  const parseDocumentTool = createParseDocumentTool(model);

  const tools = [
    scanDocumentsTool,
    parseDocumentTool,
    updateProfileTool,
    validateProfileTool,
    calculateTaxesTool,
    fillPDFTool,
    showProgressTool,
    showSituationChecklistTool,
    readInstructionsTool,
  ];

  const toolNode = new ToolNode(tools);
  const modelWithTools = model.bindTools(tools);
  const systemPrompt = buildSystemPrompt(workspacePath);

  async function agentNode(state: typeof AgentState.State) {
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...state.messages,
    ];
    const response = await modelWithTools.invoke(messages);
    return { messages: [response] };
  }

  function humanInputNode(state: typeof AgentState.State) {
    const lastMessage = state.messages[state.messages.length - 1];
    const content = typeof lastMessage.content === 'string'
      ? lastMessage.content
      : 'Please provide your input:';

    const userInput: string = interrupt(content);

    return {
      messages: [{ role: 'human' as const, content: userInput }],
    };
  }

  function routeAgent(state: typeof AgentState.State): 'tools' | 'humanInput' | '__end__' {
    const lastMessage = state.messages[state.messages.length - 1];

    // Check for tool calls
    if (lastMessage && (lastMessage as AIMessage).tool_calls?.length) {
      return 'tools';
    }

    // Check completion criteria
    if (isComplete(state.filingStatus, state.taxSituations, state.pdfFilled)) {
      return '__end__';
    }

    // Agent wants to talk to user
    return 'humanInput';
  }

  const workflow = new StateGraph(AgentState)
    .addNode('agent', agentNode)
    .addNode('tools', toolNode)
    .addNode('humanInput', humanInputNode)
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', routeAgent, {
      tools: 'tools',
      humanInput: 'humanInput',
      __end__: END,
    })
    .addEdge('tools', 'agent')
    .addEdge('humanInput', 'agent');

  const memory = new MemorySaver();
  return workflow.compile({ checkpointer: memory });
}
```

**Step 4: Run test to verify it passes**

```bash
npx vitest run tests/agent/graph.test.ts
```

Expected: Pass.

**Step 5: Commit**

```bash
git add src/agent/graph.ts tests/agent/graph.test.ts
git commit -m "feat: add LangGraph agent graph with tools, human input, and routing"
```

---

### Task 15: CLI Chat Loop Entry Point

Create the main entry point that starts the agent and runs the interactive chat loop.

**Files:**
- Create: `src/index.ts`

**Step 1: Implement `src/index.ts`**

```typescript
#!/usr/bin/env node
import 'dotenv/config';
import { Command } from '@langchain/langgraph';
import { createChatModel } from './agent/model.js';
import { createTaxAgentGraph } from './agent/graph.js';
import { input } from '@inquirer/prompts';
import path from 'path';

async function main() {
  const workspacePath = process.argv[2] || process.cwd();
  const resolvedPath = path.resolve(workspacePath);

  console.log('=== AI Tax Filing Agent ===');
  console.log(`Workspace: ${resolvedPath}`);
  console.log('');

  const model = createChatModel();
  const graph = createTaxAgentGraph(model, resolvedPath);

  const threadConfig = {
    configurable: { thread_id: `tax-${Date.now()}` },
  };

  // Start the graph with an initial message
  let streamResult = await graph.stream(
    {
      messages: [{
        role: 'human' as const,
        content: `I'd like to file my 2025 tax return. My workspace is at ${resolvedPath}. Please start by scanning my documents.`,
      }],
    },
    { ...threadConfig, streamMode: 'values' as const },
  );

  while (true) {
    let lastState: any = null;

    for await (const state of streamResult) {
      lastState = state;
      const messages = state.messages;
      if (messages.length > 0) {
        const lastMsg = messages[messages.length - 1];
        if (lastMsg.content && typeof lastMsg.content === 'string' && lastMsg._getType?.() === 'ai') {
          // Only print non-tool-call AI messages
          if (!lastMsg.tool_calls?.length) {
            console.log(`\nAgent: ${lastMsg.content}\n`);
          }
        }
      }
    }

    // Check if we're at an interrupt (need user input)
    const snapshot = await graph.getState(threadConfig);
    if (!snapshot.next?.length) {
      // Graph has ended
      console.log('\n=== Tax filing complete! ===');
      break;
    }

    // Get user input
    const userInput = await input({ message: 'You: ' });

    if (userInput.toLowerCase() === 'quit' || userInput.toLowerCase() === 'exit') {
      console.log('Goodbye!');
      break;
    }

    // Resume the graph with user input
    streamResult = await graph.stream(
      new Command({ resume: userInput }),
      { ...threadConfig, streamMode: 'values' as const },
    );
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
```

**Step 2: Update `package.json` scripts**

In `package.json`, update the `"start"` script:
```json
"start": "tsx src/index.ts"
```

The `"bin"` entry already points to `./dist/index.js` which will work after `tsc` build.

**Step 3: Verify it compiles**

```bash
npx tsc --noEmit
```

Expected: No errors.

**Step 4: Commit**

```bash
git add src/index.ts package.json
git commit -m "feat: add CLI chat loop entry point with LangGraph agent"
```

---

### Task 16: Integration Smoke Test

Run the full agent with a minimal test workspace to verify end-to-end connectivity.

**Step 1: Create a test workspace**

```bash
mkdir -p /tmp/tax-test-2025/documents
echo '{"employer":{"name":"Acme Corp","ein":"12-3456789","address":"123 Main St"},"employee":{"name":"John Doe","address":"456 Oak Ave"},"wages":75000,"federalWithheld":10000,"socialSecurityWages":75000,"socialSecurityTax":4650,"medicareWages":75000,"medicareTax":1087.50}' > /tmp/tax-test-2025/documents/w2.json
```

**Step 2: Run the agent**

```bash
LLM_PROVIDER=claude ANTHROPIC_API_KEY=<your-key> npm start /tmp/tax-test-2025
```

Expected: The agent scans documents, parses the JSON W-2, asks questions, and progresses through the flow.

**Step 3: Verify the interaction works**

- Agent should find and parse the w2.json file
- Agent should present the tax situations checklist
- Agent should ask for filing status, SSN, etc.
- After providing information, agent should run calculations and show progress
- Type "quit" to exit

**Step 4: Fix any issues found during smoke test**

This step is manual — address any integration bugs discovered.

**Step 5: Commit any fixes**

```bash
git add -A
git commit -m "fix: integration fixes from smoke testing"
```

---

### Task 17: Run All Tests

Verify that all existing retained tests and new tests pass.

**Step 1: Run full test suite**

```bash
npx vitest run
```

Expected: All tests pass.

**Step 2: Fix any failing tests**

Address test failures from the refactoring.

**Step 3: Final commit**

```bash
git add -A
git commit -m "test: ensure all tests pass after agentic refactor"
```
