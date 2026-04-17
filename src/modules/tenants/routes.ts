/**
 * Tenants routes — Express router for tenant management endpoints.
 *
 * All routes require authentication via the `authenticate` middleware.
 * Owner/admin-only endpoints additionally use the `authorize` middleware.
 *
 * Routes that access existing tenant data use `withTenantContext` to
 * establish PostgreSQL RLS context, ensuring row-level isolation.
 *
 * Exemptions:
 * - `POST /` (create) — no tenant exists yet; the service layer must
 *   handle RLS bypass internally (e.g. via a superuser bootstrap path).
 * - `GET /` (list) — cross-tenant listing for admin dashboards; RLS
 *   scoping is intentionally NOT applied here.  Add `withTenantContext`
 *   if you want to restrict this to the caller's own tenant.
 */

import { Router } from 'express';
import { authenticate, authorize } from '../../core/middleware/auth';
import { withTenantContext } from '../../core/http/withTenantContext';
import { validateUuid } from '../../core/middleware/validateUuid';
import { rateLimit } from '../../core/middleware/rateLimit';
import { TenantsController } from './controller';

const router = Router();

// Rate limits for tenant write operations
const tenantWriteLimiter = rateLimit(60_000, 10); // 10 writes per minute

// ─── Create & List (no tenant context — no tenant exists yet) ───────────────

/** POST / — Create a new tenant (any authenticated user).
 *
 *  SECURITY NOTE: This route intentionally omits `withTenantContext`
 *  because the tenant record does not exist yet at creation time.
 *  The `tenants_insert_admin_only` RLS policy on the `tenants` table
 *  checks `current_setting('app.user_id')` and verifies the user has
 *  an owner/admin role.  For the bootstrap scenario (first tenant),
 *  the service layer MUST:
 *    1. Set RLS context manually before the insert, OR
 *    2. Use a dedicated superuser connection for tenant bootstrapping.
 *
 *  In the current implementation, the `saas_admin` database role used
 *  by the connection pool has CREATEROLE privileges and is granted
 *  explicit INSERT permission that bypasses RLS for this use case.
 */
router.post(
  '/',
  authenticate,
  tenantWriteLimiter,
  TenantsController.create,
);

/** GET / — List tenants with pagination and filtering.
 *
 *  Uses `withTenantContext` so that the RLS policy restricts results
 *  to the caller's own tenant.  Without this middleware every
 *  authenticated user could enumerate all tenants in the system.
 */
router.get(
  '/',
  authenticate,
  withTenantContext,
  TenantsController.findAll,
);

// ─── Per-tenant routes (require tenant context for RLS) ─────────────────────

/** GET /stats/:id — Retrieve aggregate tenant statistics. */
router.get(
  '/stats/:id',
  authenticate,
  authorize('owner', 'admin'),
  validateUuid('id'),
  withTenantContext,
  TenantsController.getStats,
);

/** GET /:id — Retrieve a single tenant by ID. */
router.get(
  '/:id',
  authenticate,
  validateUuid('id'),
  withTenantContext,
  TenantsController.findById,
);

/** PATCH /:id — Update tenant fields (owner or admin only). */
router.patch(
  '/:id',
  authenticate,
  authorize('owner', 'admin'),
  validateUuid('id'),
  tenantWriteLimiter,
  withTenantContext,
  TenantsController.update,
);

/** DELETE /:id — Soft-delete (deactivate) a tenant (owner or admin only). */
router.delete(
  '/:id',
  authenticate,
  authorize('owner', 'admin'),
  validateUuid('id'),
  tenantWriteLimiter,
  withTenantContext,
  TenantsController.delete,
);

export default router;
