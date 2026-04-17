import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './users';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),

    /** One of `todo`, `in_progress`, `done`, `archived`. */
    status: varchar('status', { length: 50 }).default('todo').notNull(),

    /** One of `low`, `medium`, `high`, `urgent`. */
    priority: varchar('priority', { length: 50 }).default('medium').notNull(),

    dueDate: timestamp('due_date', { withTimezone: true }),

    assigneeId: uuid('assignee_id').references(() => users.id, {
      onDelete: 'set null',
    }),

    /**
     * Denormalised tenant ID — stored directly on the row so that RLS
     * policies can filter efficiently without joining to the users table.
     */
    tenantId: uuid('tenant_id').notNull(),

    createdBy: uuid('created_by')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantIdIdx: index('tasks_tenant_id_idx').on(table.tenantId),
    assigneeIdIdx: index('tasks_assignee_id_idx').on(table.assigneeId),
  })
);
