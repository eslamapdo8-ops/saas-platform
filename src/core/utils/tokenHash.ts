/**
 * Token hashing utilities using Node.js crypto (SHA-256).
 *
 * These functions are intended for hashing **opaque tokens** (e.g., refresh
 * tokens) before storing them in the database. Because token hashes only
 * need to be computed once and compared deterministically, a fast hash
 * like SHA-256 is appropriate here — in contrast to passwords, which
 * require the intentional slowness of Argon2.
 */

import { createHash, timingSafeEqual } from 'crypto';

/**
 * Hashes a token string using SHA-256.
 *
 * @param token - The raw token string.
 * @returns The hex-encoded SHA-256 digest.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Verifies that a plain-text token matches a stored SHA-256 hash.
 *
 * Uses `timingSafeEqual` to prevent timing attacks when comparing hashes.
 *
 * @param token - The raw token string to verify.
 * @param hash  - The stored hex-encoded SHA-256 digest.
 * @returns `true` if the token produces the same hash, `false` otherwise.
 */
export function verifyTokenHash(token: string, hash: string): boolean {
  const computedHash = hashToken(token);

  // Convert both hex strings to Buffers for timing-safe comparison.
  // If lengths differ (shouldn't happen with SHA-256), the comparison
  // safely returns false without leaking length information.
  if (computedHash.length !== hash.length) {
    return false;
  }

  try {
    return timingSafeEqual(
      Buffer.from(computedHash, 'hex'),
      Buffer.from(hash, 'hex'),
    );
  } catch {
    return false;
  }
}

export default { hashToken, verifyTokenHash };
