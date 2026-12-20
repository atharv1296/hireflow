const crypto = require('crypto');

/**
 * Generates a cryptographically secure random URL token alongside its SHA-256 hash.
 */
const generateSecureToken = (ttlMinutes = 1440) => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = ttlMinutes > 0 ? new Date(Date.now() + ttlMinutes * 60 * 1000) : null;
  return { rawToken, tokenHash, expiresAt };
};

/**
 * Deterministically hashes a raw token with SHA-256 for database lookup.
 */
const hashToken = (rawToken = '') =>
  crypto.createHash('sha256').update(String(rawToken).trim()).digest('hex');

/**
 * Constant-time comparison for two SHA-256 hex hashes.
 */
const tokensMatch = (hashA = '', hashB = '') => {
  if (!hashA || !hashB || hashA.length !== hashB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hashA, 'hex'), Buffer.from(hashB, 'hex'));
  } catch {
    return false;
  }
};

module.exports = { generateSecureToken, hashToken, tokensMatch };
