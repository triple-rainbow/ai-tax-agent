#!/usr/bin/env node
import 'dotenv/config';
import { parseArgs } from './cli/cli.js';
import { runPipeline } from './pipeline.js';

const { workspace, formsDir } = parseArgs();
runPipeline(workspace, formsDir).catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
