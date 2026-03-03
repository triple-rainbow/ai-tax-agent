import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { computeFileHash, loadCachedResult, saveCachedResult } from '../../src/parsers/cache.js';

describe('cache', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cache-test-'));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  describe('computeFileHash', () => {
    it('returns consistent hex string for same content', async () => {
      const filePath = path.join(tmpDir, 'test.txt');
      await fs.writeFile(filePath, 'hello world');

      const hash1 = await computeFileHash(filePath);
      const hash2 = await computeFileHash(filePath);

      expect(hash1).toBe(hash2);
      expect(hash1).toMatch(/^[0-9a-f]{64}$/);
    });

    it('returns different hash for different content', async () => {
      const file1 = path.join(tmpDir, 'a.txt');
      const file2 = path.join(tmpDir, 'b.txt');
      await fs.writeFile(file1, 'content A');
      await fs.writeFile(file2, 'content B');

      const hash1 = await computeFileHash(file1);
      const hash2 = await computeFileHash(file2);

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('saveCachedResult + loadCachedResult', () => {
    it('round-trips a ParseDocumentResult', async () => {
      const cacheDir = path.join(tmpDir, 'cache');
      await fs.mkdir(cacheDir, { recursive: true });

      const result = {
        documentType: 'W-2',
        confidence: 0.95,
        data: { wages: 50000, federalWithheld: 5000 },
        validationErrors: [],
      };

      await saveCachedResult(cacheDir, 'abc123', result);
      const loaded = await loadCachedResult(cacheDir, 'abc123');

      expect(loaded).toEqual(result);
    });
  });

  describe('loadCachedResult', () => {
    it('returns null for missing file', async () => {
      const result = await loadCachedResult(tmpDir, 'nonexistent');
      expect(result).toBeNull();
    });

    it('returns null for corrupt JSON', async () => {
      const cacheDir = path.join(tmpDir, 'cache');
      await fs.mkdir(cacheDir, { recursive: true });
      await fs.writeFile(path.join(cacheDir, 'bad.json'), '{not valid json!!!');

      const result = await loadCachedResult(cacheDir, 'bad');
      expect(result).toBeNull();
    });
  });
});
