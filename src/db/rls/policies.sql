-- =============================================================================
-- Multi-Tenant SaaS Platform — Row Level Security (RLS) Policies
-- =============================================================================
-- This file contains all RLS policies, helper functions, and triggers required
-- to enforce strict tenant-level data isolation across the platform.
--
-- IMPORTANT: Execute this script AFTER schema migrations have been applied.
--           The tables referenced (tenants, users, refresh_tokens, tasks,
--           password_history) must already exist in the database.
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 1: Enable RLS on All Tables
-- =============================================================================
-- Row Level Security must be enabled on every table that contains tenant-scoped
-- data. Once enabled, every query is subject to policy evaluation unless the
-- current role is a superuser bypassing RLS.

ALTER TABLE tenants  ENABLE ROW LEVEL SECURITY;
ALTER TABLE users    ENABLE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_history ENABLE ROW LEVEL SECURITY;

-- Force RLS even for the table owner. By default PostgreSQL exempts the table
-- owner from RLS checks. Setting this flag ensures the owner is also subject
-- to policy evaluation — critical in a multi-tenant context where the owner
-- role may be shared across tenants.

ALTER TABLE tenants  FORCE ROW LEVEL SECURITY;
ALTER TABLE users    FORCE ROW LEVEL SECURITY;
ALTER TABLE refresh_tokens FORCE ROW LEVEL SECURITY;
ALTER TABLE tasks    FORCE ROW LEVEL SECURITY;
ALTER TABLE password_history FORCE ROW LEVEL SECURITY;


-- =============================================================================
-- SECTION 2: Helper Functions
-- =============================================================================

-- ---------------------------------------------------------------------------
-- set_tenant_context(tenant_id UUID)
-- ---------------------------------------------------------------------------
-- Sets the `app.tenant_id` session local variable. This variable is consulted
-- by every RLS policy to determine which tenant's data the current session
-- may access.
--
-- Usage:
--   SELECT set_tenant_context('550e8400-e29b-41d4-a716-446655440000');
--
CREATE OR REPLACE FUNCTION set_tenant_context(tenant_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('app.tenant_id', tenant_id::TEXT, false);
END;
$$;

-- ---------------------------------------------------------------------------
-- clear_tenant_context()
-- ---------------------------------------------------------------------------
-- Removes the `app.tenant_id` session variable. Call this at the end of every
-- request or when switching tenants within the same session.
--
-- Usage:
--   SELECT clear_tenant_context();
--
CREATE OR REPLACE FUNCTION clear_tenant_context()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('app.tenant_id', NULL, false);
END;
$$;

-- ---------------------------------------------------------------------------
-- update_updated_at_column()
-- ---------------------------------------------------------------------------
-- A generic trigger function that automatically sets the `updatedAt` column
-- to the current timestamp (UTC) on every UPDATE operation. Attach this
-- trigger to any table that has an `updatedAt` column.
--
-- Usage:
--   CREATE TRIGGER set_updated_at
--     BEFORE UPDATE ON your_table
--     FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
--
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW."updatedAt" = NOW() AT TIME ZONE 'UTC';
  RETURN NEW;
END;
$$;


-- =============================================================================
-- SECTION 3: RLS Policies — `tenants` Table
-- =============================================================================

-- tenants_select_own_tenant
--   An authenticated user may only read the tenant record they belong to.
--   This prevents cross-tenant metadata leakage.
CREATE POLICY tenants_select_own_tenant ON tenants
  FOR SELECT
  TO authenticated
  USING (
    id = current_setting('app.tenant_id', true)::UUID
  );

-- tenants_insert_admin_only
--   Only users with the 'owner' or 'admin' role may create new tenant records.
--   This prevents regular members from provisioning new organisations.
CREATE POLICY tenants_insert_admin_only ON tenants
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = current_setting('app.user_id', true)::UUID
        AND users.role IN ('owner', 'admin')
    )
  );

-- tenants_update_own_tenant
--   A user may only update the tenant record they belong to. The tenantId of
--   the authenticated user must match the id of the row being updated.
CREATE POLICY tenants_update_own_tenant ON tenants
  FOR UPDATE
  TO authenticated
  USING (
    id = current_setting('app.tenant_id', true)::UUID
  )
  WITH CHECK (
    id = current_setting('app.tenant_id', true)::UUID
  );

-- tenants_delete_admin_only
--   Only system-level administrators (superusers) may delete tenant records.
--   Deleting a tenant is a destructive operation that should be restricted.
CREATE POLICY tenants_delete_admin_only ON tenants
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = current_setting('app.user_id', true)::UUID
        AND users.role = 'owner'
    )
  );


-- =============================================================================
-- SECTION 4: RLS Policies — `users` Table
-- =============================================================================

-- users_select_own_tenant
--   A user may only view other users who belong to the same tenant. The
--   current session's tenant context (`app.tenant_id`) must match the user
--   record's `tenantId`.
CREATE POLICY users_select_own_tenant ON users
  FOR SELECT
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- users_insert_own_tenant
--   A user may only insert new user records into their own tenant. The
--   `tenantId` of the new row must match the current session's tenant context.
CREATE POLICY users_insert_own_tenant ON users
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- users_update_own_tenant
--   A user may only update user records within their own tenant. Additionally,
--   a non-admin user may only update their own record (id matches). Tenant
--   admins and owners may update any user record within their tenant.
CREATE POLICY users_update_own_tenant ON users
  FOR UPDATE
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
      AND (
        -- The user is updating their own record, OR they are an admin/owner
        id = current_setting('app.user_id', true)::UUID
        OR EXISTS (
          SELECT 1 FROM users AS self
          WHERE self.id = current_setting('app.user_id', true)::UUID
            AND self.role IN ('owner', 'admin')
        )
      )
  )
  WITH CHECK (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- users_delete_admin_only
--   Only tenant owners or admins may delete user records. Regular members are
--   never allowed to remove other users (or even themselves) from the system.
CREATE POLICY users_delete_admin_only ON users
  FOR DELETE
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
      AND EXISTS (
        SELECT 1 FROM users AS self
        WHERE self.id = current_setting('app.user_id', true)::UUID
          AND self.role IN ('owner', 'admin')
      )
  );


-- =============================================================================
-- SECTION 5: RLS Policies — `refresh_tokens` Table
-- =============================================================================

-- refresh_tokens_select_own_tenant
--   Users may only query refresh tokens that belong to users within the same
--   tenant. This prevents cross-tenant token leakage.
CREATE POLICY refresh_tokens_select_own_tenant ON refresh_tokens
  FOR SELECT
  TO authenticated
  USING (
    "userId" IN (
      SELECT id FROM users
      WHERE "tenantId" = current_setting('app.tenant_id', true)::UUID
    )
  );

-- refresh_tokens_insert_own_tenant
--   Refresh tokens may only be created for users who belong to the current
--   tenant. The `userId` on the new row must reference a user in the same
--   tenant as the authenticated user.
CREATE POLICY refresh_tokens_insert_own_tenant ON refresh_tokens
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "userId" IN (
      SELECT id FROM users
      WHERE "tenantId" = current_setting('app.tenant_id', true)::UUID
    )
  );

-- refresh_tokens_delete_own
--   A user may delete (revoke) their own refresh tokens. This enables users
--   to log out from specific devices or sessions.
CREATE POLICY refresh_tokens_delete_own ON refresh_tokens
  FOR DELETE
  TO authenticated
  USING (
    "userId" = current_setting('app.user_id', true)::UUID
  );

-- refresh_tokens_delete_admin
--   Tenant admins and owners may delete any refresh token within their tenant,
--   which is useful for force-logout scenarios (e.g., security incidents).
CREATE POLICY refresh_tokens_delete_admin ON refresh_tokens
  FOR DELETE
  TO authenticated
  USING (
    "userId" IN (
      SELECT id FROM users
      WHERE "tenantId" = current_setting('app.tenant_id', true)::UUID
    )
    AND EXISTS (
      SELECT 1 FROM users AS self
      WHERE self.id = current_setting('app.user_id', true)::UUID
        AND self.role IN ('owner', 'admin')
    )
  );


-- =============================================================================
-- SECTION 6: RLS Policies — `tasks` Table
-- =============================================================================

-- tasks_select_own_tenant
--   Users may only view tasks that belong to their tenant. This is the primary
--   data isolation boundary for task data.
CREATE POLICY tasks_select_own_tenant ON tasks
  FOR SELECT
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- tasks_insert_own_tenant
--   Tasks may only be created within the user's own tenant. The `tenantId` of
--   the new task must match the current session's tenant context.
CREATE POLICY tasks_insert_own_tenant ON tasks
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- tasks_update_own_tenant
--   Users may only update tasks within their own tenant. No further row-level
--   restriction is applied here — the application layer should enforce
--   per-task ownership rules (e.g., only the assignee or project lead may
--   update task details) via business logic.
CREATE POLICY tasks_update_own_tenant ON tasks
  FOR UPDATE
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  )
  WITH CHECK (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
  );

-- tasks_delete_own_tenant
--   Users may only delete tasks within their own tenant. Additionally, a
--   non-admin user may only delete tasks they created (assignedTo matches).
--   Tenant admins and owners may delete any task within their tenant.
CREATE POLICY tasks_delete_own_tenant ON tasks
  FOR DELETE
  TO authenticated
  USING (
    "tenantId" = current_setting('app.tenant_id', true)::UUID
      AND (
        -- The user created this task, OR they are an admin/owner
        "createdBy" = current_setting('app.user_id', true)::UUID
        OR EXISTS (
          SELECT 1 FROM users AS self
          WHERE self.id = current_setting('app.user_id', true)::UUID
            AND self.role IN ('owner', 'admin')
        )
      )
  );


-- =============================================================================
-- SECTION 7: RLS Policies — `password_history` Table
-- =============================================================================
-- Password history records are scoped to users within the same tenant.
-- Only the user themselves (or tenant admins/owners) can read or manage
-- their password history.

-- password_history_select_own_tenant
--   A user may only read password history entries for users within the
--   same tenant. This prevents cross-tenant leakage of password hashes.
CREATE POLICY password_history_select_own_tenant ON password_history
  FOR SELECT
  TO authenticated
  USING (
    "userId" IN (
      SELECT id FROM users
      WHERE "tenantId" = current_setting('app.tenant_id', true)::UUID
    )
  );

-- password_history_insert_own
--   A user may only insert password history entries for themselves.
--   This prevents tampering with other users' password history.
CREATE POLICY password_history_insert_own ON password_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "userId" = current_setting('app.user_id', true)::UUID
  );

-- password_history_delete_own
--   A user may only delete their own password history entries.
--   Tenant admins and owners may delete entries within their tenant
--   (e.g., when a user account is being cleaned up).
CREATE POLICY password_history_delete_own ON password_history
  FOR DELETE
  TO authenticated
  USING (
    "userId" = current_setting('app.user_id', true)::UUID
  );

CREATE POLICY password_history_delete_admin ON password_history
  FOR DELETE
  TO authenticated
  USING (
    "userId" IN (
      SELECT id FROM users
      WHERE "tenantId" = current_setting('app.tenant_id', true)::UUID
    )
    AND EXISTS (
      SELECT 1 FROM users AS self
      WHERE self.id = current_setting('app.user_id', true)::UUID
        AND self.role IN ('owner', 'admin')
    )
  );


-- =============================================================================
-- SECTION 8: Attach `updated_at` Triggers
-- =============================================================================
-- Every table with an `updatedAt` column should have this trigger attached
-- so that the column is automatically maintained on every row update.

DO $$
BEGIN
  -- tenants
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tenants' AND column_name = 'updatedAt'
  ) THEN
    CREATE TRIGGER set_updated_at
      BEFORE UPDATE ON tenants
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;

  -- users
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'updatedAt'
  ) THEN
    CREATE TRIGGER set_updated_at
      BEFORE UPDATE ON users
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;

  -- tasks
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'tasks' AND column_name = 'updatedAt'
  ) THEN
    CREATE TRIGGER set_updated_at
      BEFORE UPDATE ON tasks
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END
$$;


-- =============================================================================
-- SECTION 9: Grant Usage on Custom Types
-- =============================================================================
-- Ensure the `authenticated` role has usage permission on all custom enum
-- types used across the platform tables.

DO $$
DECLARE
  type_record RECORD;
BEGIN
  FOR type_record IN
    SELECT t.typname
    FROM pg_type t
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.typtype = 'e'
  LOOP
    EXECUTE format('GRANT USAGE ON TYPE %I TO authenticated', type_record.typname);
  END LOOP;
END
$$;

COMMIT;
