import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
} from 'drizzle-orm/pg-core';

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),

  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 100 }).notNull().unique(),
  description: text('description'),

  domain: varchar('domain', { length: 255 }).unique(),
  logoUrl: varchar('logo_url', { length: 500 }),

  isActive: boolean('is_active').default(true).notNull(),

  /** Subscription plan — one of `free`, `pro`, `enterprise`. */
  plan: varchar('plan', { length: 50 }).default('free').notNull(),

  /** Maximum number of users allowed for the current plan. */
  maxUsers: integer('max_users').default(5).notNull(),

  /** Arbitrary JSON settings (feature flags, branding, etc.). */
  settings: jsonb('settings').default({}).notNull(),

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});
