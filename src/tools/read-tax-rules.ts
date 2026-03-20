import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

const TAX_RULES_DIR = path.resolve(import.meta.dirname, '../../tax-rules');

export const listTaxRulesTool = tool(
  async (): Promise<string> => {
    try {
      const files = await fs.readdir(TAX_RULES_DIR);
      const mdFiles = files.filter(f => f.endsWith('.md'));
      const descriptions = mdFiles.map(f => {
        if (f.includes('1040sa')) return `${f} — Schedule A (Itemized Deductions): medical, SALT, mortgage interest, charitable contributions`;
        if (f.includes('1040sb')) return `${f} — Schedule B (Interest and Dividends)`;
        if (f.includes('1040sc')) return `${f} — Schedule C (Self-Employment)`;
        if (f.includes('1040sd')) return `${f} — Schedule D (Capital Gains/Losses)`;
        if (f.includes('1040sse')) return `${f} — Schedule SE (Self-Employment Tax)`;
        if (f.includes('1040se')) return `${f} — Schedule E (Rental/Royalty Income)`;
        if (f.includes('1040sf')) return `${f} — Schedule F (Farm Income)`;
        if (f.includes('1040sh')) return `${f} — Schedule H (Household Employment Taxes)`;
        if (f.includes('1040s8')) return `${f} — Schedule 8812 (Child Tax Credit)`;
        if (f.includes('1040si')) return `${f} — Schedule EIC (Earned Income Credit)`;
        if (f.includes('1040instructions')) return `${f} — Form 1040 general instructions`;
        if (f.includes('4562')) return `${f} — Form 4562 (Depreciation and Amortization: Section 179, MACRS, bonus depreciation)`;
        if (f.includes('8829')) return `${f} — Form 8829 (Expenses for Business Use of Your Home: regular method, business %, depreciation)`;
        if (f.includes('7206')) return `${f} — Form 7206 (Self-Employed Health Insurance Deduction: premiums, LTC, income limit)`;
        if (f.includes('8606')) return `${f} — Form 8606 (Nondeductible traditional IRAs, Roth conversions, Roth IRA distributions, basis tracking)`;
        if (f.includes('8863')) return `${f} — Form 8863 (Education Credits: American Opportunity and Lifetime Learning)`;
        if (f.includes('8949')) return `${f} — Form 8949 (Sales and Dispositions of Capital Assets)`;
        if (f.includes('8889')) return `${f} — Form 8889 (Health Savings Accounts)`;
        if (f.includes('8959')) return `${f} — Form 8959 (Additional Medicare Tax)`;
        if (f.includes('8960')) return `${f} — Form 8960 (Net Investment Income Tax)`;
        if (f.includes('6781')) return `${f} — Form 6781 (Section 1256 Contracts and Straddles)`;
        if (f.includes('2210')) return `${f} — Form 2210 (Underpayment of Estimated Tax)`;
        if (f.includes('2441')) return `${f} — Form 2441 (Child and Dependent Care Expenses)`;
        if (f.includes('1098')) return `${f} — Form 1098 (Mortgage Interest Statement)`;
        if (f.includes('1099div')) return `${f} — Form 1099-DIV (Dividends and Distributions)`;
        if (f.includes('1099int')) return `${f} — Form 1099-INT (Interest Income)`;
        if (f.includes('1099b')) return `${f} — Form 1099-B (Broker/Barter Exchange Transactions)`;
        if (f.includes('1099da')) return `${f} — Form 1099-DA (Digital Asset Transactions)`;
        if (f.includes('1099g')) return `${f} — Form 1099-G (Government Payments)`;
        if (f.includes('1099k')) return `${f} — Form 1099-K (Payment Card/Third-Party Network Transactions)`;
        if (f.includes('1099med')) return `${f} — Form 1099-MISC/NEC (Miscellaneous/Nonemployee Compensation)`;
        if (f.includes('1099r')) return `${f} — Form 1099-R (Distributions from Pensions, Annuities, IRAs)`;
        if (f.includes('1099sa')) return `${f} — Form 1099-SA (HSA/MSA Distributions)`;
        if (f.includes('1099s')) return `${f} — Form 1099-S (Real Estate Transactions)`;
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
      fileName: z.string().describe('Name of the instruction file (e.g., "1040sa-instructions.md", "1040instructions.md")'),
      searchTerms: z.array(z.string()).optional().describe('Optional search terms to filter relevant sections (e.g., ["mortgage", "limit", "750,000"])'),
    }),
  },
);

export const taxRulesTools = [listTaxRulesTool, readTaxRulesTool];
