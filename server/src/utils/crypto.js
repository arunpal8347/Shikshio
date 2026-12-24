import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

/**
 * Encrypt a plaintext string using AES-256-GCM.
 * @param {string} plaintext - The text to encrypt
 * @param {string} hexKey - 32-byte hex key (64 hex chars)
 * @returns {string} - Format: iv:authTag:ciphertext (all hex)
 */
export function encrypt(plaintext, hexKey) {
  if (!plaintext || !hexKey) {
    throw new Error('Both plaintext and key are required for encryption');
  }

  const key = Buffer.from(hexKey, 'hex');
  if (key.length !== 32) {
    throw new Error('Encryption key must be 32 bytes (64 hex characters)');
  }

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt a ciphertext string encrypted with AES-256-GCM.
 * @param {string} encryptedData - Format: iv:authTag:ciphertext (all hex)
 * @param {string} hexKey - 32-byte hex key (64 hex chars)
 * @returns {string} - Decrypted plaintext
 */
export function decrypt(encryptedData, hexKey) {
  if (!encryptedData || !hexKey) {
    throw new Error('Both encrypted data and key are required for decryption');
  }

  const key = Buffer.from(hexKey, 'hex');
  if (key.length !== 32) {
    throw new Error('Encryption key must be 32 bytes (64 hex characters)');
  }

  const parts = encryptedData.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }

  const [ivHex, authTagHex, ciphertext] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Mask a string, showing only the last 4 characters.
 * @param {string} str - String to mask
 * @returns {string} - e.g., "rzp_live_****abcd"
 */
export function maskString(str) {
  if (!str || str.length <= 4) return '****';
  return str.slice(0, str.length - 4).replace(/./g, '*').substring(0, 8) + str.slice(-4);
}

/**
 * Constant-time string comparison to prevent timing attacks.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function constantTimeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Generate a cryptographically secure random token.
 * @param {number} bytes - Number of random bytes (default 32)
 * @returns {string} - Hex string
 */
export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Hash a token with SHA-256 for storage.
 * @param {string} token
 * @returns {string}
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
