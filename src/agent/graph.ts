import { StateGraph, START, MemorySaver, interrupt } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage } from '@langchain/core/messages';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AgentState, type ConversationPhase } from './state.js';
import { buildSystemPrompt } from './system-prompt.js';
import { scanDocumentsTool } from '../tools/scan-documents.js';
import { createParseDocumentTool } from '../tools/parse-document.js';
import { profileTools } from '../tools/profile-tools.js';
import { validateProfileTool } from '../tools/validate-profile.js';
import { calculateTaxesTool } from '../tools/calculate-taxes.js';
import { fillPDFTool } from '../tools/fill-pdf.js';
import { showProgressTool } from '../tools/show-progress.js';
import { showSituationChecklistTool } from '../tools/show-situation-checklist.js';
import { taxRulesTools } from '../tools/read-tax-rules.js';
import { calculateLineTool } from '../tools/calculate-line.js';

export const PDF_FILL_APPROVAL_PHRASE = 'APPROVE PDF FILL';

export function extractMessageText(message: { content?: unknown } | undefined): string {
  if (!message) return '';
  if (typeof message.content === 'string') return message.content;
  if (Array.isArray(message.content)) {
    return message.content
      .filter((part: any) => typeof part === 'string' || part?.type === 'text')
      .map((part: any) => typeof part === 'string' ? part : part.text)
      .join('');
  }
  return '';
}

export function assistantRequestedPdfFillApproval(text: string): boolean {
  return text.toUpperCase().includes(PDF_FILL_APPROVAL_PHRASE);
}

export function userApprovedPdfFill(text: string): boolean {
  return text.trim().toUpperCase() === PDF_FILL_APPROVAL_PHRASE;
}

export function computeHumanInputWorkflowUpdate(params: {
  lastAssistantText: string;
  finalSummaryShown: boolean;
  awaitingPdfFillApproval: boolean;
  pdfFillApproved: boolean;
  userInput: string;
}) {
  const assistantRequestedApproval = assistantRequestedPdfFillApproval(params.lastAssistantText);
  const awaitingPdfFillApproval = params.awaitingPdfFillApproval || assistantRequestedApproval;
  const pdfFillApproved = awaitingPdfFillApproval && userApprovedPdfFill(params.userInput);

  return {
    finalSummaryShown: params.finalSummaryShown || assistantRequestedApproval,
    awaitingPdfFillApproval: pdfFillApproved ? false : awaitingPdfFillApproval,
    pdfFillApproved: pdfFillApproved ? true : (assistantRequestedApproval ? false : params.pdfFillApproved),
  };
}

export function computeConversationPhaseTransition(params: {
  currentPhase: ConversationPhase;
  lastAssistantText: string;
  awaitingPdfFillApproval: boolean;
  pdfFillApproved: boolean;
}): ConversationPhase {
  if (assistantRequestedPdfFillApproval(params.lastAssistantText)) {
    return 'awaiting_pdf_fill_approval';
  }

  if (params.currentPhase === 'awaiting_pdf_fill_approval') {
    return 'awaiting_pdf_fill_approval';
  }

  if (params.currentPhase === 'post_fill_qa') {
    return 'post_fill_qa';
  }

  return params.currentPhase;
}

export function createTaxAgentGraph(model: BaseChatModel, workspacePath: string) {
  const parseDocumentTool = createParseDocumentTool(model, workspacePath);

  const tools = [
    scanDocumentsTool,
    parseDocumentTool,
    ...profileTools,
    validateProfileTool,
    calculateTaxesTool,
    fillPDFTool,
    showProgressTool,
    showSituationChecklistTool,
    ...taxRulesTools,
    calculateLineTool,
  ];

  const toolNode = new ToolNode(tools);
  const modelWithTools = model.bindTools!(tools);
  const systemPrompt = buildSystemPrompt(workspacePath);

  async function agentNode(state: typeof AgentState.State) {
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...state.messages,
    ];

    // Retry on transient Gemini API errors (e.g. UNEXPECTED_TOOL_CALL returns
    // no content, causing @langchain/google-genai to crash accessing .parts)
    const MAX_RETRIES = 3;
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const response = await modelWithTools.invoke(messages);
        return { messages: [response] };
      } catch (err: any) {
        const isRetryable = err.message?.includes("reading 'parts'");
        if (isRetryable && attempt < MAX_RETRIES) {
          console.warn(`Model invocation failed (attempt ${attempt}/${MAX_RETRIES}), retrying...`);
          continue;
        }
        throw err;
      }
    }

    // Unreachable, but satisfies TypeScript
    throw new Error('Agent node failed after retries');
  }

  function humanInputNode(state: typeof AgentState.State) {
    const lastMessage = state.messages[state.messages.length - 1];
    const content = extractMessageText(lastMessage) || 'Please provide your input:';

    const userInput: string = interrupt(content);
    const workflowUpdate = computeHumanInputWorkflowUpdate({
      lastAssistantText: content,
      finalSummaryShown: state.workflowStatus.finalSummaryShown,
      awaitingPdfFillApproval: state.workflowStatus.awaitingPdfFillApproval,
      pdfFillApproved: state.workflowStatus.pdfFillApproved,
      userInput,
    });
    const conversationPhase = computeConversationPhaseTransition({
      currentPhase: state.conversationPhase,
      lastAssistantText: content,
      awaitingPdfFillApproval: workflowUpdate.awaitingPdfFillApproval,
      pdfFillApproved: workflowUpdate.pdfFillApproved,
    });

    return {
      messages: [{ role: 'human' as const, content: userInput }],
      workflowStatus: workflowUpdate,
      conversationPhase,
    };
  }

  function routeAgent(state: typeof AgentState.State): 'tools' | 'humanInput' {
    const lastMessage = state.messages[state.messages.length - 1];

    // Check for tool calls
    if (lastMessage && (lastMessage as AIMessage).tool_calls?.length) {
      return 'tools';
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
    })
    .addEdge('tools', 'agent')
    .addEdge('humanInput', 'agent');

  const memory = new MemorySaver();
  return workflow.compile({ checkpointer: memory });
}
