import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

// Per-session random key — never persisted, never logged
const SESSION_KEY = randomBytes(32);
const ALGORITHM = 'aes-256-gcm';

/**
 * Wraps a sensitive string (e.g. SSN) in AES-256-GCM encryption.
 * All coercion paths (toString, toJSON, inspect) return a masked value.
 * The plaintext is only available via the explicit decrypt() method.
 */
export class SensitiveString {
  #ciphertext: Buffer;
  #iv: Buffer;
  #authTag: Buffer;
  #lastFour: string;

  constructor(plaintext: string) {
    this.#iv = randomBytes(16);
    const cipher = createCipheriv(ALGORITHM, SESSION_KEY, this.#iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    this.#authTag = cipher.getAuthTag();
    this.#ciphertext = encrypted;

    // Store last 4 characters for masking (SSN last 4 digits)
    this.#lastFour = plaintext.replace(/\D/g, '').slice(-4);
  }

  /** Returns the original plaintext. Only call at authorized decryption points. */
  decrypt(): string {
    const decipher = createDecipheriv(ALGORITHM, SESSION_KEY, this.#iv);
    decipher.setAuthTag(this.#authTag);
    return Buffer.concat([decipher.update(this.#ciphertext), decipher.final()]).toString('utf8');
  }

  /** Returns masked representation: ***-**-XXXX */
  get masked(): string {
    return `***-**-${this.#lastFour}`;
  }

  toString(): string {
    return this.masked;
  }

  toJSON(): string {
    return this.masked;
  }

  [Symbol.toPrimitive](): string {
    return this.masked;
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `SensitiveString(${this.masked})`;
  }
}
