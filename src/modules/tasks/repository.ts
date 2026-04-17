/**
 * TaskRepository — data-access layer for task operations.
 *
 * Encapsulates all direct database interactions for the tasks table
 * using Drizzle ORM, including joins for fetching assignee information.
 *
 * IMPORTANT: This repository accepts a `db` parameter (the Drizzle
 * instance) instead of importing the global `db`.  When called from
 * a request handler, pass `req.db` (set by `withTenantContext`) to
 * ensure queries are scoped by PostgreSQL RLS.  For non-request
 * contexts (e.g. bootstrapping, migrations), pass the global `db`.
 */

import { eq, and, desc, asc, sql, ilike, or, inArray } from 'drizzle-orm';
import { tasks, users } from '../../db/schema';
import type { GetTasksQuery, CreateTaskInput, UpdateTaskInput } from './validation';

// ─── Types ───────────────────────────────────────────────────────────────────

/** Any Drizzle database instance (global or request-scoped). */
type DbClient = typeof import('../../config/database')['db'];

/** Shape of a task record with assignee information attached. */
export interface TaskWithAssignee {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  dueDate: Date | null;
  assigneeId: string | null;
  tenantId: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  // Joined assignee fields
  assignee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    avatarUrl: string | null;
  } | null;
}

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

// ─── Repository ──────────────────────────────────────────────────────────────

export class TaskRepository {
  /**
   * Insert a new task record into the database.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   * @returns The newly created task row.
   */
  public static async create(db: DbClient, data: {
    title: string;
    description?: string | null;
    status: string;
    priority: string;
    dueDate?: Date | null;
    assigneeId?: string | null;
    tenantId: string;
    createdBy: string;
  }) {
    const [task] = await db
      .insert(tasks)
      .values({
        title: data.title,
        description: data.description ?? null,
        status: data.status,
        priority: data.priority,
        dueDate: data.dueDate ?? null,
        assigneeId: data.assigneeId ?? null,
        tenantId: data.tenantId,
        createdBy: data.createdBy,
      })
      .returning();

    return task;
  }

  /**
   * Retrieve a single task by its ID, including the assignee's profile.
   *
   * Uses a left join so tasks without an assignee still return results.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   * @throws Does not throw — returns `null` when the task is not found.
   *    The service layer is responsible for throwing 404 errors.
   */
  public static async findById(db: DbClient, id: string): Promise<TaskWithAssignee | null> {
    const result = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        description: tasks.description,
        status: tasks.status,
        priority: tasks.priority,
        dueDate: tasks.dueDate,
        assigneeId: tasks.assigneeId,
        tenantId: tasks.tenantId,
        createdBy: tasks.createdBy,
        createdAt: tasks.createdAt,
        updatedAt: tasks.updatedAt,
        assignee: {
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(tasks)
      .leftJoin(users, eq(tasks.assigneeId, users.id))
      .where(eq(tasks.id, id))
      .limit(1);

    if (result.length === 0) return null;

    const row = result[0];

    // Flatten the assignee — set to null if no assignee was joined
    return {
      ...row,
      assignee: row.assignee?.id ? row.assignee : null,
    };
  }

  /**
   * List tasks with pagination, filtering, sorting, and full-text-like search.
   *
   * Supports filtering by `status`, `priority`, and `assigneeId`.
   * Search looks for matches in the task title and description.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   * @returns Paginated result containing data array and metadata.
   */
  public static async findAll(
    db: DbClient,
    query: GetTasksQuery,
    tenantId: string,
  ) {
    const { page, limit, status, priority, assigneeId, search, sortBy, sortOrder } = query;
    const offset = (page - 1) * limit;

    // Build filter conditions
    const conditions = [eq(tasks.tenantId, tenantId)];

    if (status) {
      conditions.push(eq(tasks.status, status));
    }

    if (priority) {
      conditions.push(eq(tasks.priority, priority));
    }

    if (assigneeId) {
      conditions.push(eq(tasks.assigneeId, assigneeId));
    }

    if (search) {
      const safeSearch = escapeLikePattern(search);
      conditions.push(
        or(
          ilike(tasks.title, `%${safeSearch}%`),
          ilike(tasks.description, `%${safeSearch}%`),
        )!,
      );
    }

    const whereClause = and(...conditions);

    // Determine the sort column and direction using explicit allowlist
    const SORT_COLUMNS: Record<string, any> = {
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      createdAt: tasks.createdAt,
      updatedAt: tasks.updatedAt,
    };
    const sortColumn = SORT_COLUMNS[sortBy];
    if (!sortColumn) {
      throw new Error(`Invalid sort field: ${sortBy}`);
    }
    const orderFn = sortOrder === 'asc' ? asc : desc;

    // Fetch data and total count in parallel
    const [rows, countResult] = await Promise.all([
      db
        .select({
          id: tasks.id,
          title: tasks.title,
          description: tasks.description,
          status: tasks.status,
          priority: tasks.priority,
          dueDate: tasks.dueDate,
          assigneeId: tasks.assigneeId,
          tenantId: tasks.tenantId,
          createdBy: tasks.createdBy,
          createdAt: tasks.createdAt,
          updatedAt: tasks.updatedAt,
          assignee: {
            id: users.id,
            firstName: users.firstName,
            lastName: users.lastName,
            email: users.email,
            avatarUrl: users.avatarUrl,
          },
        })
        .from(tasks)
        .leftJoin(users, eq(tasks.assigneeId, users.id))
        .where(whereClause)
        .orderBy(orderFn(sortColumn))
        .limit(limit)
        .offset(offset),

      db
        .select({ total: sql<number>`count(*)::int` })
        .from(tasks)
        .where(whereClause),
    ]);

    const total = countResult[0]?.total ?? 0;

    // Flatten assignee data
    const data: TaskWithAssignee[] = rows.map((row) => ({
      ...row,
      assignee: row.assignee?.id ? row.assignee : null,
    }));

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
   * Update task fields by ID.
   *
   * Only the fields present in the `data` object are modified.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   * @returns The updated task row, or `null` if the task was not found.
   */
  public static async update(db: DbClient, id: string, data: Partial<UpdateTaskInput>) {
    const updateData: Record<string, unknown> = { updatedAt: new Date() };

    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.dueDate !== undefined) updateData.dueDate = data.dueDate;
    if (data.assigneeId !== undefined) updateData.assigneeId = data.assigneeId;

    const [updated] = await db
      .update(tasks)
      .set(updateData)
      .where(eq(tasks.id, id))
      .returning();

    return updated ?? null;
  }

  /**
   * Hard-delete a task by its ID.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   * @returns `true` if a task was deleted, `false` otherwise.
   */
  public static async delete(db: DbClient, id: string): Promise<boolean> {
    const result = await db
      .delete(tasks)
      .where(eq(tasks.id, id))
      .returning({ id: tasks.id });

    return result.length > 0;
  }

  /**
   * Count all tasks belonging to a given tenant.
   *
   * Used by the tenants stats endpoint for aggregate reporting.
   *
   * @param db - Drizzle instance (use `req.db` for RLS-scoped queries).
   */
  public static async countByTenant(db: DbClient, tenantId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasks)
      .where(eq(tasks.tenantId, tenantId));

    return result[0]?.count ?? 0;
  }
}
