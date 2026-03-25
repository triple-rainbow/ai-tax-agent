import { Command } from '@langchain/langgraph';

export interface ReplayScenarioRun {
  initialMessage: string;
  replies: string[];
}

export async function runAgentScenario(
  graph: {
    stream: (input: unknown, config: Record<string, unknown>) => Promise<AsyncIterable<unknown>>;
    getState: (config: Record<string, unknown>) => Promise<any>;
  },
  scenario: ReplayScenarioRun,
  threadId = 'integration-happy-path',
) {
  const config = {
    configurable: { thread_id: threadId },
    streamMode: 'values' as const,
    recursionLimit: 500,
  };

  let currentInput: unknown = {
    messages: [{ role: 'human' as const, content: scenario.initialMessage }],
  };

  let snapshot: any;

  for (let i = 0; i <= scenario.replies.length; i += 1) {
    const streamResult = await graph.stream(currentInput, config);
    for await (const _state of streamResult) {
      // Exhaust the stream until the graph pauses at the next interrupt.
    }

    snapshot = await graph.getState(config);

    if (i === scenario.replies.length) {
      break;
    }

    currentInput = new Command({ resume: scenario.replies[i] });
  }

  return { config, snapshot };
}
