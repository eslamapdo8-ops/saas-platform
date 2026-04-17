/**
 * PostgreSQL database connection configuration.
 *
 * Uses the `pg` Pool for connection management and Drizzle ORM as the
 * query builder.  Connection parameters are read from environment
 * variables via the centralised `env` config module.
 *
 * SECURITY NOTE: The `DATABASE_URL` is never logged in full.  Only the
 * host, port, and database name are included in startup log messages.
 * Credentials and query parameters are redacted.
 */

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../db/schema';
import env from './env';

// ─── Connection Pool ────────────────────────────────────────────────────────

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 2_000,
});

// ─── Pool Event Logging (Sanitized) ─────────────────────────────────────────

pool.on('connect', () => {
  console.log('[DB] New client connected to the database pool');
});

pool.on('remove', () => {
  console.log('[DB] Client removed from the database pool');
});

pool.on('error', (err) => {
  // Log the error message but scrub any accidental DATABASE_URL inclusion
  const safeMessage = err.message.includes(env.DATABASE_URL)
    ? err.message.replace(env.DATABASE_URL, '[REDACTED]')
    : err.message;
  console.error('[DB] Unexpected error on idle database client:', safeMessage);
});

// ─── Startup Verification ──────────────────────────────────────────────────

/**
 * Extracts safe, non-sensitive connection info for log messages.
 * Strips username, password, and query parameters from the URL.
 */
function sanitizeConnectionInfo(connectionString: string): string {
  try {
    const url = new URL(connectionString);

    // Only expose host, port, and database name
    const host = url.hostname || 'unknown';
    const port = url.port || '5432';
    const database = url.pathname.replace(/^\//, '') || 'unknown';

    return `${host}:${port}/${database}`;
  } catch {
    // If parsing fails, return a generic placeholder
    return '<configured-via-env>';
  }
}

// Verify the connection on startup — log only sanitized info
pool
  .query('SELECT NOW()')
  .then((res) => {
    const safeInfo = sanitizeConnectionInfo(env.DATABASE_URL);
    console.log(
      `[DB] Successfully connected to PostgreSQL at ${safeInfo} (server time: ${res.rows[0].now})`
    );
  })
  .catch((err) => {
    // Sanitize error message to prevent accidental DATABASE_URL leakage
    const safeMessage = err.message.includes(env.DATABASE_URL)
      ? err.message.replace(env.DATABASE_URL, '[REDACTED]')
      : err.message;
    console.error('[DB] Failed to connect to PostgreSQL:', safeMessage);
    process.exit(1);
  });

// ─── Exports ────────────────────────────────────────────────────────────────

export const db = drizzle(pool, { schema });

export { pool };
