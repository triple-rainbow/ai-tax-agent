# AI Tax Filing Tool — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a TypeScript CLI that reads tax documents, extracts data via LLM, computes taxes deterministically, and outputs a filled IRS 1040 PDF.

**Architecture:** 4-stage pipeline — Parse documents (LLM) → Normalize into TaxpayerProfile + interactive Q&A with optimization simulations → Calculate taxes (deterministic code) → Fill PDF. LLM is only used for document understanding and user Q&A; all math is in TypeScript.

**Tech Stack:** TypeScript, Node.js, pdf-lib (PDF filling), Inquirer.js (CLI prompts), Anthropic/OpenAI/Google Generative AI SDKs, Vitest (testing), tsx (runner)

**Design Doc:** `docs/plans/2026-03-01-ai-tax-filing-design.md`

---

### Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `src/index.ts`
- Create: `.env.example`
- Create: `.gitignore`
- Create: `README.md`

**Step 1: Initialize the project**

```bash
cd /Users/triple/Code/ai-tax-filing
npm init -y
```

**Step 2: Install dependencies**

```bash
npm install pdf-lib @pdf-lib/fontkit @inquirer/prompts dotenv commander zod
npm install -D typescript vitest tsx @types/node
```

- `pdf-lib` — fill PDF form fields
- `@inquirer/prompts` — interactive CLI prompts
- `dotenv` — load .env config
- `commander` — CLI argument parsing
- `zod` — runtime validation of extracted data
- `vitest` + `tsx` — testing and running TypeScript

**Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "sourceMap": true,
    "resolveJsonModule": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Step 4: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['tests/**/*.test.ts'],
  },
});
```

**Step 5: Create .env.example**

```
LLM_PROVIDER=claude
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
GEMINI_API_KEY=
```

**Step 6: Create .gitignore**

```
node_modules/
dist/
.env
output/
```

**Step 7: Create src/index.ts (minimal entry point)**

```typescript
#!/usr/bin/env node
console.log('ai-tax-filing: not yet implemented');
```

**Step 8: Add scripts to package.json**

Set `"type": "module"` and add:
```json
{
  "scripts": {
    "start": "tsx src/index.ts",
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "bin": {
    "ai-tax-filing": "./dist/index.js"
  }
}
```

**Step 9: Create README.md**

```markdown
# AI Tax Filing Tool

A command-line tool that reads your tax documents (W-2, 1099, prior returns, etc.) and produces a filled IRS Form 1040 PDF for tax year 2025.

## How It Works

1. Drop your tax documents into a `documents/` folder
2. Run `ai-tax-filing`
3. Answer a few clarifying questions
4. Get your filled 1040 PDF in `output/`

The tool uses an LLM to understand your documents and ask smart follow-up questions. All tax math is computed deterministically in code — no LLM guessing on your numbers.

## Setup

### Prerequisites

- Node.js 20+
- An API key for at least one LLM provider (Claude, OpenAI, or Gemini)

### Install

```bash
git clone <repo-url>
cd ai-tax-filing
npm install
```

### Configure

Copy `.env.example` to `.env` and add your API key:

```bash
cp .env.example .env
```

Set your preferred provider and key:

```
LLM_PROVIDER=claude
ANTHROPIC_API_KEY=sk-ant-...
```

Supported providers: `claude`, `openai`, `gemini`.

## Usage

### 1. Create a workspace

Create a directory for your tax filing and add a `documents/` folder:

```bash
mkdir -p my-taxes-2025/documents
```

### 2. Add your tax documents

Drop your tax documents into `documents/`. Supported formats:

- **PDF** — W-2, 1099-INT, 1099-DIV, 1099-NEC, 1099-B, prior year returns
- **Images** (PNG, JPG) — photos or scans of paper documents
- **CSV/JSON** — brokerage statements, crypto transactions

The tool auto-classifies each document — no need to rename or label them.

### 3. Run the tool

```bash
# From inside your workspace directory
cd my-taxes-2025
npx ai-tax-filing

# Or specify the workspace path
npx ai-tax-filing --workspace ./my-taxes-2025
```

### 4. Answer questions

The tool will ask you clarifying questions when needed (filing status, dependents, deduction preferences, etc.). It will also recommend the optimal filing status and deduction strategy based on your documents.

### 5. Get your results

Output is written to `output/` in your workspace:

- `1040-2025.pdf` — your filled Form 1040
- `schedule-*.pdf` — any applicable schedules (A, B, C, D)
- `summary.txt` — plain-English breakdown of all calculations

## Supported Forms

- IRS Form 1040 (all filing statuses)
- Schedule 1 — Additional Income and Adjustments
- Schedule A — Itemized Deductions
- Schedule B — Interest and Ordinary Dividends
- Schedule C — Profit or Loss from Business
- Schedule D — Capital Gains and Losses

## Development

```bash
npm test           # run tests
npm run test:watch # run tests in watch mode
npm run build      # compile TypeScript
npm start          # run the tool via tsx
```
```

**Step 10: Verify setup**

Run: `npm test`
Expected: vitest runs, 0 tests found, exits cleanly.

Run: `npm start`
Expected: prints "ai-tax-filing: not yet implemented"

**Step 11: Commit**

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts src/index.ts .env.example .gitignore README.md
git commit -m "chore: scaffold project with TypeScript, vitest, and dependencies"
```

---

### Task 2: Data Models (TypeScript Types)

**Files:**
- Create: `src/models/tax-documents.ts`
- Create: `src/models/taxpayer-profile.ts`
- Create: `src/models/tax-result.ts`
- Create: `src/models/index.ts`
- Test: `tests/models/taxpayer-profile.test.ts`

**Step 1: Write the failing test**

```typescript
// tests/models/taxpayer-profile.test.ts
import { describe, it, expect } from 'vitest';
import { TaxpayerProfileSchema } from '../src/models/taxpayer-profile.js';

describe('TaxpayerProfile schema validation', () => {
  it('accepts a valid minimal single filer profile', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-15',
        address: {
          street: '123 Main St',
          city: 'Springfield',
          state: 'IL',
          zip: '62701',
        },
      },
      dependents: [],
      income: {
        wages: [],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: { strategy: 'standard' },
    };
    const result = TaxpayerProfileSchema.safeParse(profile);
    expect(result.success).toBe(true);
  });

  it('rejects an invalid filing status', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'invalid-status',
      taxpayer: {
        firstName: 'Jane',
        lastName: 'Doe',
        ssn: '123-45-6789',
        dateOfBirth: '1990-01-15',
        address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
      },
      dependents: [],
      income: { wages: [], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' },
    };
    const result = TaxpayerProfileSchema.safeParse(profile);
    expect(result.success).toBe(false);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/models/taxpayer-profile.test.ts`
Expected: FAIL — cannot find module

**Step 3: Create src/models/tax-documents.ts**

Define Zod schemas for each document type: `W2DataSchema`, `Interest1099DataSchema`, `Dividend1099DataSchema`, `SelfEmploymentDataSchema` (1099-NEC), `CapitalGainsDataSchema` (1099-B), `PriorReturnDataSchema`. Each schema has fields matching the IRS form boxes (e.g., W-2 Box 1 = wages, Box 2 = federal tax withheld, etc.). Export both the schemas and inferred types.

Key W-2 fields: employer (name, ein, address), employee (name, ssn, address), wages (box1), federalWithheld (box2), socialSecurityWages (box3), socialSecurityTax (box4), medicareWages (box5), medicareTax (box6), stateWages, stateWithheld.

Key 1099-INT fields: payerName, interestIncome, earlyWithdrawalPenalty, federalWithheld.

Key 1099-DIV fields: payerName, ordinaryDividends, qualifiedDividends, capitalGainDistributions, federalWithheld.

Key 1099-NEC fields: payerName, nonemployeeCompensation, federalWithheld.

Key 1099-B fields: transactions array (description, dateAcquired, dateSold, proceeds, costBasis, gainLoss, shortOrLongTerm).

**Step 4: Create src/models/taxpayer-profile.ts**

Define `AddressSchema`, `PersonInfoSchema`, `DependentSchema`, `ItemizedDeductionsSchema`, `TaxpayerProfileSchema` using Zod. Export schemas and inferred types. The `TaxpayerProfileSchema` composes the document schemas from tax-documents.ts for the income section.

Filing statuses: `'single' | 'married-filing-jointly' | 'married-filing-separately' | 'head-of-household' | 'qualifying-surviving-spouse'`

ItemizedDeductions fields: medicalExpenses, stateAndLocalTaxes, mortgageInterest, charitableContributions, otherDeductions.

**Step 5: Create src/models/tax-result.ts**

```typescript
import { z } from 'zod';

export const LineItemSchema = z.object({
  line: z.string(),
  value: z.number(),
  label: z.string(),
  derivedFrom: z.array(z.string()).optional(),
});

export const FormResultSchema = z.object({
  formId: z.string(),
  lineItems: z.array(LineItemSchema),
});

export const TaxResultSchema = z.object({
  forms: z.array(FormResultSchema),
  totalTax: z.number(),
  totalWithheld: z.number(),
  totalRefundOrOwed: z.number(),
  summary: z.string(),
});

export type LineItem = z.infer<typeof LineItemSchema>;
export type FormResult = z.infer<typeof FormResultSchema>;
export type TaxResult = z.infer<typeof TaxResultSchema>;
```

**Step 6: Create src/models/index.ts**

Re-export everything from the three model files.

**Step 7: Run tests to verify they pass**

Run: `npx vitest run tests/models/taxpayer-profile.test.ts`
Expected: 2 tests PASS

**Step 8: Commit**

```bash
git add src/models/ tests/models/
git commit -m "feat: add Zod data models for tax documents, taxpayer profile, and results"
```

---

### Task 3: Tax Rules Data

**Files:**
- Create: `tax-rules/2025.json`
- Test: `tests/tax-rules/tax-rules.test.ts`

**Step 1: Write the failing test**

```typescript
// tests/tax-rules/tax-rules.test.ts
import { describe, it, expect } from 'vitest';
import taxRules2025 from '../../tax-rules/2025.json';

describe('2025 tax rules data', () => {
  it('has standard deductions for all filing statuses', () => {
    expect(taxRules2025.standardDeduction).toHaveProperty('single');
    expect(taxRules2025.standardDeduction).toHaveProperty('married-filing-jointly');
    expect(taxRules2025.standardDeduction).toHaveProperty('married-filing-separately');
    expect(taxRules2025.standardDeduction).toHaveProperty('head-of-household');
    expect(taxRules2025.standardDeduction).toHaveProperty('qualifying-surviving-spouse');
  });

  it('has tax brackets for all filing statuses', () => {
    const statuses = ['single', 'married-filing-jointly', 'married-filing-separately', 'head-of-household'];
    for (const status of statuses) {
      const brackets = taxRules2025.brackets[status];
      expect(brackets.length).toBeGreaterThan(0);
      expect(brackets[0].rate).toBe(0.10);
    }
  });

  it('has SALT cap', () => {
    expect(taxRules2025.saltCap).toBe(10000);
  });

  it('has social security wage base', () => {
    expect(taxRules2025.socialSecurityWageBase).toBeGreaterThan(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/tax-rules/tax-rules.test.ts`
Expected: FAIL — cannot find module

**Step 3: Create tax-rules/2025.json**

Populate with 2025 tax year data. Use IRS published values for 2025:
- Standard deductions: single $15,000; MFJ $30,000; MFS $15,000; HOH $22,500; QSS $30,000 (use actual IRS 2025 values — research if needed)
- Tax brackets for each filing status (7 brackets: 10%, 12%, 22%, 24%, 32%, 35%, 37%)
- SALT cap: $10,000
- Social Security wage base
- Self-employment tax rate (15.3% — 12.4% SS + 2.9% Medicare)
- Qualified dividend / long-term capital gains rates (0%, 15%, 20%)
- Additional Medicare tax threshold
- Child tax credit amount

**Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/tax-rules/tax-rules.test.ts`
Expected: all tests PASS

**Step 5: Commit**

```bash
git add tax-rules/2025.json tests/tax-rules/
git commit -m "feat: add 2025 tax rules data (brackets, deductions, credits)"
```

---

### Task 4: LLM Provider Abstraction

**Files:**
- Create: `src/llm/provider.ts` (interface)
- Create: `src/llm/claude.ts`
- Create: `src/llm/openai.ts`
- Create: `src/llm/gemini.ts`
- Create: `src/llm/factory.ts`
- Create: `src/llm/index.ts`
- Test: `tests/llm/factory.test.ts`

**Step 1: Write the failing test**

```typescript
// tests/llm/factory.test.ts
import { describe, it, expect } from 'vitest';
import { createLLMProvider } from '../../src/llm/factory.js';

describe('LLM provider factory', () => {
  it('throws on unsupported provider', () => {
    expect(() => createLLMProvider('unsupported', 'key')).toThrow('Unsupported LLM provider');
  });

  it('creates claude provider', () => {
    const provider = createLLMProvider('claude', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('claude');
  });

  it('creates openai provider', () => {
    const provider = createLLMProvider('openai', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('openai');
  });

  it('creates gemini provider', () => {
    const provider = createLLMProvider('gemini', 'test-key');
    expect(provider).toBeDefined();
    expect(provider.name).toBe('gemini');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/llm/factory.test.ts`
Expected: FAIL

**Step 3: Create src/llm/provider.ts**

```typescript
export interface LLMProvider {
  name: string;
  complete(prompt: string): Promise<string>;
  completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string>;
}
```

**Step 4: Implement src/llm/claude.ts, openai.ts, gemini.ts**

Each implements `LLMProvider`. The constructor takes an API key and stores it. The `complete` and `completeWithImage` methods call the respective SDK. For now, install the SDKs:

```bash
npm install @anthropic-ai/sdk openai @google/generative-ai
```

Claude: uses `Anthropic` client, `messages.create` with `claude-sonnet-4-20250514` model.
OpenAI: uses `OpenAI` client, `chat.completions.create` with `gpt-4o` model. For images, pass image as base64 content part.
Gemini: uses `GoogleGenerativeAI` client, `getGenerativeModel('gemini-2.0-flash')`. For images, pass inline data part.

**Step 5: Create src/llm/factory.ts**

```typescript
import { LLMProvider } from './provider.js';
import { ClaudeProvider } from './claude.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';

export function createLLMProvider(providerName: string, apiKey: string): LLMProvider {
  switch (providerName) {
    case 'claude': return new ClaudeProvider(apiKey);
    case 'openai': return new OpenAIProvider(apiKey);
    case 'gemini': return new GeminiProvider(apiKey);
    default: throw new Error(`Unsupported LLM provider: ${providerName}`);
  }
}
```

**Step 6: Create src/llm/index.ts** — re-export provider interface, factory, and implementations.

**Step 7: Run tests to verify they pass**

Run: `npx vitest run tests/llm/factory.test.ts`
Expected: all tests PASS

**Step 8: Commit**

```bash
git add src/llm/ tests/llm/
git commit -m "feat: add LLM provider abstraction with Claude, OpenAI, and Gemini"
```

---

### Task 5: Document Parsers

**Files:**
- Create: `src/parsers/classifier.ts`
- Create: `src/parsers/extractor.ts`
- Create: `src/parsers/pdf-reader.ts`
- Create: `src/parsers/file-reader.ts`
- Create: `src/parsers/validators.ts`
- Create: `src/parsers/index.ts`
- Test: `tests/parsers/classifier.test.ts`
- Test: `tests/parsers/validators.test.ts`

**Step 1: Write failing tests for validators**

```typescript
// tests/parsers/validators.test.ts
import { describe, it, expect } from 'vitest';
import { validateW2, validateSSN } from '../../src/parsers/validators.js';

describe('validateSSN', () => {
  it('accepts valid SSN format', () => {
    expect(validateSSN('123-45-6789')).toBe(true);
  });
  it('rejects invalid SSN', () => {
    expect(validateSSN('000-00-0000')).toBe(false);
    expect(validateSSN('abc')).toBe(false);
  });
});

describe('validateW2', () => {
  it('flags when withholding exceeds wages', () => {
    const errors = validateW2({ wages: 50000, federalWithheld: 60000 });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain('withholding');
  });
  it('returns no errors for valid data', () => {
    const errors = validateW2({ wages: 50000, federalWithheld: 8000 });
    expect(errors).toHaveLength(0);
  });
});
```

**Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/parsers/validators.test.ts`
Expected: FAIL

**Step 3: Implement src/parsers/validators.ts**

Pure validation functions: `validateSSN`, `validateW2`, `validateInterest1099`, etc. Each returns an array of error strings (empty if valid). Checks: withholding ≤ wages, SSN format `\d{3}-\d{2}-\d{4}` and not all zeros, amounts are non-negative.

**Step 4: Run validator tests**

Run: `npx vitest run tests/parsers/validators.test.ts`
Expected: PASS

**Step 5: Write failing test for classifier**

```typescript
// tests/parsers/classifier.test.ts
import { describe, it, expect } from 'vitest';
import { buildClassificationPrompt, parseClassificationResponse } from '../../src/parsers/classifier.js';

describe('classifier', () => {
  it('builds a classification prompt', () => {
    const prompt = buildClassificationPrompt('sample document text');
    expect(prompt).toContain('W-2');
    expect(prompt).toContain('1099-INT');
    expect(prompt).toContain('sample document text');
  });

  it('parses a valid classification response', () => {
    const result = parseClassificationResponse('{"documentType": "W-2", "confidence": 0.95}');
    expect(result.documentType).toBe('W-2');
    expect(result.confidence).toBe(0.95);
  });

  it('returns unknown for unparseable response', () => {
    const result = parseClassificationResponse('garbage text');
    expect(result.documentType).toBe('unknown');
  });
});
```

**Step 6: Implement src/parsers/classifier.ts**

`buildClassificationPrompt(textContent: string): string` — builds a prompt asking the LLM to classify the document as one of the supported types and return JSON `{ documentType, confidence }`.

`parseClassificationResponse(response: string): { documentType: string; confidence: number }` — parses the LLM JSON response, defaults to `{ documentType: 'unknown', confidence: 0 }` on failure.

`classifyDocument(llm: LLMProvider, content: string | Buffer, mimeType?: string): Promise<{ documentType: string; confidence: number }>` — orchestrates: calls llm.complete (text) or llm.completeWithImage (image/scanned PDF).

**Step 7: Implement src/parsers/extractor.ts**

`buildExtractionPrompt(documentType: string, textContent: string): string` — prompt per document type asking LLM to extract fields into the matching schema as JSON.

`extractDocumentData(llm: LLMProvider, documentType: string, content: string | Buffer, mimeType?: string): Promise<unknown>` — calls LLM, parses response, validates against the Zod schema for that document type.

**Step 8: Implement src/parsers/pdf-reader.ts**

Uses `pdf-lib` (PDFDocument.load + getPages + extractText if possible) or a lightweight text extraction approach. For scanned PDFs (no extractable text), returns the page as an image buffer for vision API. Consider using `pdf-parse` package for text extraction:

```bash
npm install pdf-parse
npm install -D @types/pdf-parse
```

**Step 9: Implement src/parsers/file-reader.ts**

`readDocumentFile(filePath: string): Promise<{ content: string | Buffer; mimeType: string; isImage: boolean }>` — reads the file, detects type by extension (.pdf, .png, .jpg, .csv, .json), returns appropriate content. For CSV/JSON, returns parsed text. For images, returns Buffer.

**Step 10: Create src/parsers/index.ts**

Export a top-level `parseDocument(llm: LLMProvider, filePath: string)` that chains: readFile → classify → extract → validate. Returns `{ documentType, data, validationErrors }`.

**Step 11: Run all parser tests**

Run: `npx vitest run tests/parsers/`
Expected: all PASS

**Step 12: Commit**

```bash
git add src/parsers/ tests/parsers/
git commit -m "feat: add document parsers with classification, extraction, and validation"
```

---

### Task 6: Tax Calculator — Core Engine

**Files:**
- Create: `src/calculator/utils.ts`
- Create: `src/calculator/schedule-a.ts`
- Create: `src/calculator/schedule-b.ts`
- Create: `src/calculator/schedule-c.ts`
- Create: `src/calculator/schedule-d.ts`
- Create: `src/calculator/schedule-1.ts`
- Create: `src/calculator/form-1040.ts`
- Create: `src/calculator/index.ts`
- Test: `tests/calculator/utils.test.ts`
- Test: `tests/calculator/schedule-b.test.ts`
- Test: `tests/calculator/form-1040.test.ts`

This is the largest task. Build bottom-up: utils → simple schedules → complex schedules → 1040.

**Step 1: Write failing tests for utils**

```typescript
// tests/calculator/utils.test.ts
import { describe, it, expect } from 'vitest';
import { calculateBracketTax, sumLineItems } from '../../src/calculator/utils.js';

describe('calculateBracketTax', () => {
  it('computes tax for income in the first bracket only', () => {
    // 10% on $10,000
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
    ];
    expect(calculateBracketTax(10000, brackets)).toBeCloseTo(1000);
  });

  it('computes tax across multiple brackets', () => {
    const brackets = [
      { min: 0, max: 11925, rate: 0.10 },
      { min: 11925, max: 48475, rate: 0.12 },
    ];
    // 10% on 11925 = 1192.50, 12% on (20000-11925)=8075 = 969
    expect(calculateBracketTax(20000, brackets)).toBeCloseTo(2161.50);
  });

  it('returns 0 for 0 income', () => {
    const brackets = [{ min: 0, max: 11925, rate: 0.10 }];
    expect(calculateBracketTax(0, brackets)).toBe(0);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/calculator/utils.test.ts`
Expected: FAIL

**Step 3: Implement src/calculator/utils.ts**

```typescript
import type { LineItem } from '../models/tax-result.js';

export interface TaxBracket {
  min: number;
  max: number;
  rate: number;
}

export function calculateBracketTax(taxableIncome: number, brackets: TaxBracket[]): number {
  let tax = 0;
  for (const bracket of brackets) {
    if (taxableIncome <= bracket.min) break;
    const taxableInBracket = Math.min(taxableIncome, bracket.max) - bracket.min;
    tax += taxableInBracket * bracket.rate;
  }
  return Math.round(tax * 100) / 100;
}

export function lineItem(line: string, value: number, label: string, derivedFrom?: string[]): LineItem {
  return { line, value: Math.round(value * 100) / 100, label, derivedFrom };
}
```

**Step 4: Run utils tests**

Run: `npx vitest run tests/calculator/utils.test.ts`
Expected: PASS

**Step 5: Write failing tests for Schedule B**

```typescript
// tests/calculator/schedule-b.test.ts
import { describe, it, expect } from 'vitest';
import { calculateScheduleB } from '../../src/calculator/schedule-b.js';

describe('Schedule B', () => {
  it('sums interest income from multiple 1099-INT', () => {
    const profile = {
      income: {
        interest: [
          { payerName: 'Bank A', interestIncome: 500, federalWithheld: 0 },
          { payerName: 'Bank B', interestIncome: 300, federalWithheld: 0 },
        ],
        dividends: [],
      },
    };
    const result = calculateScheduleB(profile as any);
    const totalInterest = result.lineItems.find(l => l.line === 'scheduleB.line4');
    expect(totalInterest?.value).toBe(800);
  });

  it('sums ordinary dividends from multiple 1099-DIV', () => {
    const profile = {
      income: {
        interest: [],
        dividends: [
          { payerName: 'Fund A', ordinaryDividends: 1000, qualifiedDividends: 800 },
          { payerName: 'Fund B', ordinaryDividends: 500, qualifiedDividends: 200 },
        ],
      },
    };
    const result = calculateScheduleB(profile as any);
    const totalDividends = result.lineItems.find(l => l.line === 'scheduleB.line6');
    expect(totalDividends?.value).toBe(1500);
  });
});
```

**Step 6: Implement Schedule B** — sum interest (Part I → line 4), sum dividends (Part II → line 6). Return `FormResult` with lineItems.

**Step 7: Implement remaining schedules**

Each schedule is a pure function: `calculateScheduleX(profile: TaxpayerProfile): FormResult`

- **Schedule A**: Sum itemized deductions. Apply SALT cap ($10,000). Lines: medical (with 7.5% AGI threshold), state/local taxes (capped), mortgage interest, charitable, total.
- **Schedule C**: Revenue minus expenses = net profit/loss. Lines: gross income, total expenses, net profit.
- **Schedule D**: Sum short-term and long-term capital gains/losses from 1099-B transactions. Apply $3,000 net capital loss limit.
- **Schedule 1**: Aggregates additional income (Schedule C profit on line 3, other income) and adjustments (half of SE tax). Produces line 10 (total adjustments) and line 26 (total additional income).

**Step 8: Write failing test for Form 1040**

```typescript
// tests/calculator/form-1040.test.ts
import { describe, it, expect } from 'vitest';
import { calculateTaxReturn } from '../../src/calculator/index.js';

describe('Form 1040 — simple W-2 single filer', () => {
  it('computes correct tax for $75,000 wages, single filer, standard deduction', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single',
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' },
      dependents: [],
      income: {
        wages: [{ wages: 75000, federalWithheld: 12000 }],
        interest: [],
        dividends: [],
        selfEmployment: [],
        capitalGains: [],
        otherIncome: [],
      },
      deductions: { strategy: 'standard' },
    };
    const result = calculateTaxReturn(profile as any);

    // Line 1a: wages = 75000
    const wages = result.forms.find(f => f.formId === '1040')?.lineItems.find(l => l.line === '1040.line1a');
    expect(wages?.value).toBe(75000);

    // Total tax should be positive
    expect(result.totalTax).toBeGreaterThan(0);

    // Refund or owed should be computed
    expect(result.totalWithheld).toBe(12000);
    expect(result.totalRefundOrOwed).toBeDefined();
  });
});
```

**Step 9: Implement src/calculator/form-1040.ts**

Pure function `calculateForm1040(profile, scheduleResults)` that walks through 1040 line by line:
- Line 1a: total wages (sum W-2 box 1)
- Line 2a: tax-exempt interest, Line 2b: taxable interest (from Schedule B)
- Line 3a: qualified dividends, Line 3b: ordinary dividends (from Schedule B)
- Line 7: capital gain/loss (from Schedule D)
- Line 8: other income (from Schedule 1, line 10)
- Line 9: total income
- Line 10: adjustments (from Schedule 1, line 26)
- Line 11: AGI
- Line 12: standard or itemized deduction
- Line 13: qualified business income deduction (skip for v1, set to 0)
- Line 14: total deductions
- Line 15: taxable income (line 11 - line 14, min 0)
- Line 16: tax (apply brackets to line 15; use capital gains rates for qualified dividends + LTCG)
- Lines 17-23: credits (skip for v1 beyond basic)
- Line 24: total tax
- Line 25: federal tax withheld (sum all W-2 box 2 + 1099 withholdings)
- Line 33: total payments
- Line 34: overpaid (if payments > tax)
- Line 37: amount owed (if tax > payments)

**Step 10: Implement src/calculator/index.ts**

```typescript
export function calculateTaxReturn(profile: TaxpayerProfile): TaxResult {
  const scheduleB = calculateScheduleB(profile);
  const scheduleC = calculateScheduleC(profile);
  const scheduleD = calculateScheduleD(profile);
  const scheduleA = calculateScheduleA(profile); // needs AGI for medical threshold
  const schedule1 = calculateSchedule1(profile, { scheduleC });
  const form1040 = calculateForm1040(profile, { scheduleA, scheduleB, scheduleC, scheduleD, schedule1 });

  const forms = [form1040, schedule1, scheduleA, scheduleB, scheduleC, scheduleD].filter(f => f.lineItems.length > 0);

  const totalTax = form1040.lineItems.find(l => l.line === '1040.line24')?.value ?? 0;
  const totalWithheld = form1040.lineItems.find(l => l.line === '1040.line33')?.value ?? 0;
  const totalRefundOrOwed = totalWithheld - totalTax;

  return {
    forms,
    totalTax,
    totalWithheld,
    totalRefundOrOwed,
    summary: generateSummary(form1040, totalRefundOrOwed),
  };
}
```

**Step 11: Run all calculator tests**

Run: `npx vitest run tests/calculator/`
Expected: all PASS

**Step 12: Commit**

```bash
git add src/calculator/ tests/calculator/ tax-rules/
git commit -m "feat: add deterministic tax calculator with 1040 and schedules A, B, C, D, 1"
```

---

### Task 7: Normalizer + Q&A

**Files:**
- Create: `src/normalizer/profile-builder.ts`
- Create: `src/normalizer/optimizer.ts`
- Create: `src/normalizer/questions.ts`
- Create: `src/normalizer/index.ts`
- Test: `tests/normalizer/profile-builder.test.ts`
- Test: `tests/normalizer/optimizer.test.ts`

**Step 1: Write failing test for profile builder**

```typescript
// tests/normalizer/profile-builder.test.ts
import { describe, it, expect } from 'vitest';
import { buildInitialProfile } from '../../src/normalizer/profile-builder.js';

describe('buildInitialProfile', () => {
  it('merges two W-2s into the income.wages array', () => {
    const parsedDocs = [
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 50000, federalWithheld: 7000 } },
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 25000, federalWithheld: 3000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.income.wages).toHaveLength(2);
    expect(profile.taxpayer?.firstName).toBe('Jane');
  });

  it('identifies missing fields that need user input', () => {
    const parsedDocs = [
      { documentType: 'W-2', data: { employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' }, wages: 50000 } },
    ];
    const profile = buildInitialProfile(parsedDocs as any);
    expect(profile.missingFields).toContain('filingStatus');
    expect(profile.missingFields).toContain('taxpayer.address');
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run tests/normalizer/profile-builder.test.ts`
Expected: FAIL

**Step 3: Implement src/normalizer/profile-builder.ts**

`buildInitialProfile(parsedDocs)` — iterates parsed documents, populates the TaxpayerProfile fields it can, and returns a partial profile with a `missingFields` array listing what still needs user input.

**Step 4: Write failing test for optimizer**

```typescript
// tests/normalizer/optimizer.test.ts
import { describe, it, expect } from 'vitest';
import { compareFilingStatuses, compareDeductionStrategies } from '../../src/normalizer/optimizer.js';

describe('optimizer', () => {
  it('compares filing statuses and returns ranked options', () => {
    const partialProfile = {
      taxYear: 2025,
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' },
      spouse: { firstName: 'John', lastName: 'Doe', ssn: '987-65-4321' },
      dependents: [],
      income: { wages: [{ wages: 80000, federalWithheld: 12000 }, { wages: 60000, federalWithheld: 8000 }], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard' },
    };
    const options = compareFilingStatuses(partialProfile as any, ['married-filing-jointly', 'married-filing-separately']);
    expect(options.length).toBe(2);
    expect(options[0].totalTax).toBeLessThanOrEqual(options[1].totalTax); // best first
    expect(options[0].filingStatus).toBeDefined();
  });

  it('compares standard vs itemized deductions', () => {
    const profile = {
      taxYear: 2025,
      filingStatus: 'single',
      taxpayer: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789' },
      dependents: [],
      income: { wages: [{ wages: 100000, federalWithheld: 18000 }], interest: [], dividends: [], selfEmployment: [], capitalGains: [], otherIncome: [] },
      deductions: { strategy: 'standard', itemized: { stateAndLocalTaxes: 10000, mortgageInterest: 12000, charitableContributions: 3000 } },
    };
    const options = compareDeductionStrategies(profile as any);
    expect(options.length).toBe(2);
    expect(options[0].totalTax).toBeLessThanOrEqual(options[1].totalTax);
  });
});
```

**Step 5: Implement src/normalizer/optimizer.ts**

`compareFilingStatuses(partialProfile, eligibleStatuses)` — for each status, clones the profile, sets filingStatus, calls `calculateTaxReturn`, collects `{ filingStatus, totalTax, totalRefundOrOwed }`. Sorts by lowest totalTax. Returns ranked array.

`compareDeductionStrategies(profile)` — runs calculator with `strategy: 'standard'` and `strategy: 'itemized'`. Returns ranked array.

Both functions import and call the calculator from Task 6 — same deterministic engine.

**Step 6: Implement src/normalizer/questions.ts**

`generateQuestions(missingFields, llm, context)` — for each missing field, either generates a hardcoded question (filing status, address) or uses the LLM to generate a contextual question. Returns `{ field, question, choices? }[]`.

**Step 7: Implement src/normalizer/index.ts**

`normalizeProfile(parsedDocs, llm, askUser)` — orchestrates:
1. Build initial profile
2. For each missing field, ask user (via `askUser` callback — this decouples from CLI)
3. If multiple filing statuses eligible, run optimizer, present comparison, ask user
4. Run deduction optimizer, present comparison, ask user
5. Return finalized `TaxpayerProfile`

The `askUser` parameter is `(question: string, choices?: string[]) => Promise<string>` — injected by the CLI layer.

**Step 8: Run all normalizer tests**

Run: `npx vitest run tests/normalizer/`
Expected: all PASS

**Step 9: Commit**

```bash
git add src/normalizer/ tests/normalizer/
git commit -m "feat: add normalizer with profile building, optimizer, and Q&A"
```

---

### Task 8: PDF Filler

**Files:**
- Create: `src/filler/field-maps/form-1040.ts`
- Create: `src/filler/fill-pdf.ts`
- Create: `src/filler/summary-writer.ts`
- Create: `src/filler/index.ts`
- Create: `forms/` (directory — download blank IRS PDFs)
- Test: `tests/filler/fill-pdf.test.ts`

**Step 1: Download blank IRS 1040 PDF**

The blank 2025 IRS Form 1040 PDF needs to be placed in `forms/f1040-2025.pdf`. For schedule PDFs, add `forms/f1040sa-2025.pdf`, `forms/f1040sb-2025.pdf`, etc. These are fillable PDFs with AcroForm fields from the IRS website.

Note: The actual field names in the IRS PDF must be discovered by loading the PDF and calling `form.getFields()` to list all field names. This is a one-time discovery step.

**Step 2: Write failing test**

```typescript
// tests/filler/fill-pdf.test.ts
import { describe, it, expect } from 'vitest';
import { mapResultToFields } from '../../src/filler/field-maps/form-1040.js';

describe('mapResultToFields', () => {
  it('maps 1040 line items to PDF field names', () => {
    const lineItems = [
      { line: '1040.line1a', value: 75000, label: 'Wages' },
      { line: '1040.line11', value: 60000, label: 'AGI' },
    ];
    const fields = mapResultToFields(lineItems);
    expect(Object.keys(fields).length).toBeGreaterThan(0);
    // Each mapped field should have a string value (PDF fields are text)
    for (const value of Object.values(fields)) {
      expect(typeof value).toBe('string');
    }
  });
});
```

**Step 3: Run test to verify it fails**

Run: `npx vitest run tests/filler/fill-pdf.test.ts`
Expected: FAIL

**Step 4: Implement src/filler/field-maps/form-1040.ts**

Maps our `1040.lineXX` identifiers to the actual PDF field names in the IRS form. `mapResultToFields(lineItems)` returns `Record<string, string>` — PDF field name → string value.

The exact field names need to be discovered from the IRS PDF. Write a helper script (`scripts/inspect-pdf-fields.ts`) that loads the PDF, calls `form.getFields()`, and prints all field names. This is run once during development.

**Step 5: Implement src/filler/fill-pdf.ts**

```typescript
import { PDFDocument } from 'pdf-lib';
import fs from 'fs/promises';

export async function fillPdf(
  templatePath: string,
  outputPath: string,
  fieldValues: Record<string, string>,
): Promise<void> {
  const templateBytes = await fs.readFile(templatePath);
  const pdfDoc = await PDFDocument.load(templateBytes);
  const form = pdfDoc.getForm();

  for (const [fieldName, value] of Object.entries(fieldValues)) {
    try {
      const field = form.getTextField(fieldName);
      field.setText(value);
    } catch {
      console.warn(`PDF field not found: ${fieldName}`);
    }
  }

  const pdfBytes = await pdfDoc.save();
  await fs.writeFile(outputPath, pdfBytes);
}
```

**Step 6: Implement src/filler/summary-writer.ts**

`writeSummary(result: TaxResult, outputPath: string)` — writes a plain-text summary.txt with:
- Filing status, tax year
- Income breakdown by source
- Deductions taken
- Total tax, total withheld, refund/owed
- Line-by-line trace for each form

**Step 7: Implement src/filler/index.ts**

`fillAllForms(result: TaxResult, workspacePath: string)` — orchestrates: creates output/ directory, fills 1040 PDF, fills applicable schedule PDFs, writes summary.txt.

**Step 8: Run tests**

Run: `npx vitest run tests/filler/`
Expected: PASS

**Step 9: Commit**

```bash
git add src/filler/ tests/filler/ forms/ scripts/
git commit -m "feat: add PDF filler with field mapping and summary writer"
```

---

### Task 9: CLI Entry Point + Pipeline Orchestration

**Files:**
- Modify: `src/index.ts`
- Create: `src/cli/cli.ts`
- Create: `src/cli/prompts.ts`
- Create: `src/pipeline.ts`

**Step 1: Implement src/cli/prompts.ts**

Wraps `@inquirer/prompts` to provide the `askUser` callback function that the normalizer expects:

```typescript
import { select, input } from '@inquirer/prompts';

export async function askUser(question: string, choices?: string[]): Promise<string> {
  if (choices && choices.length > 0) {
    return select({
      message: question,
      choices: choices.map(c => ({ name: c, value: c })),
    });
  }
  return input({ message: question });
}
```

**Step 2: Implement src/cli/cli.ts**

Uses `commander` to parse CLI args:

```typescript
import { Command } from 'commander';

export function parseArgs(): { workspace: string } {
  const program = new Command()
    .name('ai-tax-filing')
    .description('AI-powered tax filing tool')
    .option('-w, --workspace <path>', 'Path to workspace directory', '.')
    .parse();

  return { workspace: program.opts().workspace };
}
```

**Step 3: Implement src/pipeline.ts**

The main pipeline orchestration:

```typescript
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
    parsedDocs.push(result);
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
```

**Step 4: Update src/index.ts**

```typescript
#!/usr/bin/env node
import 'dotenv/config';
import { parseArgs } from './cli/cli.js';
import { runPipeline } from './pipeline.js';

const { workspace } = parseArgs();
runPipeline(workspace).catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
```

**Step 5: Manual integration test**

Create a test workspace with a sample document and run end-to-end:

```bash
mkdir -p test-workspace/documents
# Add a sample W-2 PDF or create a mock
npm start -- --workspace ./test-workspace
```

Expected: Tool scans documents, asks questions, produces output.

**Step 6: Commit**

```bash
git add src/cli/ src/pipeline.ts src/index.ts
git commit -m "feat: add CLI entry point and pipeline orchestration"
```

---

### Task 10: End-to-End Test + Polish

**Files:**
- Create: `tests/e2e/pipeline.test.ts`
- Create: `tests/fixtures/` (mock document data)
- Modify: `README.md` (final polish if needed)

**Step 1: Create test fixtures**

Create mock parsed document data in `tests/fixtures/` — JSON files representing already-parsed W-2, 1099 data. This avoids needing real PDFs or LLM calls in tests.

**Step 2: Write E2E test with mocked LLM**

```typescript
// tests/e2e/pipeline.test.ts
import { describe, it, expect, vi } from 'vitest';
import { calculateTaxReturn } from '../../src/calculator/index.js';
import { buildInitialProfile } from '../../src/normalizer/profile-builder.js';

describe('end-to-end: W-2 single filer', () => {
  it('produces correct tax result from parsed documents to final calculation', () => {
    const parsedDocs = [
      {
        documentType: 'W-2',
        data: {
          employer: { name: 'Acme Corp', ein: '12-3456789' },
          employee: { firstName: 'Jane', lastName: 'Doe', ssn: '123-45-6789', address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' } },
          wages: 75000,
          federalWithheld: 12000,
          socialSecurityWages: 75000,
          socialSecurityTax: 4650,
          medicareWages: 75000,
          medicareTax: 1087.50,
        },
      },
    ];

    const initialProfile = buildInitialProfile(parsedDocs as any);

    // Simulate user answers
    const profile = {
      ...initialProfile,
      taxYear: 2025,
      filingStatus: 'single' as const,
      taxpayer: parsedDocs[0].data.employee,
      dependents: [],
      deductions: { strategy: 'standard' as const },
    };

    const result = calculateTaxReturn(profile as any);

    expect(result.totalTax).toBeGreaterThan(0);
    expect(result.totalWithheld).toBe(12000);
    expect(result.forms.some(f => f.formId === '1040')).toBe(true);
    expect(result.summary).toBeTruthy();
  });
});
```

**Step 3: Run full test suite**

Run: `npx vitest run`
Expected: all tests PASS

**Step 4: Commit**

```bash
git add tests/e2e/ tests/fixtures/
git commit -m "feat: add end-to-end test with mock data"
```

**Step 5: Final commit — verify everything**

```bash
npm run build
npm test
```

Expected: TypeScript compiles cleanly, all tests pass.

---

## Task Dependency Graph

```
Task 1 (Scaffolding)
  ├→ Task 2 (Data Models)
  │    └→ Task 6 (Calculator) ←── Task 3 (Tax Rules)
  │         └→ Task 7 (Normalizer)
  ├→ Task 4 (LLM Abstraction)
  │    └→ Task 5 (Parsers) → Task 7
  │                            └→ Task 9 (CLI + Pipeline)
  └→ Task 8 (PDF Filler) ←── Task 6
                               └→ Task 9
                                    └→ Task 10 (E2E Test)
```

Tasks 2, 3, 4 can be parallelized after Task 1.
Tasks 5, 6 can be parallelized after their dependencies.
Tasks 7, 8 can be parallelized after Task 6.
Task 9 depends on everything.
Task 10 is the final integration check.
