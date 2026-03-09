import { describe, it, expect } from 'vitest';
import { createTaxAgentGraph } from '../../src/agent/graph.js';

describe('createTaxAgentGraph', () => {
  it('creates a compiled graph', () => {
    const mockModel = {
      invoke: async () => ({ content: 'hello' }),
      bindTools: function () { return this; },
      batch: async () => [],
      stream: async function* () {},
      getName: () => 'mock',
      pipe: function () { return this; },
    } as any;
    const graph = createTaxAgentGraph(mockModel, '/workspace');
    expect(graph).toBeDefined();
  });
});
