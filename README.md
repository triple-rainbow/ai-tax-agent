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
