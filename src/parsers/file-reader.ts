import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { readPDF } from './pdf-reader.js';

export interface DocumentFileResult {
  content: string | Buffer;
  mimeType: string;
  isImage: boolean;
}

const MIME_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.txt': 'text/plain',
};

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

export async function readDocumentFile(filePath: string): Promise<DocumentFileResult> {
  const ext = extname(filePath).toLowerCase();
  const mimeType = MIME_TYPES[ext] ?? 'application/octet-stream';

  if (ext === '.pdf') {
    const pdfResult = await readPDF(filePath);
    if (pdfResult.isScanned) {
      // Scanned PDF: return raw buffer for vision processing
      return {
        content: pdfResult.rawBuffer,
        mimeType: 'application/pdf',
        isImage: true,
      };
    }
    // Text-based PDF: return extracted text
    return {
      content: pdfResult.text,
      mimeType: 'text/plain',
      isImage: false,
    };
  }

  if (IMAGE_EXTENSIONS.has(ext)) {
    const buffer = await readFile(filePath);
    return {
      content: buffer,
      mimeType,
      isImage: true,
    };
  }

  // Text-based files: CSV, JSON, TXT
  const text = await readFile(filePath, 'utf-8');
  return {
    content: text,
    mimeType,
    isImage: false,
  };
}
