import { describe, it, expect } from 'vitest';
import { validateW2, validateSSN } from '../../src/parsers/validators.js';

describe('validateSSN', () => {
  it('accepts valid SSN format', () => {
    expect(validateSSN('123-45-6789')).toBe(true);
  });
  it('rejects invalid SSN', () => {
    expect(validateSSN('000-00-0000')).toBe(false);
    expect(validateSSN('abc')).toBe(false);
  });
});

describe('validateW2', () => {
  it('flags when withholding exceeds wages', () => {
    const errors = validateW2({ wages: 50000, federalWithheld: 60000 });
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toContain('withholding');
  });
  it('returns no errors for valid data', () => {
    const errors = validateW2({ wages: 50000, federalWithheld: 8000 });
    expect(errors).toHaveLength(0);
  });
});
