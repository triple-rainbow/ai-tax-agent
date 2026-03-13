import { readFile } from 'node:fs/promises';
import { PDFParse } from 'pdf-parse';

export interface PDFReadResult {
  text: string;
  pageCount: number;
  /** If text extraction yields nothing, the raw PDF buffer for vision API */
  rawBuffer: Buffer;
  isScanned: boolean;
}

/**
 * Reads a PDF file and extracts text using pdf-parse (pdfjs-dist).
 * If text extraction yields very little content, flags it as scanned
 * so the caller can fall back to vision-based processing.
 */
export async function readPDF(filePath: string): Promise<PDFReadResult> {
  const buffer = await readFile(filePath);
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const textResult = await parser.getText();

  const text = textResult.text.trim();
  const pageCount = textResult.pages.length;
  const isScanned = text.length < 50;

  console.log(`    PDF: ${pageCount} page(s), extracted ${text.length} chars of text`);
  if (isScanned) {
    console.log(`    PDF: treating as scanned (< 50 chars extracted) — will use vision API`);
  } else {
    console.log(`    PDF: treating as text-based — will use text API`);
  }

  await parser.destroy();

  return {
    text,
    pageCount,
    rawBuffer: buffer,
    isScanned,
  };
}
