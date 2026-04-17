/**
 * TenantsService — business logic layer for tenant management.
 *
 * Handles CRUD operations, slug generation/uniqueness validation,
 * and tenant statistics aggregation.
 *
 * IMPORTANT: This service accepts a `db` parameter (Drizzle instance)
 * from the controller layer.  For routes with `withTenantContext`,
 * the controller passes `req.db` (RLS-scoped).  For routes without
 * tenant context (create, list), the global `db` is passed.
 */

import { eq, and, desc, asc, sql, ilike, or } from 'drizzle-orm';
import { tenants, users, tasks } from '../../db/schema';
import { AppError } from '../../core/errors/AppError';
import { generateSlug, isSlugValid } from '../../core/utils/slug';
import type { CreateTenantInput, UpdateTenantInput, GetTenantsQuery } from './validation';

// ─── Types ───────────────────────────────────────────────────────────────────

/** Any Drizzle database instance (global or request-scoped). */
type DbClient = typeof import('../../config/database')['db'];

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Escape LIKE wildcard characters (\, %, and _) in user input.
 *
 * Backslashes must be escaped first so that subsequent escapes
 * of % and _ are not themselves re-interpreted by PostgreSQL.
 */
function escapeLikePattern(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

// ─── Service ─────────────────────────────────────────────────────────────────

export class TenantsService {
  /**
   * Create a new tenant and set the creating user as its owner.
   *
   * - Auto-generates a slug from the name if none is provided.
   * - Validates slug format and uniqueness.
   * - Sets `isActive = true` and the default plan settings.
   * - Updates the creating user's tenantId and role to `'owner'`.
   *
   * @param db - Drizzle instance (global `db` since no tenant context exists yet).
   */
  public static async create(db: DbClient, data: CreateTenantInput, userId: string) {
    // Resolve the slug — generate from name if not provided
    const slug = data.slug
      ? data.slug
      : generateSlug(data.name);

    if (!isSlugValid(slug)) {
      throw AppError.badRequest(
        'Invalid slug format. Use lowercase letters, numbers, and hyphens only.',
        [{ field: 'slug', message: 'Slug contains invalid characters.' }],
      );
    }

    // Check slug uniqueness
    const existing = await db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);

    if (existing.length > 0) {
      throw AppError.conflict(
        `A tenant with slug "${slug}" already exists.`,
        [{ field: 'slug', message: 'This slug is already in use.' }],
      );
    }

    // Determine max users based on plan
    const maxUsersByPlan: Record<string, number> = {
      free: 5,
      pro: 50,
      enterprise: 500,
    };

    // Create the tenant within a transaction
    const [created] = await db.transaction(async (tx) => {
      const [tenant] = await tx
        .insert(tenants)
        .values({
          name: data.name,
          slug,
          description: data.description ?? null,
          domain: data.domain ?? null,
          plan: data.plan,
          isActive: true,
          maxUsers: maxUsersByPlan[data.plan] ?? 5,
        })
        .returning();

      // Set the creating user as the tenant owner
      await tx
        .update(users)
        .set({
          tenantId: tenant.id,
          role: 'owner',
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));

      return [tenant];
    });

    return created;
  }

  /**
   * Retrieve a single tenant by its primary key.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the tenant does not exist.
   */
  public static async findById(db: DbClient, id: string) {
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.id, id))
      .limit(1);

    if (!tenant) {
      throw AppError.notFound(`Tenant with ID "${id}" not found.`);
    }

    return tenant;
  }

  /**
   * Retrieve a single tenant by its slug.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if no tenant matches the slug.
   */
  public static async findBySlug(db: DbClient, slug: string) {
    const [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.slug, slug))
      .limit(1);

    if (!tenant) {
      throw AppError.notFound(`Tenant with slug "${slug}" not found.`);
    }

    return tenant;
  }

  /**
   * List tenants with optional filtering, searching, and pagination.
   *
   * Returns a paginated result containing the data array and metadata.
   *
   * @param db - Drizzle instance (global `db` for cross-tenant listing).
   */
  public static async findAll(db: DbClient, query: GetTenantsQuery) {
    const { page, limit, search, plan, isActive } = query;
    const offset = (page - 1) * limit;

    // Build dynamic filter conditions
    const conditions = [];

    if (search) {
      const safeSearch = escapeLikePattern(search);
      conditions.push(
        or(
          ilike(tenants.name, `%${safeSearch}%`),
          ilike(tenants.description, `%${safeSearch}%`),
        ),
      );
    }

    if (plan) {
      conditions.push(eq(tenants.plan, plan));
    }

    if (isActive !== undefined) {
      conditions.push(eq(tenants.isActive, isActive));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // Fetch data and total count in parallel
    const [data, countResult] = await Promise.all([
      db
        .select()
        .from(tenants)
        .where(whereClause)
        .orderBy(desc(tenants.createdAt))
        .limit(limit)
        .offset(offset),

      db
        .select({ total: sql<number>`count(*)::int` })
        .from(tenants)
        .where(whereClause),
    ]);

    const total = countResult[0]?.total ?? 0;

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page < Math.ceil(total / limit),
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * Update tenant fields.
   *
   * If the slug is being changed, its uniqueness is validated before
   * the update is applied.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the tenant does not exist.
   */
  public static async update(db: DbClient, id: string, data: UpdateTenantInput) {
    // Verify the tenant exists
    const existing = await this.findById(db, id);

    // If slug is being changed, validate uniqueness
    if (data.slug && data.slug !== existing.slug) {
      if (!isSlugValid(data.slug)) {
        throw AppError.badRequest(
          'Invalid slug format. Use lowercase letters, numbers, and hyphens only.',
          [{ field: 'slug', message: 'Slug contains invalid characters.' }],
        );
      }

      const conflict = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.slug, data.slug))
        .limit(1);

      if (conflict.length > 0) {
        throw AppError.conflict(
          `A tenant with slug "${data.slug}" already exists.`,
          [{ field: 'slug', message: 'This slug is already in use.' }],
        );
      }
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (data.name !== undefined) updateData.name = data.name;
    if (data.slug !== undefined) updateData.slug = data.slug;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.domain !== undefined) updateData.domain = data.domain;
    if (data.plan !== undefined) {
      updateData.plan = data.plan;

      const maxUsersByPlan: Record<string, number> = {
        free: 5,
        pro: 50,
        enterprise: 500,
      };
      updateData.maxUsers = maxUsersByPlan[data.plan] ?? 5;
    }

    const [updated] = await db
      .update(tenants)
      .set(updateData)
      .where(eq(tenants.id, id))
      .returning();

    return updated;
  }

  /**
   * Soft-delete a tenant by setting `isActive` to `false`.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the tenant does not exist.
   */
  public static async delete(db: DbClient, id: string) {
    await this.findById(db, id);

    const [deactivated] = await db
      .update(tenants)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(tenants.id, id))
      .returning();

    return deactivated;
  }

  /**
   * Retrieve aggregate statistics for a tenant.
   *
   * Returns user count, task count, and a breakdown of tasks by status.
   *
   * @param db - Drizzle instance (pass `req.db` for RLS scoping).
   * @throws AppError (404) if the tenant does not exist.
   */
  public static async getStats(db: DbClient, id: string) {
    const tenant = await this.findById(db, id);

    // Count users and tasks in parallel
    const [userCountResult, taskCountResult] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(and(eq(users.tenantId, id), eq(users.isActive, true))),

      db
        .select({ count: sql<number>`count(*)::int` })
        .from(tasks)
        .where(eq(tasks.tenantId, id)),
    ]);

    const userCount = userCountResult[0]?.count ?? 0;
    const taskCount = taskCountResult[0]?.count ?? 0;

    return {
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: tenant.plan,
        isActive: tenant.isActive,
      },
      userCount,
      taskCount,
      planLimits: {
        maxUsers: tenant.maxUsers,
        usersRemaining: Math.max(0, tenant.maxUsers - userCount),
      },
    };
  }
}
