/**
 * TenantsController — HTTP layer for tenant management.
 *
 * Wraps `TenantsService` calls with Zod validation, error handling,
 * and standardised JSON response formatting. Every method catches
 * both `AppError` and unexpected errors so the error middleware
 * can always return a consistent shape.
 *
 * For routes that operate on existing tenants (GET /:id, PATCH /:id,
 * DELETE /:id, GET /stats/:id), the controller passes `req.db`
 * (set by `withTenantContext`) to the service layer to ensure
 * RLS-scoped queries.
 */

import { Request, Response, NextFunction } from 'express';
import { TenantsService } from './service';
import { getRequestDb } from '../../core/http/withTenantContext';
import {
  createTenantSchema,
  updateTenantSchema,
  getTenantsQuerySchema,
} from './validation';
import { AppError } from '../../core/errors/AppError';
import { db as globalDb } from '../../config/database';

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Standard success envelope.
 * Keeps all API responses in a uniform shape.
 */
function success(res: Response, data: unknown, statusCode = 200): void {
  res.status(statusCode).json({ success: true, data });
}

// ─── Controller ──────────────────────────────────────────────────────────────

export class TenantsController {
  /**
   * POST /
   * Create a new tenant.
   *
   * Any authenticated user may create a tenant. The creating user
   * is automatically set as the tenant owner by the service layer.
   *
   * NOTE: This route intentionally uses the GLOBAL `db` because
   * no tenant context exists yet at creation time.  The service
   * layer handles RLS bypass for this bootstrap scenario.
   */
  public static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createTenantSchema.safeParse(req.body);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Validation failed', details);
      }

      const userId = req.user!.id;
      const tenant = await TenantsService.create(globalDb, parsed.data, userId);

      success(res, tenant, 201);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /
   * List tenants with optional filtering and pagination.
   *
   * Query params: page, limit, search, plan, isActive
   *
   * Now uses `withTenantContext` so results are scoped to the
   * caller's own tenant via RLS.  Uses `getRequestDb(req)` to
   * get the request-scoped Drizzle instance.
   */
  public static async findAll(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = getTenantsQuerySchema.safeParse(req.query);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Invalid query parameters', details);
      }

      const requestDb = await getRequestDb(req);
      const result = await TenantsService.findAll(requestDb, parsed.data);

      success(res, result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /stats/:id
   * Retrieve aggregate statistics for a tenant.
   *
   * Restricted to owners and admins.
   * Uses `req.db` for RLS-scoped queries.
   */
  public static async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const requestDb = await getRequestDb(req);
      const stats = await TenantsService.getStats(requestDb, id);

      success(res, stats);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /:id
   * Retrieve a single tenant by its ID.
   *
   * Uses `req.db` for RLS-scoped queries.
   */
  public static async findById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const requestDb = await getRequestDb(req);
      const tenant = await TenantsService.findById(requestDb, id);

      success(res, tenant);
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /:id
   * Update tenant fields (partial update).
   *
   * Restricted to owners and admins.
   * Uses `req.db` for RLS-scoped queries.
   */
  public static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = updateTenantSchema.safeParse(req.body);

      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({
          field: String(issue.path[0]),
          message: issue.message,
        }));
        throw AppError.badRequest('Validation failed', details);
      }

      const { id } = req.params;
      const requestDb = await getRequestDb(req);
      const tenant = await TenantsService.update(requestDb, id, parsed.data);

      success(res, tenant);
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /:id
   * Soft-delete (deactivate) a tenant by setting `isActive = false`.
   *
   * Restricted to owners and admins.
   * Uses `req.db` for RLS-scoped queries.
   */
  public static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const requestDb = await getRequestDb(req);
      const tenant = await TenantsService.delete(requestDb, id);

      success(res, tenant);
    } catch (error) {
      next(error);
    }
  }
}
