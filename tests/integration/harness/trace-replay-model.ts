import { AIMessage } from '@langchain/core/messages';

export interface ReplayToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ReplayAssistantTurn {
  content: string;
  toolCalls?: ReplayToolCall[];
}

export class TraceReplayModel {
  private index = 0;

  constructor(private readonly turns: ReplayAssistantTurn[]) {}

  bindTools() {
    return this;
  }

  getName() {
    return 'trace-replay-model';
  }

  pipe() {
    return this;
  }

  async batch(inputs: unknown[]) {
    return Promise.all(inputs.map(() => this.invoke([])));
  }

  async *stream() {
    yield await this.invoke([]);
  }

  async invoke(_messages: unknown[]) {
    const turn = this.turns[this.index];
    if (!turn) {
      throw new Error(`Replay model exhausted at turn ${this.index}.`);
    }
    this.index += 1;

    return new AIMessage({
      content: turn.content,
      tool_calls: turn.toolCalls?.map((toolCall) => ({
        id: toolCall.id,
        name: toolCall.name,
        args: toolCall.args,
        type: 'tool_call' as const,
      })) ?? [],
    });
  }

  assertExhausted() {
    if (this.index !== this.turns.length) {
      throw new Error(`Replay model consumed ${this.index} of ${this.turns.length} scripted turns.`);
    }
  }
}
