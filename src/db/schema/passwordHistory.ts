/**
 * Password History schema — stores hashed previous passwords for reuse detection.
 *
 * When a user changes their password, the OLD password hash is archived here
 * so that future password changes can be checked against a configurable number
 * of recent passwords (default: last 5). This prevents password cycling.
 *
 * Records older than the retention window are cleaned up lazily by the
 * changePassword service method.
 */

import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/** Maximum number of previous passwords to check for reuse.
 *  Configurable via env var PASSWORD_HISTORY_CHECK_LIMIT (default: 5).
 */
export const PASSWORD_HISTORY_CHECK_LIMIT = parseInt(
  process.env.PASSWORD_HISTORY_CHECK_LIMIT || '5', 10,
);

/** Number of password history entries to keep per user.
 *  Configurable via env var PASSWORD_HISTORY_RETENTION (default: 10).
 */
export const PASSWORD_HISTORY_RETENTION = parseInt(
  process.env.PASSWORD_HISTORY_RETENTION || '10', 10,
);

export const passwordHistory = pgTable(
  'password_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    /**
     * The Argon2 hash of the previous password.
     * Stored so we can verify against it using argon2.verify().
     */
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),

    /** Reference to the user whose password this was. */
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    /** When this password was set (replaced by a newer one). */
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    userIdIdx: index('password_history_user_id_idx').on(table.userId),
  }),
);
