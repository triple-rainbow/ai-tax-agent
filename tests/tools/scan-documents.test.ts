import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { scanDocumentsTool } from '../../src/tools/scan-documents.js';

describe('scanDocumentsTool', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'scan-docs-'));
    const docsDir = path.join(tmpDir, 'documents');
    await fs.mkdir(docsDir);
    await fs.writeFile(path.join(docsDir, 'w2.pdf'), 'fake');
    await fs.writeFile(path.join(docsDir, '1099.pdf'), 'fake');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true });
  });

  it('lists files in the documents/ directory', async () => {
    const result = await scanDocumentsTool.invoke({ workspacePath: tmpDir });
    const parsed = JSON.parse(result);
    expect(parsed.files).toHaveLength(2);
    expect(parsed.files.map((f: string) => path.basename(f)).sort()).toEqual(['1099.pdf', 'w2.pdf']);
  });

  it('returns error when documents/ does not exist', async () => {
    const result = await scanDocumentsTool.invoke({ workspacePath: '/nonexistent/path' });
    const parsed = JSON.parse(result);
    expect(parsed.error).toBeTruthy();
  });
});
