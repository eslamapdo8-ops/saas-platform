import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    /**
     * SHA-256 hash of the raw refresh token.
     *
     * IMPORTANT: never store the plaintext token. The raw value is sent to the
     * client and hashed server-side before persistence so that a database leak
     * does not compromise active sessions.
     */
    tokenHash: varchar('token_hash', { length: 255 }).notNull().unique(),

    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    /**
     * Denormalised tenant ID — kept here so Row-Level Security policies can
     * enforce tenant isolation without an expensive JOIN at query time.
     */
    tenantId: uuid('tenant_id').notNull(),

    deviceId: varchar('device_id', { length: 255 }),
    userAgent: text('user_agent'),
    ipAddress: varchar('ip_address', { length: 45 }),

    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tokenHashIdx: index('refresh_tokens_token_hash_idx').on(table.tokenHash),
    userIdIdx: index('refresh_tokens_user_id_idx').on(table.userId),
  })
);
