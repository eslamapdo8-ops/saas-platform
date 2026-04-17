/**
 * TasksController — HTTP layer for task management.
 *
 * Wraps `TasksService` calls with Zod validation, error handling,
 * and standardised JSON response formatting.
 *
 * IMPORTANT: This controller passes `req.db` (the request-scoped
 * Drizzle instance set by `withTenantContext`) to service methods.
 * This ensures all database queries are RLS-scoped to the
 * authenticated user's tenant.
 */

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { TasksService } from './service';
import { getRequestDb } from '../../core/http/withTenantContext';
import {
  createTaskSchema,
  updateTaskSchema,
  getTasksQuerySchema,
} from './validation';
import { AppError } from '../../core/errors/AppError';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Standard success envelope.
 * Keeps all API responses in a uniform shape.
 */
function success(res: Response, data: unknown, statusCode = 200): void {
  res.status(statusCode).json({ success: true, data });
}

// ─── Controller ──────────────────────────────────────────────────────────────

export class TasksController {
  /**
   * POST /
   * Create a new task within the authenticated user's tenant.
   */
  public static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createTaskSchema.safeParse(req.body);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Validation failed', details);
      }

      const userId = req.user!.id;
      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const task = await TasksService.create(db, parsed.data, userId, tenantId);

      success(res, task, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /
   * List tasks with pagination, filtering, and sorting.
   *
   * All tasks are automatically scoped to the authenticated user's tenant
   * via RLS through the request-scoped `req.db`.
   */
  public static async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = getTasksQuerySchema.safeParse(req.query);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Invalid query parameters', details);
      }

      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const result = await TasksService.findAll(db, parsed.data, tenantId);

      success(res, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /:id
   * Retrieve a single task by ID.
   *
   * The task must belong to the authenticated user's tenant (enforced by RLS).
   */
  public static async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const task = await TasksService.findById(db, id, tenantId);

      success(res, task);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /:id
   * Update task fields (partial update).
   *
   * The task must belong to the authenticated user's tenant (enforced by RLS).
   */
  public static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = updateTaskSchema.safeParse(req.body);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Validation failed', details);
      }

      const { id } = req.params;
      const userId = req.user!.id;
      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const task = await TasksService.update(db, id, parsed.data, userId, tenantId);

      success(res, task);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /:id/assign
   * Assign a task to a user.
   *
   * Both the task and the assignee must belong to the same tenant.
   */
  public static async assign(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { assigneeId } = req.body;

      // Validate assigneeId as UUID
      const uuidResult = z.string().uuid('Assignee ID must be a valid UUID').safeParse(assigneeId);
      if (!uuidResult.success) {
        throw AppError.badRequest(
          'Invalid assigneeId format.',
          [{ field: 'assigneeId', message: 'Assignee ID must be a valid UUID.' }],
        );
      }

      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const task = await TasksService.assignTask(db, id, assigneeId, tenantId);

      success(res, task);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /:id
   * Hard-delete a task.
   *
   * The task must belong to the authenticated user's tenant (enforced by RLS).
   */
  public static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const userId = req.user!.id;
      const tenantId = req.user!.tenantId;
      const db = await getRequestDb(req);
      const result = await TasksService.delete(db, id, userId, tenantId);

      success(res, result);
    } catch (error) {
      next(error);
    }
  }
}
