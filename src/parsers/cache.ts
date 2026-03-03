import fs from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import type { ParseDocumentResult } from './index.js';

/**
 * Reads a file and returns its SHA-256 hash as a hex string.
 */
export async function computeFileHash(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath);
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Attempts to load a cached ParseDocumentResult.
 * Returns null if the cache file is missing or contains invalid JSON.
 */
export async function loadCachedResult(
  cacheDir: string,
  hash: string,
): Promise<ParseDocumentResult | null> {
  const cachePath = path.join(cacheDir, `${hash}.json`);
  try {
    const raw = await fs.readFile(cachePath, 'utf-8');
    return JSON.parse(raw) as ParseDocumentResult;
  } catch {
    return null;
  }
}

/**
 * Saves a ParseDocumentResult to the cache directory.
 */
export async function saveCachedResult(
  cacheDir: string,
  hash: string,
  result: ParseDocumentResult,
): Promise<void> {
  const cachePath = path.join(cacheDir, `${hash}.json`);
  await fs.writeFile(cachePath, JSON.stringify(result, null, 2), 'utf-8');
}
