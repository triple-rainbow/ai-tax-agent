import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

export interface PDFReadResult {
  text: string;
  pageCount: number;
  /** If text extraction yields nothing, the raw PDF buffer for vision API */
  rawBuffer: Buffer;
  isScanned: boolean;
}

/**
 * Reads a PDF file and attempts to extract text.
 * pdf-lib does not provide full text extraction, so we do a best-effort
 * approach: if the PDF has no extractable text, we flag it as scanned
 * and return the raw buffer for vision-based processing.
 */
export async function readPDF(filePath: string): Promise<PDFReadResult> {
  const buffer = await readFile(filePath);
  const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();

  // pdf-lib does not have a built-in text extraction API.
  // We treat all PDFs as potentially needing vision processing,
  // but attempt a basic text extraction from the raw buffer.
  const text = extractTextFromBuffer(buffer);
  const isScanned = text.trim().length < 50; // heuristic: very little text means scanned
  const extractedLen = text.trim().length;
  console.log(`    PDF: ${pageCount} page(s), extracted ${extractedLen} chars of text`);
  if (isScanned) {
    console.log(`    PDF: treating as scanned (< 50 chars extracted) — will use vision API`);
  } else {
    console.log(`    PDF: treating as text-based — will use text API`);
  }

  return {
    text,
    pageCount,
    rawBuffer: buffer,
    isScanned,
  };
}

/**
 * Basic text extraction: look for text stream content in the PDF buffer.
 * This is a simple heuristic -- for production use, a dedicated library
 * like pdf-parse would be preferred.
 */
function extractTextFromBuffer(buffer: Buffer): string {
  const content = buffer.toString('latin1');
  const textSegments: string[] = [];

  // Extract text between BT (begin text) and ET (end text) operators
  const btEtRegex = /BT\s([\s\S]*?)ET/g;
  let match: RegExpExecArray | null;
  while ((match = btEtRegex.exec(content)) !== null) {
    const block = match[1];
    // Extract parenthesized strings (Tj operator text)
    const tjRegex = /\(([^)]*)\)\s*Tj/g;
    let tjMatch: RegExpExecArray | null;
    while ((tjMatch = tjRegex.exec(block)) !== null) {
      textSegments.push(tjMatch[1]);
    }
    // Also try TJ arrays
    const tjArrayRegex = /\[([^\]]*)\]\s*TJ/gi;
    let arrMatch: RegExpExecArray | null;
    while ((arrMatch = tjArrayRegex.exec(block)) !== null) {
      const inner = arrMatch[1];
      const strRegex = /\(([^)]*)\)/g;
      let strMatch: RegExpExecArray | null;
      while ((strMatch = strRegex.exec(inner)) !== null) {
        textSegments.push(strMatch[1]);
      }
    }
  }

  return textSegments.join(' ').trim();
}
