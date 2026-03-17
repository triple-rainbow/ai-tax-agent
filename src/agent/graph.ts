import { StateGraph, START, END, MemorySaver, interrupt } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { AIMessage } from '@langchain/core/messages';
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AgentState, isComplete } from './state.js';
import { buildSystemPrompt } from './system-prompt.js';
import { scanDocumentsTool } from '../tools/scan-documents.js';
import { createParseDocumentTool } from '../tools/parse-document.js';
import { profileTools } from '../tools/profile-tools.js';
import { validateProfileTool } from '../tools/validate-profile.js';
import { calculateTaxesTool } from '../tools/calculate-taxes.js';
import { fillPDFTool } from '../tools/fill-pdf.js';
import { showProgressTool } from '../tools/show-progress.js';
import { showSituationChecklistTool } from '../tools/show-situation-checklist.js';
import { readInstructionsTool } from '../tools/read-instructions.js';
import { taxRulesTools } from '../tools/read-tax-rules.js';
import { calculateLineTool } from '../tools/calculate-line.js';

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
    readInstructionsTool,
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
    if (isComplete(state.filingStatus, state.pdfFilled)) {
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
