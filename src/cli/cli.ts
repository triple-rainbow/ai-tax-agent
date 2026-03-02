import { Command } from 'commander';

export function parseArgs(): { workspace: string } {
  const program = new Command()
    .name('ai-tax-filing')
    .description('AI-powered tax filing tool')
    .option('-w, --workspace <path>', 'Path to workspace directory', '.')
    .parse();

  return { workspace: program.opts().workspace };
}
