/**
 * Password hashing and verification utilities using Argon2id.
 *
 * Argon2id is the recommended variant of the Argon2 family as it combines
 * protection against both side-channel and GPU-based attacks. The cost
 * parameters are aligned with OWASP recommendations.
 */

import argon2 from 'argon2';
import env from '../../config/env';

// ─── Hashing ────────────────────────────────────────────────────────────────

/**
 * Hashes a plain-text password using the Argon2id algorithm.
 *
 * @param plainText - The raw password string.
 * @returns The encoded Argon2 hash string.
 */
export async function hashPassword(plainText: string): Promise<string> {
  return argon2.hash(plainText, {
    type: argon2.argon2id,
    memoryCost: env.ARGON2_MEMORY_COST || 65536, // 64 MB
    timeCost: env.ARGON2_TIME_COST || 3, // 3 iterations
    parallelism: env.ARGON2_PARALLELISM || 4, // 4 threads
    hashLength: 32, // 32-byte output
  });
}

/**
 * Verifies a plain-text password against a previously hashed password.
 *
 * @param hashedPassword - The stored Argon2 hash.
 * @param plainText - The raw password string to verify.
 * @returns `true` if the password matches, `false` otherwise.
 */
export async function verifyPassword(
  hashedPassword: string,
  plainText: string,
): Promise<boolean> {
  try {
    return await argon2.verify(hashedPassword, plainText);
  } catch {
    // Argon2 will throw on malformed hashes. Treat as non-match.
    return false;
  }
}

export default { hashPassword, verifyPassword };
