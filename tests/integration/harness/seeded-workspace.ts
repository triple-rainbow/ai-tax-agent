import fs from 'fs/promises';
import path from 'path';
import type { ParseDocumentResult } from '../../../src/parsers/index.js';
import { computeFileHash, saveCachedResult } from '../../../src/parsers/cache.js';

export interface CachedDocumentFixture {
  fileName: string;
  content: string;
  result: ParseDocumentResult;
}

export async function seedWorkspace(
  workspacePath: string,
  documents: CachedDocumentFixture[],
): Promise<void> {
  const docsDir = path.join(workspacePath, 'documents');
  const cacheDir = path.join(workspacePath, '.cache');

  await fs.mkdir(docsDir, { recursive: true });
  await fs.mkdir(cacheDir, { recursive: true });

  for (const document of documents) {
    const filePath = path.join(docsDir, document.fileName);
    await fs.writeFile(filePath, document.content, 'utf8');
    const hash = await computeFileHash(filePath);
    await saveCachedResult(cacheDir, hash, document.result);
  }
}
