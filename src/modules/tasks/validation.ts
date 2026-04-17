/**
 * Validation schemas for the Tasks module.
 *
 * Defines input contracts for creating, updating, and querying tasks.
 */

import { z } from 'zod';

// ─── Constants ───────────────────────────────────────────────────────────────

/** Allowed task status values. */
export const TASK_STATUSES = ['todo', 'in_progress', 'done', 'archived'] as const;

/** Allowed task priority values. */
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

/** Fields that can be used to sort the tasks listing. */
export const TASK_SORT_FIELDS = ['title', 'status', 'priority', 'dueDate', 'createdAt', 'updatedAt'] as const;

/** Types for status and priority. */
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

// ─── Schemas ─────────────────────────────────────────────────────────────────

/**
 * Schema for validating task creation requests.
 *
 * - `title` is required (1–255 characters).
 * - `status` defaults to `'todo'`.
 * - `priority` defaults to `'medium'`.
 * - `dueDate` accepts an ISO date string.
 * - `assigneeId` must be a valid UUID if provided.
 */
export const createTaskSchema = z.object({
  title: z
    .string()
    .min(1, 'Task title is required')
    .max(255, 'Task title must not exceed 255 characters'),
  description: z.string().max(5000, 'Description must not exceed 5000 characters').optional(),
  status: z
    .enum(TASK_STATUSES, {
      errorMap: () => ({ message: `Status must be one of: ${TASK_STATUSES.join(', ')}` }),
    })
    .default('todo'),
  priority: z
    .enum(TASK_PRIORITIES, {
      errorMap: () => ({ message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}` }),
    })
    .default('medium'),
  dueDate: z
    .string()
    .datetime({ message: 'dueDate must be a valid ISO 8601 date string' })
    .optional(),
  assigneeId: z
    .string()
    .uuid('Assignee ID must be a valid UUID')
    .optional(),
});

/** Type inferred from the create task schema (includes defaults). */
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

/**
 * Schema for validating task update requests.
 *
 * All fields are optional to support partial updates.
 */
export const updateTaskSchema = z.object({
  title: z
    .string()
    .min(1, 'Task title must be at least 1 character')
    .max(255, 'Task title must not exceed 255 characters')
    .optional(),
  description: z.string().max(5000, 'Description must not exceed 5000 characters').optional().nullable(),
  status: z
    .enum(TASK_STATUSES, {
      errorMap: () => ({ message: `Status must be one of: ${TASK_STATUSES.join(', ')}` }),
    })
    .optional(),
  priority: z
    .enum(TASK_PRIORITIES, {
      errorMap: () => ({ message: `Priority must be one of: ${TASK_PRIORITIES.join(', ')}` }),
    })
    .optional(),
  dueDate: z
    .string()
    .datetime({ message: 'dueDate must be a valid ISO 8601 date string' })
    .optional()
    .nullable(),
  assigneeId: z
    .string()
    .uuid('Assignee ID must be a valid UUID')
    .optional()
    .nullable(),
});

/** Type inferred from the update task schema. */
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

/**
 * Schema for validating query parameters on the tasks listing endpoint.
 *
 * - `page` defaults to 1.
 * - `limit` defaults to 20 and is capped at 100.
 * - `sortBy` and `sortOrder` control result ordering.
 * - `status`, `priority`, `assigneeId`, and `search` act as filters.
 */
export const getTasksQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: z.string().uuid('Assignee ID must be a valid UUID').optional(),
  search: z.string().max(200, 'Search query must not exceed 200 characters').optional(),
  sortBy: z.enum(TASK_SORT_FIELDS).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

/** Type inferred from the query schema. */
export type GetTasksQuery = z.infer<typeof getTasksQuerySchema>;
