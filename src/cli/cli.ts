import { Command } from 'commander';

export function parseArgs(): { workspace: string; formsDir: string } {
  const program = new Command()
    .name('ai-tax-filing')
    .description('AI-powered tax filing tool')
    .option('-w, --workspace <path>', 'Path to workspace directory', '.')
    .option('-f, --forms-dir <path>', 'Path to IRS PDF form templates', 'forms')
    .parse();

  const opts = program.opts();
  return { workspace: opts.workspace, formsDir: opts.formsDir };
}
