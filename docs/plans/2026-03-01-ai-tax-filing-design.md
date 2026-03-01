# AI Tax Filing Tool — Design Document

**Date**: 2026-03-01
**Tax Year**: 2025
**Stack**: TypeScript / Node.js CLI

## Overview

A command-line tool that reads a user's tax documents (W-2, 1099, prior returns, etc.), extracts data using an LLM, performs deterministic tax calculations in code, and produces a filled IRS 1040 PDF. The tool interactively asks the user clarifying questions and recommends optimal filing strategies.

## Architecture: 4-Stage Pipeline

```
[Parse] → [Normalize + Q&A ⇄ Calculator (simulations)] → [Calculator (final)] → [Fill PDF]
```

### Stage 1: Document Parser

Auto-classifies and extracts structured data from user-provided tax documents.

**Supported document types**:
- W-2 (wage statement)
- 1099-INT (interest income)
- 1099-DIV (dividend income)
- 1099-NEC / 1099-MISC (freelance/other income)
- 1099-B (brokerage/capital gains)
- Prior year 1040 return
- Unknown (prompts user to clarify)

**Supported input formats**:
- PDF (text-based parsed directly; scanned/image-based via LLM vision)
- Images (PNG, JPG — always via LLM vision)
- CSV/JSON (parsed programmatically; LLM only if schema is ambiguous)

**Extraction**: Each document type has a defined TypeScript schema. The LLM extracts fields into typed objects (e.g., W-2 → employer info, wages, withholdings).

**Validation**: Sanity checks run after extraction (e.g., withholding ≤ wages, valid SSN format). Inconsistencies flagged for user confirmation.

### Stage 2: Normalizer + Interactive Q&A

Merges all parsed documents into a unified `TaxpayerProfile`. Identifies missing or ambiguous information and asks the user interactively.

**Key data model**:
```typescript
interface TaxpayerProfile {
  taxYear: 2025;
  filingStatus: 'single' | 'married-filing-jointly' | 'married-filing-separately'
    | 'head-of-household' | 'qualifying-surviving-spouse';
  taxpayer: PersonInfo;
  spouse?: PersonInfo;
  dependents: Dependent[];
  income: {
    wages: W2Data[];
    interest: Interest1099Data[];
    dividends: Dividend1099Data[];
    selfEmployment: SelfEmploymentData[];
    capitalGains: CapitalGainsData[];
    otherIncome: OtherIncomeData[];
  };
  deductions: {
    strategy: 'standard' | 'itemized';
    itemized?: ItemizedDeductions;
  };
  priorReturn?: PriorReturnData;
}
```

**Optimization simulations**: For decisions where multiple options are valid (filing status, deduction strategy), the normalizer calls the **same tax calculator from Stage 3** in simulation mode — running the calculation with each option and presenting a comparison with a recommendation. The user picks, and the profile is finalized.

**Q&A flow**: The LLM generates contextual questions, but the normalizer drives *when* to ask by checking for required fields that aren't yet populated.

### Stage 3: Tax Calculator (Deterministic Engine)

Pure TypeScript — no LLM. Takes a finalized `TaxpayerProfile` and produces line-by-line values.

**Execution order**:
```
Schedule A, B, C, D (independent)
  → Schedule 1 (aggregates from other schedules)
    → 1040 (references schedule totals)
```

**Tax rules as data**: Brackets, standard deductions, SALT caps, etc. live in `tax-rules/2025.json`. New tax years are supported by adding a new data file.

**Auditability**: Returns a trace of every line item with its value, label, and derivation:
```typescript
interface LineItem {
  line: string;        // e.g., "1040.line11"
  value: number;
  label: string;       // "Adjusted Gross Income"
  derivedFrom?: string[]; // ["1040.line9", "schedule1.line26"]
}
```

### Stage 4: PDF Filler

Maps calculated values to official IRS 1040 PDF form fields using `pdf-lib`.

**Field mapping**: A maintained mapping from line item IDs to PDF AcroForm field names.

**Output** (written to workspace `output/` directory):
- `1040-2025.pdf` — filled 1040 form
- `schedule-a-2025.pdf`, `schedule-c-2025.pdf`, etc. — if applicable
- `summary.txt` — human-readable breakdown of all calculations and line-by-line trace

## Form Scope

- IRS Form 1040
- Schedule 1 (Additional Income and Adjustments)
- Schedule A (Itemized Deductions)
- Schedule B (Interest and Ordinary Dividends)
- Schedule C (Profit or Loss from Business / Self-Employment)
- Schedule D (Capital Gains and Losses)

All filing statuses supported: Single, Married Filing Jointly, Married Filing Separately, Head of Household, Qualifying Surviving Spouse.

## LLM Provider Abstraction

Configurable provider selected at startup via environment variable:

```typescript
interface LLMProvider {
  complete(prompt: string): Promise<string>;
  completeWithImage(prompt: string, image: Buffer, mimeType: string): Promise<string>;
}
```

**Supported providers**: Claude, OpenAI, Gemini.

**Configuration**:
```bash
LLM_PROVIDER=claude   # or "openai" or "gemini"
ANTHROPIC_API_KEY=sk-...
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
```

## Project Structure

```
ai-tax-filing/
├── src/
│   ├── cli/              # CLI entry point, argument parsing, interactive prompts
│   ├── parsers/          # Document parsers (PDF, image, CSV/JSON)
│   ├── llm/              # LLM provider abstraction (Claude, OpenAI, Gemini)
│   ├── models/           # TypeScript types (W2Data, TaxpayerProfile, etc.)
│   ├── normalizer/       # Merges parsed docs into profile + Q&A + simulations
│   ├── calculator/       # Deterministic tax math — 1040 + schedules
│   ├── filler/           # PDF form filling
│   └── index.ts          # Main pipeline orchestration
├── tax-rules/            # Tax tables, brackets, standard deductions (JSON)
├── forms/                # Blank IRS PDF forms (1040, schedules)
├── tests/
├── docs/
├── README.md
└── package.json
```

## User Workspace

Users create a workspace directory and drop documents into `documents/`:

```
my-taxes-2025/
├── documents/            # User drops all tax docs here
│   ├── w2.pdf
│   ├── 1099-int.pdf
│   ├── prior-return-2024.pdf
│   └── brokerage.csv
└── output/               # Tool generates filled forms here
    ├── 1040-2025.pdf
    ├── schedule-c-2025.pdf
    └── summary.txt
```

## CLI Interface

```bash
# Run from a workspace directory containing documents/
ai-tax-filing

# Or specify the workspace
ai-tax-filing --workspace ./my-taxes-2025
```

The tool scans `documents/`, auto-classifies each file, and proceeds through the pipeline interactively.
