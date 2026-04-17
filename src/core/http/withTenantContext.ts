/**
 * Tenant-context middleware for the SaaS platform.
 *
 * After authentication this middleware establishes a dedicated PostgreSQL
 * connection from the pool, begins a transaction, and sets the Row-Level
 * Security (RLS) context via `SET LOCAL` within that transaction.  A
 * request-specific Drizzle ORM instance bound to the connection is
 * attached to `req.db`.
 *
 * All subsequent database queries within the same request that use
 * `getRequestDb(req)` will automatically be scoped to that tenant by
 * PostgreSQL's RLS policies.
 *
 * When the response finishes the transaction is committed (or rolled
 * back on premature close / error) and the connection is released back
 * to the pool.  Because `SET LOCAL` is transaction-scoped, the RLS
 * context is automatically cleared when the transaction ends — no
 * manual cleanup of `app.tenant_id` / `app.user_id` is needed.
 */

import { Response, NextFunction } from 'express';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { PoolClient } from 'pg';

// ─── Types ──────────────────────────────────────────────────────────────────

/** A Drizzle database instance bound to a specific pool client. */
type DrizzleWithClient = NodePgDatabase<typeof import('../../db/schema')>;

// ─── Middleware ─────────────────────────────────────────────────────────────

/**
 * Express middleware that sets the PostgreSQL RLS tenant context for the
 * current request within a database transaction.
 *
 * **Prerequisite:** the `authenticate` middleware must run before this one so
 * that `req.user.tenantId` and `req.user.id` are available.
 *
 * **How it works:**
 * 1. Obtain a dedicated client from the pool via `pool.connect()`.
 * 2. Begin an explicit transaction (`BEGIN`).
 * 3. Execute `SET LOCAL app.tenant_id = $1` and `SET LOCAL app.user_id = $1`
 *    — these are scoped to the transaction and automatically cleared on
 *      COMMIT / ROLLBACK.
 * 4. Create a Drizzle ORM instance from the dedicated client and attach
 *    it to `req.db` for use by services and repositories.
 * 5. Register a `finish` listener to COMMIT the transaction and release
 *    the client back to the pool.  A `close` listener handles premature
 *    disconnects by ROLLBACK-ing instead.
 */
export async function withTenantContext(
  req: any,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.user?.tenantId) {
    res.status(400).json({
      success: false,
      message: 'Cannot establish tenant context: no tenant ID found on the authenticated user.',
    });
    return;
  }

  if (!req.user?.id) {
    res.status(400).json({
      success: false,
      message: 'Cannot establish tenant context: no user ID found on the authenticated user.',
    });
    return;
  }

  const tenantId: string = req.user.tenantId;
  const userId: string = req.user.id;

  let client: PoolClient | null = null;

  try {
    // Dynamically import the database pool to avoid hard compile-time coupling.
    // This also allows the config/database module to be stubbed in tests.
    const { pool } = await import('../../config/database');

    // ── Step 1: Pin a dedicated client ─────────────────────────────────
    // Using `pool.connect()` gives us a single connection that will be used
    // for the entire request lifecycle.  This guarantees that the RLS
    // context we set below is visible to every subsequent query.
    client = await pool.connect();

    // ── Step 2: Begin transaction & set RLS context ────────────────────
    // We use `SET LOCAL` (equivalent to `set_config(name, value, true)`)
    // which is automatically scoped to the current transaction.  When the
    // transaction is COMMIT-ed or ROLLBACK-ed, the settings are discarded,
    // so there is no risk of leaking tenant data across requests.
    await client.query('BEGIN');
    await client.query('SET LOCAL app.tenant_id = $1', [tenantId]);
    await client.query('SET LOCAL app.user_id = $1', [userId]);

    // ── Step 3: Create request-scoped Drizzle instance ─────────────────
    // Services and repositories should use `getRequestDb(req)` to obtain
    // this instance.  All queries through it will be RLS-scoped.
    const schema = await import('../../db/schema');
    const requestDb = drizzle(client, { schema }) as DrizzleWithClient;
    req.db = requestDb;
    req._tenantClient = client;

    // Mark that the tenant context has been successfully established.
    req.tenantContextSet = true;

    // ── Step 4: Cleanup on response finish ─────────────────────────────
    // COMMIT the transaction (which also clears SET LOCAL values) and
    // release the client back to the pool.
    let settled = false;
    const finishCleanup = async () => {
      if (settled) return;
      settled = true;
      try {
        if (client) {
          await client.query('COMMIT');
          client.release();
          client = null;
        }
      } catch (cleanupError) {
        console.error(
          '[withTenantContext] Failed to commit tenant context transaction:',
          cleanupError,
        );
        try { client?.release(); } catch { /* ignore */ }
      }
    };

    // Handle premature close (e.g. client disconnect) — ROLLBACK instead.
    const closeCleanup = async () => {
      if (settled) return;
      settled = true;
      try {
        if (client) {
          await client.query('ROLLBACK');
          client.release();
          client = null;
        }
      } catch (cleanupError) {
        console.error(
          '[withTenantContext] Failed to rollback tenant context transaction:',
          cleanupError,
        );
        try { client?.release(); } catch { /* ignore */ }
      }
    };

    res.on('finish', finishCleanup);
    res.on('close', closeCleanup);

    next();
  } catch (error) {
    console.error(
      '[withTenantContext] Failed to set PostgreSQL tenant context:',
      error,
    );

    // Rollback and release the client on error
    try {
      if (client) {
        await client.query('ROLLBACK');
        client.release();
        client = null;
      }
    } catch (releaseError) {
      console.error('[withTenantContext] Error during cleanup:', releaseError);
      try { client?.release(); } catch { /* ignore */ }
    }

    res.status(500).json({
      success: false,
      message: 'Failed to establish tenant context.',
    });
  }
}

/**
 * Returns the request-scoped Drizzle database instance if tenant context
 * has been established, otherwise falls back to the global `db`.
 *
 * Services and repositories should call this function instead of importing
 * `db` directly to ensure RLS-scoped queries when a tenant context exists.
 *
 * @example
 * ```ts
 * import { getRequestDb } from '../../core/http/withTenantContext';
 * import { users } from '../../db/schema';
 *
 * export class UsersService {
 *   static async findById(id: string, req: Request) {
 *     const db = getRequestDb(req);
 *     return db.select().from(users).where(eq(users.id, id)).limit(1);
 *   }
 * }
 * ```
 */
export async function getRequestDb(req: any): Promise<DrizzleWithClient> {
  if (req.db) {
    return req.db;
  }

  // Fallback: import global db (no RLS scoping)
  const { db } = await import('../../config/database');
  return db;
}

export default withTenantContext;
