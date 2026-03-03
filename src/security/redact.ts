/**
 * SSN detection and redaction utilities.
 * Targets XXX-XX-XXXX and XXX XX XXXX patterns.
 * Deliberately skips bare 9-digit runs to avoid false positives with EINs, phone numbers, etc.
 */

const SSN_REGEX = /\b\d{3}[-\s]\d{2}[-\s]\d{4}\b/g;

export interface RedactionResult {
  redactedText: string;
  redactions: string[];
}

/**
 * Replaces SSN patterns in text with numbered placeholders.
 * Returns the redacted text and an array of the original values.
 */
export function redactSSNs(text: string): RedactionResult {
  const redactions: string[] = [];
  const redactedText = text.replace(SSN_REGEX, (match) => {
    redactions.push(match);
    return `[SSN-REDACTED-${redactions.length}]`;
  });
  return { redactedText, redactions };
}

/**
 * Recursively strips SSN-like values from a parsed object.
 * Targets:
 * - Any key named "ssn" (case-insensitive)
 * - Any string value matching the SSN regex
 */
export function stripSSNsFromParsed(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj === 'string') {
    // Replace inline SSN patterns in string values
    return obj.replace(SSN_REGEX, '[SSN-REMOVED]');
  }
  if (Array.isArray(obj)) {
    return obj.map(item => stripSSNsFromParsed(item));
  }
  if (typeof obj === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
      if (key.toLowerCase() === 'ssn') {
        result[key] = '[SSN-REMOVED]';
      } else {
        result[key] = stripSSNsFromParsed(value);
      }
    }
    return result;
  }
  return obj;
}
