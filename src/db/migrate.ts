/**
 * Database Migration Script — RLS Policies & Helpers
 * ==================================================
 * Reads and executes the Row Level Security policies defined in
 * `./rls/policies.sql` against the configured database.
 *
 * Usage:
 *   npx tsx src/db/migrate.ts
 *
 * This script:
 *   1. Reads the SQL file from disk.
 *   2. Opens a database connection and starts a transaction.
 *   3. Executes each statement sequentially.
 *   4. Commits on success or rolls back on failure.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../config/database';

/**
 * Splits a raw SQL string into individual statements.
 *
 * Handles the edge case of `BEGIN` / `COMMIT` blocks by detecting them
 * and keeping them as single cohesive blocks rather than splitting on
 * semicolons that appear inside the block.
 *
 * @param sql - The full SQL file content.
 * @returns An array of individual SQL statements ready for execution.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  const lines = sql.split('\n');
  let current: string[] = [];
  let insideBlock = false;

  for (const line of lines) {
    const trimmed = line.trim().toUpperCase();

    if (trimmed === 'BEGIN;' || trimmed === 'BEGIN') {
      insideBlock = true;
      current.push(line);
      continue;
    }

    if (trimmed === 'COMMIT;' || trimmed === 'COMMIT') {
      current.push(line);
      insideBlock = false;
      const block = current.join('\n').trim();
      if (block.length > 0) {
        statements.push(block);
      }
      current = [];
      continue;
    }

    if (insideBlock) {
      // Inside a BEGIN/COMMIT block — accumulate lines until the block ends.
      current.push(line);
    } else {
      // Outside a block — split on semicolons.
      current.push(line);
      const combined = current.join('\n').trim();

      if (combined.endsWith(';')) {
        statements.push(combined);
        current = [];
      }
    }
  }

  // Flush any remaining content that didn't end with a semicolon.
  const remaining = current.join('\n').trim();
  if (remaining.length > 0) {
    statements.push(remaining);
  }

  return statements;
}

/**
 * Runs all RLS migrations within a single transaction.
 *
 * If any statement fails the entire migration is rolled back, ensuring
 * the database is never left in a partially-migrated state.
 */
async function runMigrations(): Promise<void> {
  const sqlPath = path.join(__dirname, 'rls', 'policies.sql');

  // -------------------------------------------------------------------------
  // Step 1: Read the SQL file
  // -------------------------------------------------------------------------
  if (!fs.existsSync(sqlPath)) {
    console.error(`[migrate] SQL file not found: ${sqlPath}`);
    process.exit(1);
  }

  const rawSql = fs.readFileSync(sqlPath, 'utf-8');
  console.log(`[migrate] Read ${(rawSql.length / 1024).toFixed(1)} KB from ${sqlPath}`);

  const statements = splitSqlStatements(rawSql);
  console.log(`[migrate] Parsed ${statements.length} SQL statement(s)`);

  // -------------------------------------------------------------------------
  // Step 2: Connect to the database
  // -------------------------------------------------------------------------
  const client = await pool.connect();
  console.log('[migrate] Database connection established');

  try {
    // -------------------------------------------------------------------------
    // Step 3: Begin transaction
    // -------------------------------------------------------------------------
    await client.query('BEGIN');
    console.log('[migrate] Transaction started');

    // -------------------------------------------------------------------------
    // Step 4: Execute each statement
    // -------------------------------------------------------------------------
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i].trim();
      if (!stmt) continue;

      // Skip standalone BEGIN / COMMIT — we manage the transaction manually.
      const firstWord = stmt.split(/\s+/)[0].toUpperCase();
      if (firstWord === 'BEGIN' || firstWord === 'COMMIT') {
        continue;
      }

      const preview = stmt.replace(/\s+/g, ' ').substring(0, 80);
      console.log(`[migrate] (${i + 1}/${statements.length}) Executing: ${preview}...`);

      await client.query(stmt);
    }

    // -------------------------------------------------------------------------
    // Step 5: Commit
    // -------------------------------------------------------------------------
    await client.query('COMMIT');
    console.log('[migrate] Transaction committed successfully');
  } catch (error) {
    // -------------------------------------------------------------------------
    // Step 6 (error path): Roll back
    // -------------------------------------------------------------------------
    console.error('[migrate] Migration failed — rolling back transaction');
    await client.query('ROLLBACK').catch(() => {
      // If the rollback itself fails the connection is likely broken.
      console.error('[migrate] WARNING: Rollback failed');
    });

    if (error instanceof Error) {
      console.error(`[migrate] Error: ${error.message}`);
      console.error(error.stack);
    } else {
      console.error('[migrate] Unknown error:', error);
    }

    process.exit(1);
  } finally {
    // -------------------------------------------------------------------------
    // Step 7: Release the client back to the pool
    // -------------------------------------------------------------------------
    client.release();
    console.log('[migrate] Database connection released');
  }
}

// ---------------------------------------------------------------------------
// Execute
// ---------------------------------------------------------------------------
console.log('============================================');
console.log('  Multi-Tenant SaaS — RLS Policy Migration  ');
console.log('============================================\n');

runMigrations()
  .then(() => {
    console.log('\n[migrate] All migrations applied successfully.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n[migrate] Fatal error:', err);
    process.exit(1);
  });
