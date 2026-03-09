import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

export const scanDocumentsTool = tool(
  async ({ workspacePath }): Promise<string> => {
    try {
      const docsDir = path.join(workspacePath, 'documents');
      const entries = await fs.readdir(docsDir, { withFileTypes: true });
      const files = entries
        .filter(e => e.isFile())
        .map(e => path.join(docsDir, e.name));
      return JSON.stringify({ files });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to scan documents: ${err.message}` });
    }
  },
  {
    name: 'scanDocuments',
    description: 'List all files in the workspace documents/ directory. Returns a JSON array of absolute file paths.',
    schema: z.object({
      workspacePath: z.string().describe('Absolute path to the user workspace directory'),
    }),
  },
);
