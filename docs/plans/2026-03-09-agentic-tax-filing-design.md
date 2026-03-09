# AI Tax Filing Agent — Design Document

**Date**: 2026-03-09
**Tax Year**: 2025
**Stack**: TypeScript / Node.js / LangGraph

## Overview

An agentic CLI tool that guides users through filing their 2025 US federal tax return via a conversational chat loop. Replaces the previous rigid 4-stage pipeline with a single ReAct agent built on LangGraph. The agent autonomously decides what to do next — parse documents, ask questions, run calculations — and can loop back freely at any point.

The deterministic tax calculator and PDF filler are retained as tools the agent invokes. All tax math remains in pure TypeScript — the LLM handles conversation, document understanding, and decision-making only.

## Architecture: ReAct Agent Loop

```
User ⇄ Agent ⇄ Tools (parse, calculate, fill PDF, etc.)
```

A single LangGraph `StateGraph` with three node types:

1. **Agent node** — LLM decides the next action (call a tool, ask the user, or finish)
2. **Tool node** — executes tool calls and returns results to the agent
3. **Human input node** — uses `interrupt()` to pause and wait for user input

```
START → agent → routeAgent? → tools → agent (loop)
                    ↓
               humanInput → agent (loop)
                    ↓
                   END
```

### Routing Logic (`routeAgent`)

1. Agent made tool calls → `"tools"`
2. Agent produced a text response (question/update for user) → `"humanInput"` (interrupt, wait for reply)
3. Completion criteria met AND PDF filled → `END`

## State

```typescript
const AgentState = Annotation.Root({
  messages: MessagesAnnotation,
  taxpayerProfile: Annotation<Partial<TaxpayerProfile>>,
  filingStatus: Annotation<FilingFormStatus>,
  taxSituations: Annotation<TaxSituation[]>,
});
```

### FilingFormStatus

Tracks which form lines are filled vs missing, and validates that all numbers add up.

```typescript
interface FilingFormStatus {
  form1040: LineStatus[];
  schedules: Record<string, LineStatus[]>;
  completionPct: number;
  validationErrors: string[];
}
```

### TaxSituation

Tracks common tax situations the user may have. Drives the agent's Q&A roadmap.

```typescript
interface TaxSituation {
  id: string;
  label: string;
  relatedSchedule?: string;
  selected: boolean;
  processed: boolean;
}
```

### Completion Criteria

All three must be true for the agent to finish:

1. `filingStatus.completionPct === 100` AND `filingStatus.validationErrors.length === 0`
2. Every situation where `selected === true` also has `processed === true`
3. PDF has been filled via `fillPDF` tool

The agent cannot "decide" it's done — the form status and situation checklist are the objective truth.

## Tools

| Tool | Purpose |
|------|---------|
| `scanDocuments` | List files in the workspace `documents/` directory |
| `parseDocument` | Extract structured data from a tax document (PDF/image/CSV) via LLM |
| `updateProfile` | Merge extracted data into the `TaxpayerProfile` in state |
| `validateProfile` | Check profile for data consistency errors (e.g., withholding > wages, missing spouse info for MFJ) |
| `calculateTaxes` | Run the deterministic tax calculator, update `FilingFormStatus` with line items and math validation |
| `fillPDF` | Generate final PDF output from completed line items (called once at the end) |
| `showProgress` | Print current `FilingFormStatus` summary to the user (completion %, missing lines) |
| `showSituationChecklist` | Present multi-select dialog of common tax situations, save selections to state |
| `readInstructions` | Look up 1040 instructions by section or page range from the IRS instructions PDF |

### Tool Details

**`showSituationChecklist`**: Uses `@inquirer/prompts` checkbox prompt. Can be called multiple times (initial selection + re-selection later). On submit:
- Newly selected items → `{ selected: true, processed: false }` — agent will work through them
- Unchanged selected items → kept as-is (preserves `processed` state)
- Deselected items → `{ selected: false, processed: false }` — agent removes related data from `TaxpayerProfile` and re-runs calculator

**`fillPDF`**: Called once at the end when completion criteria are met. Generates all applicable forms to `output/` directory.

**`calculateTaxes`**: Can be called multiple times as data is gathered. Each call updates `FilingFormStatus` with current line items, completion percentage, and any validation errors (e.g., "line 9 != sum of lines 1-8").

**`readInstructions`**: Reads specific pages/sections from the IRS 1040 instructions PDF (`reference/1040-instructions.pdf`). Used for edge cases not covered by the system prompt reference.

## Tax Situations Checklist

The following common situations are presented to the user after initial document parsing:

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
- Home office (Schedule C filers)
- Health insurance via marketplace

## Conversation Flow

```
1. User provides workspace path
2. Agent → scanDocuments → finds files
3. Agent → parseDocument (for each file)
4. Agent → updateProfile with parsed data
5. Agent → showSituationChecklist (multi-select dialog)
6. User selects applicable situations
7. Agent works through each selected situation:
   - Sets situation to in-progress
   - Asks detail questions / requests additional documents
   - If user adds docs → agent re-scans and parses new files
   - Marks situation as processed
8. Agent → calculateTaxes → shows progress
9. Agent proactively asks CPA-style questions for optimization
   (e.g., standard vs itemized deduction — runs both and recommends)
10. Agent loops steps 7-9 until all situations processed
11. Agent → validateProfile → fix any consistency errors
12. Agent → calculateTaxes → verify 100% complete, no errors
13. Agent → fillPDF → generates final PDFs
14. Agent: "Done! Your 1040 is at output/1040-2025.pdf."
```

## System Prompt

The system prompt includes:

1. **Identity**: "You are a helpful CPA assistant guiding users through filing their 2025 US federal tax return."
2. **Process instructions**: The step-by-step flow described above
3. **Tax situations checklist**: The full list of common situations to ask about
4. **CPA guidelines**:
   - Explain tax concepts in plain language
   - When multiple options exist (standard vs itemized), run both and recommend
   - Never guess — ask the user if information is missing
   - Show progress after each calculation run
   - If the user adds new documents, re-scan and parse them
5. **1040 reference**: Curated summary of key line descriptions, schedule triggers, and filing rules extracted from IRS instructions (~2-3 pages)

The `readInstructions` tool handles edge cases the summary doesn't cover.

## LLM Provider

Uses LangChain chat model wrappers, configured via environment variable:

```bash
LLM_PROVIDER=claude   # or "openai" or "gemini"
ANTHROPIC_API_KEY=sk-...
OPENAI_API_KEY=sk-...
GEMINI_API_KEY=...
```

Factory function returns the appropriate `BaseChatModel` from `@langchain/anthropic`, `@langchain/openai`, or `@langchain/google-genai`.

## Project Structure

```
ai-tax-filing/
├── src/
│   ├── agent/
│   │   ├── graph.ts            # StateGraph definition, nodes, routing
│   │   ├── state.ts            # AgentState, TaxSituation, FilingFormStatus
│   │   ├── system-prompt.ts    # System prompt with CPA instructions + 1040 reference
│   │   └── model.ts            # LangChain chat model factory
│   ├── tools/
│   │   ├── scan-documents.ts
│   │   ├── parse-document.ts
│   │   ├── update-profile.ts
│   │   ├── validate-profile.ts
│   │   ├── calculate-taxes.ts
│   │   ├── fill-pdf.ts
│   │   ├── show-progress.ts
│   │   ├── show-situation-checklist.ts
│   │   └── read-instructions.ts
│   ├── calculator/             # RETAINED — deterministic tax math
│   ├── filler/                 # RETAINED — PDF filling
│   ├── models/                 # RETAINED — TypeScript types
│   ├── security/               # RETAINED — SSN redaction
│   └── index.ts                # Chat loop entry point
├── tax-rules/                  # RETAINED — tax tables, brackets (JSON)
├── forms/                      # RETAINED — blank IRS PDFs
├── reference/
│   └── 1040-instructions.pdf   # IRS instructions for readInstructions tool
├── tests/
├── docs/plans/
└── package.json
```

## Dependencies

**New:**
- `@langchain/langgraph` — graph framework
- `@langchain/anthropic` — Claude chat model
- `@langchain/openai` — OpenAI chat model
- `@langchain/google-genai` — Gemini chat model
- `@langchain/core` — base types (messages, tools)

**Removed:**
- `@anthropic-ai/sdk` — replaced by `@langchain/anthropic`
- `openai` — replaced by `@langchain/openai`
- `@google/generative-ai` — replaced by `@langchain/google-genai`
- `commander` — no longer needed, replaced by chat loop

**Retained:**
- `@inquirer/prompts` — used by `showSituationChecklist` tool
- `pdf-lib`, `@pdf-lib/fontkit` — PDF filling
- `dotenv` — env config
- `zod` — runtime validation
- `vitest`, `tsx`, `typescript` — dev tooling

## What Gets Deleted

- `src/pipeline.ts` — replaced by agent graph
- `src/normalizer/` — profile building moves into `updateProfile` tool
- `src/parsers/classifier.ts`, `src/parsers/extractor.ts` — merged into `parseDocument` tool
- `src/cli/` — replaced by chat loop in `index.ts`
- `src/llm/` — replaced by LangChain chat models in `src/agent/model.ts`
- `docs/plans/2026-03-01-ai-tax-filing-design.md` — superseded by this document
- `docs/plans/2026-03-01-ai-tax-filing-implementation.md` — superseded by new implementation plan
