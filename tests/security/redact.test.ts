import { describe, it, expect } from 'vitest';
import { redactSSNs, stripSSNsFromParsed } from '../../src/security/redact.js';

describe('redactSSNs', () => {
  it('redacts dash-separated SSNs', () => {
    const result = redactSSNs('My SSN is 123-45-6789.');
    expect(result.redactedText).toBe('My SSN is [SSN-REDACTED-1].');
    expect(result.redactions).toEqual(['123-45-6789']);
  });

  it('redacts space-separated SSNs', () => {
    const result = redactSSNs('SSN: 123 45 6789');
    expect(result.redactedText).toBe('SSN: [SSN-REDACTED-1]');
    expect(result.redactions).toEqual(['123 45 6789']);
  });

  it('redacts multiple SSNs with numbered placeholders', () => {
    const result = redactSSNs('First: 111-22-3333, Second: 444-55-6666');
    expect(result.redactedText).toBe('First: [SSN-REDACTED-1], Second: [SSN-REDACTED-2]');
    expect(result.redactions).toEqual(['111-22-3333', '444-55-6666']);
  });

  it('returns original text when no SSNs are present', () => {
    const text = 'No sensitive data here. EIN: 12-3456789. Phone: 555-123-4567.';
    const result = redactSSNs(text);
    expect(result.redactedText).toBe(text);
    expect(result.redactions).toEqual([]);
  });

  it('does not match bare 9-digit numbers', () => {
    const result = redactSSNs('Account number: 123456789');
    expect(result.redactedText).toBe('Account number: 123456789');
    expect(result.redactions).toEqual([]);
  });
});

describe('stripSSNsFromParsed', () => {
  it('replaces ssn keys with placeholder', () => {
    const input = { employee: { name: 'John', ssn: '123-45-6789' } };
    const result = stripSSNsFromParsed(input) as any;
    expect(result.employee.ssn).toBe('[SSN-REMOVED]');
    expect(result.employee.name).toBe('John');
  });

  it('handles case-insensitive ssn keys', () => {
    const input = { SSN: '123-45-6789', name: 'Jane' };
    const result = stripSSNsFromParsed(input) as any;
    expect(result.SSN).toBe('[SSN-REMOVED]');
  });

  it('strips SSN patterns from string values', () => {
    const input = { note: 'SSN is 123-45-6789 on file' };
    const result = stripSSNsFromParsed(input) as any;
    expect(result.note).toBe('SSN is [SSN-REMOVED] on file');
  });

  it('recursively processes nested objects and arrays', () => {
    const input = {
      employees: [
        { name: 'A', ssn: '111-22-3333' },
        { name: 'B', ssn: '444-55-6666' },
      ],
    };
    const result = stripSSNsFromParsed(input) as any;
    expect(result.employees[0].ssn).toBe('[SSN-REMOVED]');
    expect(result.employees[1].ssn).toBe('[SSN-REMOVED]');
    expect(result.employees[0].name).toBe('A');
  });

  it('passes through null, undefined, and numbers', () => {
    expect(stripSSNsFromParsed(null)).toBeNull();
    expect(stripSSNsFromParsed(undefined)).toBeUndefined();
    expect(stripSSNsFromParsed(42)).toBe(42);
  });
});
