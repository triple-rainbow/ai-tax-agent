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
2. **Tool node** — executes tool calls and returns results to the agent. Tools that need to update state return `Command` objects with both state updates and `ToolMessage` responses.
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

### State Updates via `Command`

Tools that need to modify graph state (profile tools, situation checklist) return LangGraph `Command` objects instead of plain strings. This allows a tool to both update state and provide a `ToolMessage` response in one step:

```typescript
return new Command({
  update: {
    taxpayerProfile: updatedProfile,
    messages: [{
      role: 'tool',
      content: 'Added W-2 from Acme Corp: $50,000 wages.',
      tool_call_id: config.toolCall.id,
    }],
  },
});
```

`ToolNode` handles `Command` returns natively — no intermediate processing node is needed.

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

Tracks common tax situations the user may have. The agent uses conversation context to determine which situations have been addressed — no explicit `processed` flag is needed.

```typescript
interface TaxSituation {
  id: string;
  label: string;
  relatedSchedule?: string;
  selected: boolean;
}
```

### Completion Criteria

All three must be true for the agent to finish:

1. `filingStatus.completionPct === 100` AND `filingStatus.validationErrors.length === 0`
2. PDF has been filled via `fillPDF` tool

The agent tracks which tax situations it has addressed through conversation history. The form completion percentage and validation errors provide the objective gate for finishing.

## Privacy

**SSN handling**: The agent never asks users to type in SSNs. SSNs embedded in tax documents (W-2s, 1099s) are automatically redacted via regex before the document text is sent to the LLM for classification/extraction. The redaction handles dashed (`XXX-XX-XXXX`), spaced (`XXX XX XXXX`), and continuous (`XXXXXXXXX`) formats, while skipping invalid area codes and EINs.

SSN fields on the final 1040 PDF are left as "FILL IN" for the user to complete manually. Names extracted from W-2s may be used for personalization (e.g., addressing the user), but the agent does not request spouse or dependent SSNs. It collects only what affects tax calculations: names, dates of birth (for age-dependent credits/deductions), and relationships (for dependent classification).

Note: Image-based documents (scanned PDFs sent to the vision API) cannot have text-level redaction applied — SSNs visible in images are sent as-is.

## Tools

| Tool | Purpose |
|------|---------|
| `scanDocuments` | List files in the workspace `documents/` directory |
| `parseDocument` | Extract structured data from a tax document (PDF/image/CSV) via LLM. SSNs are redacted from text before sending. Results are cached automatically. |
| `addW2` | Add a W-2 wage statement to the profile (typed schema) |
| `add1099INT` | Add a 1099-INT interest statement (typed schema) |
| `add1099DIV` | Add a 1099-DIV dividend statement (typed schema) |
| `add1099NEC` | Add a 1099-NEC self-employment statement (typed schema) |
| `add1099B` | Add a 1099-B capital gains statement (typed schema) |
| `add1099R` | Add a 1099-R distribution — IRA or pension (typed schema) |
| `addSSA1099` | Add an SSA-1099 Social Security statement (typed schema) |
| `setFilingStatus` | Set the filing status using the exact enum values |
| `setTaxpayerInfo` | Set primary taxpayer and optional spouse personal info (typed schema) |
| `setDependents` | Set the list of dependents (typed schema) |
| `setStandardDeduction` | Choose the standard deduction |
| `setItemizedDeductions` | Set itemized deduction amounts using canonical field names |
| `setEstimatedPayments` | Set quarterly estimated tax payments |
| `addMiscData` | Add miscellaneous data (education expenses, etc.) |
| `validateProfile` | Check profile for data consistency errors (e.g., withholding > wages, missing spouse info for MFJ) |
| `calculateTaxes` | Run the deterministic tax calculator, update `FilingFormStatus` with line items and math validation |
| `fillPDF` | Generate final PDF output from completed line items (called once at the end). SSN fields left as "FILL IN". |
| `showProgress` | Print current `FilingFormStatus` summary to the user (completion %, missing lines, selected situations) |
| `showSituationChecklist` | Present multi-select dialog of common tax situations, save selections to state |
| `readInstructions` | Look up 1040 instructions by section or page range from the IRS instructions PDF |
| `calculateLine` | Perform simple math operations (add, subtract, min, max, etc.) for tax form line calculations |

### Tool Details

**Profile tools**: Each profile tool has a typed Zod schema that constrains the LLM's output to match the exact field names and types expected by the calculator. This prevents field-name mismatches (e.g., `charitableNonCash` vs `charitableContributions`) that occurred with the previous untyped `updateProfile` tool. The `DeductionsSchema` discriminated union is split into two separate tools (`setStandardDeduction` / `setItemizedDeductions`) because Gemini's function-calling adapter does not support `oneOf`/`anyOf` schemas.

All profile tools return LangGraph `Command` objects to update state directly via `ToolNode`, with a descriptive `ToolMessage` so the LLM knows the operation succeeded.

**`showSituationChecklist`**: Uses `@inquirer/prompts` checkbox prompt. Can be called multiple times (initial selection + re-selection later). Returns a `Command` that updates `taxSituations` in state. The agent tracks which situations it has already addressed through conversation context.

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
4. Agent → typed profile tools (addW2, add1099INT, etc.) with parsed data
5. Agent → showSituationChecklist (multi-select dialog)
6. User selects applicable situations
7. Agent works through each selected situation:
   - Asks detail questions / requests additional documents
   - Uses typed profile tools to save data (setItemizedDeductions, setEstimatedPayments, etc.)
   - If user adds docs → agent re-scans and parses new files
8. Agent → calculateTaxes → shows progress
9. Agent proactively asks CPA-style questions for optimization
   (e.g., standard vs itemized deduction — runs both and recommends)
10. Agent loops steps 7-9 until all situations addressed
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
│   │   ├── profile-tools.ts       # 14 typed profile tools (addW2, setFilingStatus, etc.)
│   │   ├── update-profile.ts      # Legacy merge logic (used by calculate-taxes normalizer)
│   │   ├── validate-profile.ts
│   │   ├── calculate-taxes.ts
│   │   ├── calculate-line.ts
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
