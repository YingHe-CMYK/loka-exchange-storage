// Application-layer authenticated encryption (AES-256-GCM) and HMAC-SHA256
// blind indexing for sensitive user PII and confidential deal artifacts.
// Supports key rotation via key_version. Refuses fallback key in production.

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { ApiError } from './errors.mjs';

const LOCAL_FALLBACK_KEY_HEX = createHash('sha256')
  .update('loka-local-test-only-pii-master-key-do-not-use-in-prod-v1')
  .digest('hex');

const LOCAL_FALLBACK_BLIND_KEY = createHash('sha256')
  .update('loka-local-test-only-blind-index-key-v1')
  .digest('hex');

function assertNonProdFallbackAllowed(env = process.env) {
  for (const k of ['NODE_ENV', 'LOKA_ENV', 'APP_ENV', 'CLOUDFLARE_ENV']) {
    const v = String(env[k] || '').trim().toLowerCase();
    if (v === 'production' || v === 'prod' || v === 'live') {
      throw new ApiError(
        503,
        'PII encryption master key must be provided via secret store in production.',
        'MISSING_MASTER_KEY'
      );
    }
  }
}

export function getMasterKey(env = process.env) {
  const raw = env.LOKA_PII_MASTER_KEY;
  if (raw) {
    const cleaned = raw.trim();
    if (!/^[0-9a-f]{64}$/i.test(cleaned)) {
      throw new ApiError(500, 'LOKA_PII_MASTER_KEY must be a 64-char hex (32-byte) key.', 'INVALID_MASTER_KEY');
    }
    return {
      keyVersion: String(env.LOKA_PII_KEY_VERSION || 'v1').trim(),
      keyBuffer: Buffer.from(cleaned, 'hex'),
    };
  }
  assertNonProdFallbackAllowed(env);
  return {
    keyVersion: 'local-v1',
    keyBuffer: Buffer.from(LOCAL_FALLBACK_KEY_HEX, 'hex'),
  };
}

export function blindIndexEmail(email, env = process.env) {
  const key = env.LOKA_BLIND_INDEX_KEY || (assertNonProdFallbackAllowed(env), LOCAL_FALLBACK_BLIND_KEY);
  return createHmac('sha256', key)
    .update(`email:${String(email || '').trim().toLowerCase()}`)
    .digest('hex');
}

/**
 * Encrypt any JSON-serializable object with AES-256-GCM + AAD binding
 * (prevents ciphertext swap across users or records).
 */
export function encryptJsonPayload(payload, aadContext, env = process.env) {
  const { keyVersion, keyBuffer } = getMasterKey(env);
  const iv = randomBytes(12); // 96-bit GCM nonce
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const cipher = createCipheriv('aes-256-gcm', keyBuffer, iv);
  cipher.setAAD(Buffer.from(String(aadContext), 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    keyVersion,
    algorithm: 'aes-256-gcm',
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextB64: encrypted.toString('base64'),
    payloadSha256: createHash('sha256').update(plaintext).digest('hex'),
  };
}

/**
 * Decrypt an AES-256-GCM envelope. Throws ApiError(500) on tampering or wrong AAD.
 */
export function decryptJsonPayload({ ivHex, authTagHex, ciphertextB64 }, aadContext, env = process.env) {
  const { keyBuffer } = getMasterKey(env);
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyBuffer, Buffer.from(ivHex, 'hex'));
    decipher.setAAD(Buffer.from(String(aadContext), 'utf8'));
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ciphertextB64, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    throw new ApiError(500, 'Encrypted vault integrity check failed.', 'VAULT_DECRYPT_FAILED');
  }
}
