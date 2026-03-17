import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

const TAX_RULES_DIR = path.resolve(import.meta.dirname, '../../tax-rules');

export const listTaxRulesTool = tool(
  async (): Promise<string> => {
    try {
      const files = await fs.readdir(TAX_RULES_DIR);
      const mdFiles = files.filter(f => f.endsWith('.md') || f.endsWith('.mc'));
      const descriptions = mdFiles.map(f => {
        if (f.includes('1040sa')) return `${f} — Schedule A (Itemized Deductions): medical, SALT, mortgage interest, charitable contributions`;
        if (f.includes('1040sb')) return `${f} — Schedule B (Interest and Dividends)`;
        if (f.includes('1040sc')) return `${f} — Schedule C (Self-Employment)`;
        if (f.includes('1040sd')) return `${f} — Schedule D (Capital Gains/Losses)`;
        if (f.includes('1040se')) return `${f} — Schedule E (Rental/Royalty Income)`;
        if (f.includes('1040sf')) return `${f} — Schedule F (Farm Income)`;
        if (f.includes('1040instructions')) return `${f} — Form 1040 general instructions`;
        return f;
      });
      return JSON.stringify({ availableInstructions: descriptions });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to list tax rules: ${err.message}` });
    }
  },
  {
    name: 'listTaxRules',
    description: 'List all available IRS instruction files. Use this to discover which instruction files are available before reading one.',
    schema: z.object({}),
  },
);

export const readTaxRulesTool = tool(
  async ({ fileName, searchTerms }): Promise<string> => {
    try {
      const filePath = path.join(TAX_RULES_DIR, fileName);

      // Security: prevent path traversal
      if (!filePath.startsWith(TAX_RULES_DIR)) {
        return JSON.stringify({ error: 'Invalid file path' });
      }

      const content = await fs.readFile(filePath, 'utf-8');

      // If searchTerms provided, extract only relevant sections
      if (searchTerms && searchTerms.length > 0) {
        const lines = content.split('\n');
        const relevantSections: string[] = [];
        const contextLines = 15; // lines of context around each match

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].toLowerCase();
          const matches = searchTerms.some(term => line.includes(term.toLowerCase()));
          if (matches) {
            const start = Math.max(0, i - contextLines);
            const end = Math.min(lines.length, i + contextLines + 1);
            const section = lines.slice(start, end).join('\n');
            relevantSections.push(section);
            i = end; // skip ahead to avoid duplicates
          }
        }

        if (relevantSections.length > 0) {
          return JSON.stringify({
            fileName,
            searchTerms,
            matchedSections: relevantSections.length,
            content: relevantSections.join('\n\n---\n\n'),
          });
        }

        return JSON.stringify({
          fileName,
          searchTerms,
          matchedSections: 0,
          note: 'No sections matched the search terms. Try different terms or read the full file.',
        });
      }

      // Return full content (may be large)
      return JSON.stringify({ fileName, content });
    } catch (err: any) {
      return JSON.stringify({ error: `Failed to read ${fileName}: ${err.message}` });
    }
  },
  {
    name: 'readTaxRules',
    description: 'Read IRS instruction content from a specific file. Optionally provide search terms to extract only relevant sections instead of the full file. Use this to look up specific rules, limits, worksheets, or line instructions.',
    schema: z.object({
      fileName: z.string().describe('Name of the instruction file (e.g., "1040sa-instructions.mc", "1040instructions.md")'),
      searchTerms: z.array(z.string()).optional().describe('Optional search terms to filter relevant sections (e.g., ["mortgage", "limit", "750,000"])'),
    }),
  },
);

export const taxRulesTools = [listTaxRulesTool, readTaxRulesTool];
