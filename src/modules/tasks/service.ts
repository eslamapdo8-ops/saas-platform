/**
 * TasksService — business logic layer for task management.
 *
 * Provides CRUD operations scoped to a specific tenant. Ownership
 * checks ensure users can only modify tasks within their own tenant.
 *
 * IMPORTANT: This service accepts a `db` parameter (Drizzle instance)
 * from the controller layer.  The controller should pass `req.db`
 * (set by `withTenantContext`) to ensure RLS-scoped queries.
 * For non-request contexts, the global `db` can be passed.
 */

import { eq, and } from 'drizzle-orm';
import { users } from '../../db/schema';
import { AppError } from '../../core/errors/AppError';
import { TaskRepository, type TaskWithAssignee } from './repository';
import type { CreateTaskInput, UpdateTaskInput, GetTasksQuery } from './validation';

// ─── Types ───────────────────────────────────────────────────────────────────

/** Any Drizzle database instance (global or request-scoped). */
type DbClient = typeof import('../../config/database')['db'];

// ─── Service ─────────────────────────────────────────────────────────────────

export class TasksService {
  /**
   * Create a new task within the authenticated user's tenant.
   *
   * - Parses the dueDate string into a Date if provided.
   * - Validates that the assignee (if specified) belongs to the same tenant.
   * - Sets `createdBy` to the authenticated user's ID.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   */
  public static async create(db: DbClient, data: CreateTaskInput, userId: string, tenantId: string) {
    // If an assignee is specified, verify they belong to the same tenant
    if (data.assigneeId) {
      const [assignee] = await db
        .select({ id: users.id, tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, data.assigneeId))
        .limit(1);

      if (!assignee) {
        throw AppError.badRequest(
          'Assignee not found.',
          [{ field: 'assigneeId', message: 'No user exists with the provided assignee ID.' }],
        );
      }

      if (assignee.tenantId !== tenantId) {
        throw AppError.badRequest(
          'Assignee must belong to the same tenant.',
          [{ field: 'assigneeId', message: 'Cannot assign a task to a user from a different tenant.' }],
        );
      }
    }

    const task = await TaskRepository.create(db, {
      title: data.title,
      description: data.description ?? null,
      status: data.status,
      priority: data.priority,
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      assigneeId: data.assigneeId ?? null,
      tenantId,
      createdBy: userId,
    });

    // Return the task with assignee information
    return TaskRepository.findById(db, task.id);
  }

  /**
   * Retrieve a single task by ID, scoped to the specified tenant.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the task does not exist or belongs to another tenant.
   */
  public static async findById(db: DbClient, id: string, tenantId: string): Promise<TaskWithAssignee> {
    const task = await TaskRepository.findById(db, id);

    if (!task) {
      throw AppError.notFound(`Task with ID "${id}" not found.`);
    }

    if (task.tenantId !== tenantId) {
      throw AppError.notFound(`Task with ID "${id}" not found.`);
    }

    return task;
  }

  /**
   * List tasks for a tenant with pagination, filtering, sorting, and search.
   *
   * All results are automatically scoped to the provided `tenantId`.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   */
  public static async findAll(db: DbClient, query: GetTasksQuery, tenantId: string) {
    return TaskRepository.findAll(db, query, tenantId);
  }

  /**
   * Update a task's fields.
   *
   * - Verifies the task exists and belongs to the requesting tenant.
   * - If the assignee is being changed, validates the new assignee exists
   *   in the same tenant.
   * - Returns the updated task with assignee information.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the task does not exist or belongs to another tenant.
   */
  public static async update(
    db: DbClient,
    id: string,
    data: UpdateTaskInput,
    userId: string,
    tenantId: string,
  ): Promise<TaskWithAssignee> {
    // Verify ownership (task belongs to this tenant)
    const existing = await this.findById(db, id, tenantId);

    // If assignee is being changed, validate the new assignee
    if (data.assigneeId !== undefined && data.assigneeId !== null) {
      const [assignee] = await db
        .select({ id: users.id, tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, data.assigneeId))
        .limit(1);

      if (!assignee) {
        throw AppError.badRequest(
          'Assignee not found.',
          [{ field: 'assigneeId', message: 'No user exists with the provided assignee ID.' }],
        );
      }

      if (assignee.tenantId !== tenantId) {
        throw AppError.badRequest(
          'Assignee must belong to the same tenant.',
          [{ field: 'assigneeId', message: 'Cannot assign a task to a user from a different tenant.' }],
        );
      }
    }

    // Parse dueDate if provided
    const updateData: Partial<UpdateTaskInput> = { ...data };
    if (data.dueDate !== undefined) {
      updateData.dueDate = data.dueDate;
    }

    const updated = await TaskRepository.update(db, id, updateData);

    if (!updated) {
      throw AppError.notFound(`Task with ID "${id}" not found.`);
    }

    return TaskRepository.findById(db, id) as Promise<TaskWithAssignee>;
  }

  /**
   * Hard-delete a task.
   *
   * Verifies the task exists and belongs to the requesting tenant
   * before performing the deletion.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the task does not exist or belongs to another tenant.
   */
  public static async delete(db: DbClient, id: string, userId: string, tenantId: string) {
    // Verify ownership (task belongs to this tenant)
    await this.findById(db, id, tenantId);

    const deleted = await TaskRepository.delete(db, id);

    if (!deleted) {
      throw AppError.notFound(`Task with ID "${id}" not found.`);
    }

    return { message: 'Task deleted successfully.' };
  }

  /**
   * Assign a task to a specific user.
   *
   * Verifies that both the task and the assignee belong to the same tenant.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the task does not exist or belongs to another tenant.
   * @throws AppError (400) if the assignee does not exist or belongs to a different tenant.
   */
  public static async assignTask(
    db: DbClient,
    id: string,
    assigneeId: string,
    tenantId: string,
  ): Promise<TaskWithAssignee> {
    // Verify the task exists and belongs to this tenant
    await this.findById(db, id, tenantId);

    // Verify the assignee exists and belongs to this tenant
    const [assignee] = await db
      .select({ id: users.id, tenantId: users.tenantId })
      .from(users)
      .where(eq(users.id, assigneeId))
      .limit(1);

    if (!assignee) {
      throw AppError.badRequest(
        'Assignee not found.',
        [{ field: 'assigneeId', message: 'No user exists with the provided assignee ID.' }],
      );
    }

    if (assignee.tenantId !== tenantId) {
      throw AppError.badRequest(
        'Assignee must belong to the same tenant.',
        [{ field: 'assigneeId', message: 'Cannot assign a task to a user from a different tenant.' }],
      );
    }

    const updated = await TaskRepository.update(db, id, { assigneeId });

    if (!updated) {
      throw AppError.notFound(`Task with ID "${id}" not found.`);
    }

    return TaskRepository.findById(db, id) as Promise<TaskWithAssignee>;
  }
}
