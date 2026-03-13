import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const OperationSchema = z.object({
  op: z.enum(['add', 'subtract', 'multiply', 'proportion', 'min', 'max', 'round'])
    .describe('The math operation to perform'),
  values: z.array(z.number()).optional()
    .describe('Numbers for add/multiply/min/max operations'),
  minuend: z.number().optional()
    .describe('The number to subtract from (subtract op)'),
  subtrahend: z.number().optional()
    .describe('The number to subtract (subtract op)'),
  amount: z.number().optional()
    .describe('The total amount (proportion op)'),
  numerator: z.number().optional()
    .describe('Numerator of the fraction (proportion op)'),
  denominator: z.number().optional()
    .describe('Denominator of the fraction (proportion op)'),
  value: z.number().optional()
    .describe('Number to round (round op)'),
  decimals: z.number().optional().default(0)
    .describe('Decimal places for round op (default 0 for whole dollars)'),
});

type Operation = z.infer<typeof OperationSchema>;

function executeOp(operation: Operation): number {
  switch (operation.op) {
    case 'add':
      return operation.values!.reduce((sum, v) => sum + v, 0);
    case 'subtract':
      return operation.minuend! - operation.subtrahend!;
    case 'multiply':
      return operation.values!.reduce((product, v) => product * v, 1);
    case 'proportion':
      if (operation.denominator === 0) {
        throw new Error('Division by zero');
      }
      return (operation.amount! * operation.numerator!) / operation.denominator!;
    case 'min':
      return Math.min(...operation.values!);
    case 'max':
      return Math.max(...operation.values!);
    case 'round': {
      const factor = Math.pow(10, operation.decimals!);
      return Math.round(operation.value! * factor) / factor;
    }
  }
}

export const calculateLineTool = tool(
  async ({ operations, label }): Promise<string> => {
    try {
      const results = operations.map((operation, i) => {
        const result = executeOp(operation);
        return { step: i + 1, op: operation.op, result };
      });

      const finalResult = results[results.length - 1].result;

      return JSON.stringify({
        label,
        steps: results,
        result: finalResult,
      });
    } catch (err: any) {
      return JSON.stringify({ error: `Calculation failed: ${err.message}` });
    }
  },
  {
    name: 'calculateLine',
    description:
      'Perform simple math calculations for tax form lines (add, subtract, multiply, proportion, min, max, round). ' +
      'Use this instead of asking the user to compute values. Supports multiple sequential steps ' +
      '(e.g., add wages from multiple W-2s, then subtract adjustments). ' +
      'Examples: sum W-2 wages, compute SALT cap, calculate proportional amounts, find the smaller of two values.',
    schema: z.object({
      label: z
        .string()
        .describe('Description of what is being calculated (e.g., "Total wages (1040 line 1)")'),
      operations: z
        .array(OperationSchema)
        .min(1)
        .describe('One or more math operations to perform in sequence'),
    }),
  },
);
