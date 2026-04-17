/**
 * Tasks routes — Express router for task management endpoints.
 *
 * All routes require authentication and tenant context.
 * The `withTenantContext` middleware establishes PostgreSQL RLS
 * so that every database query is automatically scoped to the
 * authenticated user's tenant via a dedicated pool client.
 *
 * IMPORTANT: `withTenantContext` creates a request-scoped Drizzle
 * instance (`req.db`) that services and repositories MUST use
 * instead of the global `db` import to ensure RLS scoping.
 */

import { Router } from 'express';
import { authenticate } from '../../core/middleware/auth';
import { withTenantContext } from '../../core/http/withTenantContext';
import { validateUuid } from '../../core/middleware/validateUuid';
import { rateLimit } from '../../core/middleware/rateLimit';
import { TasksController } from './controller';

const router = Router();

// Rate limits for task write operations
const taskWriteLimiter = rateLimit(60_000, 30); // 30 writes per minute

// ─── All task routes require authentication and tenant context ──────────────
// `withTenantContext` must run after `authenticate` so that
// `req.user.tenantId` and `req.user.id` are available.
// It sets `req.db` (request-scoped Drizzle instance) that
// controllers pass down to services and repositories.
router.use(authenticate, withTenantContext);

// ─── Endpoints ───────────────────────────────────────────────────────────────

/** POST / — Create a new task. */
router.post('/', taskWriteLimiter, TasksController.create);

/** GET / — List tasks with pagination, filtering, and sorting. */
router.get('/', TasksController.findAll);

/** PATCH /:id/assign — Assign a task to a user. */
router.patch('/:id/assign', validateUuid('id'), taskWriteLimiter, TasksController.assign);

/** GET /:id — Retrieve a single task by ID. */
router.get('/:id', validateUuid('id'), TasksController.findById);

/** PATCH /:id — Update task fields. */
router.patch('/:id', validateUuid('id'), taskWriteLimiter, TasksController.update);

/** DELETE /:id — Delete a task. */
router.delete('/:id', validateUuid('id'), taskWriteLimiter, TasksController.delete);

export default router;
