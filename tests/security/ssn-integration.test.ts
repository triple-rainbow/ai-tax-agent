import { describe, it, expect } from 'vitest';
import { SensitiveString } from '../../src/security/sensitive-string.js';
import { redactSSNs, stripSSNsFromParsed } from '../../src/security/redact.js';
import { validateSSN } from '../../src/parsers/validators.js';

describe('SSN protection integration', () => {
  const RAW_SSN = '123-45-6789';

  it('full lifecycle: redact before LLM, strip from response, encrypt user input', () => {
    // Layer 1: Document text is redacted before LLM
    const docText = `Employee SSN: ${RAW_SSN}`;
    const { redactedText } = redactSSNs(docText);
    expect(redactedText).not.toContain(RAW_SSN);
    expect(redactedText).toContain('[SSN-REDACTED-1]');

    // Layer 1: LLM response is stripped
    const llmResponse = { employee: { name: 'John Doe', ssn: RAW_SSN } };
    const stripped = stripSSNsFromParsed(llmResponse) as any;
    expect(stripped.employee.ssn).toBe('[SSN-REMOVED]');

    // Layer 3: SensitiveString prevents accidental exposure
    const sensitive = new SensitiveString(RAW_SSN);
    expect(JSON.stringify({ ssn: sensitive })).not.toContain(RAW_SSN);
    expect(`${sensitive}`).not.toContain(RAW_SSN);

    // Validation works with SensitiveString
    expect(validateSSN(sensitive)).toBe(true);

    // Decrypt recovers original value
    expect(sensitive.decrypt()).toBe(RAW_SSN);
  });

  it('validateSSN accepts both plain strings and SensitiveString', () => {
    expect(validateSSN('123-45-6789')).toBe(true);
    expect(validateSSN(new SensitiveString('123-45-6789'))).toBe(true);
    expect(validateSSN(new SensitiveString('000-00-0000'))).toBe(false);
  });
});
