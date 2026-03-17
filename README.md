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

- **PDF** — W-2, 1099-INT, 1099-DIV, 1099-NEC, 1099-B, 1099-R, SSA-1099, 1098-T, prior year returns
- **Images** (PNG, JPG) — photos or scans of paper documents
- **CSV/JSON** — brokerage statements, crypto transactions

The tool auto-classifies each document — no need to rename or label them.

### 3. Run the tool

```bash
# From inside your workspace directory
cd my-taxes-2025
npx ai-tax-filing

# Or specify the workspace path
npx ai-tax-filing ./my-taxes-2025
```

### 4. Answer questions

The tool will ask you clarifying questions when needed (filing status, dependents, deduction preferences, etc.). It will also recommend the optimal filing strategy based on your documents.

**Privacy**: The tool never asks you to type in SSNs. SSNs in your documents are automatically redacted before being sent to the LLM. The final PDF leaves SSN fields as "FILL IN" for you to complete by hand. The agent only collects information that affects tax calculations — names, dates of birth, and dependent relationships.

### 5. Get your results

Output is written to `output/` in your workspace:

- `1040-2025.pdf` — your filled Form 1040
- `schedule-*.pdf` — any applicable schedules
- `summary.txt` — plain-English breakdown of all calculations

## Supported Forms and Schedules

### Form 1040 — U.S. Individual Income Tax Return

All five filing statuses are supported:

- Single
- Married Filing Jointly
- Married Filing Separately
- Head of Household
- Qualifying Surviving Spouse

### Schedules

| Schedule | Description |
|----------|-------------|
| Schedule 1 | Additional Income and Adjustments to Income (SE income, other income, deductible half of SE tax) |
| Schedule A | Itemized Deductions (medical expenses, SALT with $40,000 cap, mortgage interest, charitable contributions) |
| Schedule B | Interest and Ordinary Dividends (including qualified dividends tracking) |
| Schedule C | Profit or Loss from Business / Sole Proprietorship (1099-NEC income) |
| Schedule D | Capital Gains and Losses (short-term and long-term, $3,000 loss limit) |
| Schedule SE | Self-Employment Tax (Social Security and Medicare, respects wage base cap) |
| Schedule 1-A | OBBBA 2025 Deductions (qualified tips, overtime, car loan interest, senior deduction) |

### Additional Forms

| Form | Description |
|------|-------------|
| Form 6251 | Alternative Minimum Tax (AMT exemption, phaseout, 26%/28% rates) |
| Form 8863 | Education Credits (American Opportunity and Lifetime Learning) |
| Form 8995 | Qualified Business Income Deduction (simplified method) |

## Supported Tax Scenarios

### Income Types

| Source | Input Document | 1040 Lines |
|--------|---------------|------------|
| Wages, salaries, tips | W-2 | Line 1a |
| Taxable interest | 1099-INT | Line 2b |
| Ordinary and qualified dividends | 1099-DIV | Lines 3a, 3b |
| IRA distributions | 1099-R (IRA) | Lines 4a, 4b |
| Pensions and annuities | 1099-R (pension) | Lines 5a, 5b |
| Social Security benefits | SSA-1099 | Lines 6a, 6b |
| Capital gains and losses | 1099-B | Line 7 |
| Business income (self-employment) | 1099-NEC | Line 8 (via Schedule 1) |
| Other income | User-provided | Line 8 (via Schedule 1) |

### Deductions

- **Standard deduction** — All filing statuses, with additional amounts for age 65+ and blind
- **Itemized deductions** (Schedule A):
  - Medical expenses (7.5% AGI threshold)
  - State and local taxes (SALT cap: $40,000 single/$20,000 MFS for 2025)
  - Mortgage interest
  - Charitable contributions
- **QBI deduction** — 20% of qualified business income (simplified, Form 8995)
- **Schedule 1-A deductions** (new for 2025):
  - Qualified tips (up to $25,000, MAGI phaseout)
  - Qualified overtime (up to $12,500/$25,000, MAGI phaseout)
  - Car loan interest on US-assembled vehicles (up to $10,000, MAGI phaseout)
  - Senior standard deduction ($6,000/$12,000, MAGI phaseout)

### Credits

| Credit | Refundable | Description |
|--------|-----------|-------------|
| Child Tax Credit | Partial | $2,200 per qualifying child under 17, phaseout at $200k/$400k AGI |
| American Opportunity (AOTC) | 40% | Up to $2,500 per student, first 4 years of college |
| Lifetime Learning (LLC) | No | Up to $2,000, 20% of qualified expenses |
| Earned Income Credit (EITC) | Yes | Based on earned income and number of qualifying children |

### Other Taxes

| Tax | Description |
|-----|-------------|
| Self-employment tax | 12.4% SS + 2.9% Medicare on 92.35% of net SE income |
| Additional Medicare Tax | 0.9% on earned income above $200k/$250k |
| Net Investment Income Tax | 3.8% on lesser of NII or MAGI above threshold |
| Alternative Minimum Tax | 26%/28% on AMTI above exemption (with phaseout) |

### Payments

| Payment Type | 1040 Line |
|-------------|-----------|
| Federal tax withheld (W-2, 1099, etc.) | Line 25 |
| Estimated tax payments (quarterly) | Line 26 |
| Earned Income Credit | Line 27a |
| Refundable education credit (AOTC) | Line 28 |

### Tax Computation Methods

- **Standard bracket calculation** — Progressive tax rates for ordinary income
- **Qualified Dividends and Capital Gain Tax Worksheet** — Preferential 0%/15%/20% rates for qualified dividends and long-term capital gains
- **Social Security Benefits Worksheet** — Provisional income method to determine taxable portion (50% or 85%)

## 2025 Tax Year Data

Key parameters used by the calculator (from `tax-rules/2025.json`):

| Parameter | Single | MFJ | MFS | HOH |
|-----------|--------|-----|-----|-----|
| Standard deduction | $15,750 | $31,500 | $15,750 | $23,625 |
| Additional (65+/blind) | $2,000 | $1,600 | $1,600 | $2,000 |
| SALT cap | $40,000 | $40,000 | $20,000 | $40,000 |
| SS wage base | $176,100 | | | |
| Child tax credit | $2,200/child | | | |
| EITC max (3 children) | $7,830 | $7,830 | N/A | $7,830 |

## Development

```bash
npm test           # run tests
npm run test:watch # run tests in watch mode
npm run build      # compile TypeScript (src/ → dist/)
npm start          # run directly from src/ via tsx (always up-to-date)
```

**Important:** `npm start` runs from `src/` using `tsx` — changes take effect immediately.
If you run via `node dist/index.js` instead, you must `npm run build` first to recompile, otherwise you'll be running stale code.

### Architecture

```
User ⇄ Agent (LangGraph ReAct loop) ⇄ Tools
                                         ├── parseDocument (LLM + SSN redaction + caching)
                                         ├── profile tools (14 typed tools: addW2, setFilingStatus, etc.)
                                         ├── calculateTaxes (deterministic, no LLM)
                                         ├── fillPDF (deterministic, no LLM)
                                         └── ... (22 tools total)
```

The graph has three nodes: **agent** (LLM), **tools** (`ToolNode`), and **humanInput** (`interrupt`). Tools that modify state (profile tools, situation checklist) return LangGraph `Command` objects to update state directly, with a `ToolMessage` so the LLM sees a clear response.

- **Agent**: LangGraph `StateGraph` with a ReAct loop — decides what to do next (parse, ask, calculate, fill)
- **Profile tools**: 14 typed tools with Zod schemas that constrain LLM output to match exact field names and types. Split from a single `updateProfile` tool to prevent field-name mismatches and leverage function-calling schema validation.
- **State updates**: Tools return `Command({ update: { ... }, messages: [ToolMessage] })` — no intermediate processing node needed.
- **Privacy**: SSNs redacted from document text before LLM sees it; never collected via chat
