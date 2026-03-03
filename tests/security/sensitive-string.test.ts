import { describe, it, expect } from 'vitest';
import { SensitiveString } from '../../src/security/sensitive-string.js';
import { inspect } from 'node:util';

describe('SensitiveString', () => {
  const SSN = '123-45-6789';

  it('decrypt() returns the original plaintext', () => {
    const s = new SensitiveString(SSN);
    expect(s.decrypt()).toBe(SSN);
  });

  it('masked getter returns ***-**-XXXX format', () => {
    const s = new SensitiveString(SSN);
    expect(s.masked).toBe('***-**-6789');
  });

  it('toString() returns masked value', () => {
    const s = new SensitiveString(SSN);
    expect(s.toString()).toBe('***-**-6789');
    expect(`${s}`).toBe('***-**-6789');
  });

  it('toJSON() returns masked value', () => {
    const s = new SensitiveString(SSN);
    expect(s.toJSON()).toBe('***-**-6789');
  });

  it('JSON.stringify uses masked value', () => {
    const s = new SensitiveString(SSN);
    const obj = { ssn: s };
    const json = JSON.stringify(obj);
    expect(json).toContain('***-**-6789');
    expect(json).not.toContain('123-45-6789');
  });

  it('util.inspect returns SensitiveString(masked)', () => {
    const s = new SensitiveString(SSN);
    const inspected = inspect(s);
    expect(inspected).toBe('SensitiveString(***-**-6789)');
    expect(inspected).not.toContain('123-45-6789');
  });

  it('string coercion via Symbol.toPrimitive returns masked value', () => {
    const s = new SensitiveString(SSN);
    // Force primitive coercion
    expect('' + s).toBe('***-**-6789');
  });

  it('each instance encrypts independently', () => {
    const s1 = new SensitiveString('111-22-3333');
    const s2 = new SensitiveString('444-55-6666');
    expect(s1.decrypt()).toBe('111-22-3333');
    expect(s2.decrypt()).toBe('444-55-6666');
    expect(s1.masked).toBe('***-**-3333');
    expect(s2.masked).toBe('***-**-6666');
  });
});
