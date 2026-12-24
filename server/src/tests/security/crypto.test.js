import { describe, test, expect } from '@jest/globals';
import { encrypt, decrypt, maskString, constantTimeCompare, hashToken } from '../../utils/crypto.js';
import crypto from 'crypto';

describe('Crypto Utilities', () => {
  const testKey = crypto.randomBytes(32).toString('hex');

  describe('AES-256-GCM Encryption', () => {
    test('encrypt and decrypt round-trip', () => {
      const plaintext = 'rzp_live_abcdef1234567890';
      const encrypted = encrypt(plaintext, testKey);
      const decrypted = decrypt(encrypted, testKey);
      expect(decrypted).toBe(plaintext);
    });

    test('different IVs produce different ciphertexts', () => {
      const plaintext = 'same-text';
      const enc1 = encrypt(plaintext, testKey);
      const enc2 = encrypt(plaintext, testKey);
      expect(enc1).not.toBe(enc2); // Random IV each time
      expect(decrypt(enc1, testKey)).toBe(plaintext);
      expect(decrypt(enc2, testKey)).toBe(plaintext);
    });

    test('wrong key fails to decrypt', () => {
      const plaintext = 'secret-data';
      const encrypted = encrypt(plaintext, testKey);
      const wrongKey = crypto.randomBytes(32).toString('hex');
      expect(() => decrypt(encrypted, wrongKey)).toThrow();
    });

    test('tampered ciphertext fails', () => {
      const plaintext = 'secret-data';
      const encrypted = encrypt(plaintext, testKey);
      const parts = encrypted.split(':');
      // Tamper with ciphertext
      parts[2] = parts[2].replace(/./g, 'f');
      const tampered = parts.join(':');
      expect(() => decrypt(tampered, testKey)).toThrow();
    });

    test('invalid key length throws', () => {
      expect(() => encrypt('test', 'short')).toThrow();
    });

    test('empty inputs throw', () => {
      expect(() => encrypt('', testKey)).toThrow();
      expect(() => encrypt('test', '')).toThrow();
    });
  });

  describe('maskString', () => {
    test('masks long string', () => {
      expect(maskString('rzp_live_abcdefgh')).toBe('********efgh');
    });

    test('short string returns all asterisks', () => {
      expect(maskString('abc')).toBe('****');
    });

    test('empty string returns all asterisks', () => {
      expect(maskString('')).toBe('****');
    });
  });

  describe('constantTimeCompare', () => {
    test('equal strings return true', () => {
      expect(constantTimeCompare('abc123', 'abc123')).toBe(true);
    });

    test('different strings return false', () => {
      expect(constantTimeCompare('abc123', 'abc456')).toBe(false);
    });

    test('different lengths return false', () => {
      expect(constantTimeCompare('short', 'longer-string')).toBe(false);
    });

    test('non-strings return false', () => {
      expect(constantTimeCompare(null, 'test')).toBe(false);
    });
  });

  describe('hashToken', () => {
    test('produces consistent hash', () => {
      const token = 'test-token-123';
      expect(hashToken(token)).toBe(hashToken(token));
    });

    test('different tokens produce different hashes', () => {
      expect(hashToken('token1')).not.toBe(hashToken('token2'));
    });
  });
});
