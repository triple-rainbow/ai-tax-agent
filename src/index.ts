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
    for await (const state of streamResult) {
      const messages = state.messages;
      if (messages.length > 0) {
        const lastMsg = messages[messages.length - 1];
        if (lastMsg.content && typeof lastMsg.content === 'string' && lastMsg._getType?.() === 'ai') {
          // Only print non-tool-call AI messages
          if (!(lastMsg as any).tool_calls?.length) {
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
