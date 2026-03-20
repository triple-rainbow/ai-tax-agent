#!/usr/bin/env node
import 'dotenv/config';
import { Command } from '@langchain/langgraph';
import { createChatModel } from './agent/model.js';
import { createTaxAgentGraph } from './agent/graph.js';
import { input } from '@inquirer/prompts';
import path from 'path';
import fs from 'fs/promises';

async function main() {
  const workspacePath = process.argv[2] || path.join(process.cwd(), 'workspace');
  const resolvedPath = path.resolve(workspacePath);

  console.log('=== AI Tax Filing Agent ===');
  console.log(`Workspace: ${resolvedPath}`);
  console.log('');

  // Pre-scan documents directory so the agent doesn't need to call scanDocuments
  const docsDir = path.join(resolvedPath, 'documents');
  let docsList = '';
  try {
    const entries = await fs.readdir(docsDir, { withFileTypes: true });
    const files = entries.filter(e => e.isFile()).map(e => e.name);
    if (files.length > 0) {
      docsList = `\n\nI have the following documents in my workspace:\n${files.map(f => `- ${f}`).join('\n')}`;
    }
  } catch {
    // documents/ doesn't exist — that's fine, agent will ask for info directly
  }

  const model = createChatModel();
  const graph = createTaxAgentGraph(model, resolvedPath);

  const threadConfig = {
    configurable: { thread_id: `tax-${Date.now()}` },
  };

  // Track how many messages we've already printed to avoid duplicates
  let printedUpTo = 0;

  // Start the graph with an initial message
  let streamResult = await graph.stream(
    {
      messages: [{
        role: 'human' as const,
        content: `I'd like to file my 2025 tax return. My workspace is at ${resolvedPath}.${docsList}\n\nPlease start by parsing each document listed above using parseDocument, then proceed with the tax filing process.`,
      }],
    },
    { ...threadConfig, streamMode: 'values' as const, recursionLimit: 500 },
  );

  while (true) {
    for await (const state of streamResult) {
      const messages = state.messages;
      if (!messages?.length) continue;
      // Only process messages we haven't seen yet
      for (let i = printedUpTo; i < messages.length; i++) {
        const msg = messages[i];
        if (msg._getType?.() === 'ai') {
          const text = typeof msg.content === 'string'
            ? msg.content
            : Array.isArray(msg.content)
              ? msg.content.filter((c: any) => typeof c === 'string' || c?.type === 'text').map((c: any) => typeof c === 'string' ? c : c.text).join('')
              : '';
          if (text.trim()) {
            console.log(`\nAgent: ${text.trim()}\n`);
          }
        }
      }
      printedUpTo = messages.length;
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
      { ...threadConfig, streamMode: 'values' as const, recursionLimit: 500 },
    );
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
