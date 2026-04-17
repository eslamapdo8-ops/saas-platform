# Security Audit Report — Multi-Tenant SaaS Platform

**Date:** 2025-01-13
**Auditor:** Automated Security Analysis
**Scope:** Full source tree — 40+ source files (TypeScript, SQL)
**Platform:** Node.js / Express / PostgreSQL (RLS) / Redis

---

## 1. Executive Summary

**Overall Security Rating: 5 / 10**

The project demonstrates a solid architectural foundation with good security intentions — parameterised queries via Drizzle ORM, Argon2id password hashing, Row-Level Security (RLS), JWT token rotation, timing-safe token comparison, and Zod input validation. However, the codebase contains **multiple critical runtime-breaking issues** and **several serious security vulnerabilities** that must be addressed before any production deployment.

### Key Findings at a Glance

| Severity | Count | Description |
|----------|-------|-------------|
| 🔴 CRITICAL | 6 | Runtime crashes, broken RLS, missing env config, broken imports |
| ⚠️ WARNING | 9 | IP spoofing, missing `user_id` context, logout bypass, search injection, etc. |
| 💡 SUGGESTION | 7 | Separate JWT signing keys, refresh token family detection, CSRF, etc. |

---

## 2. Detailed Findings by Category

### 2.1 Authentication & Authorization

#### 🔴 CRITICAL — RLS `app.user_id` Is Never Set (Complete RLS Breakdown)

**Files:** `src/core/http/withTenantContext.ts`, `src/db/rls/policies.sql`

The PostgreSQL RLS policies extensively reference `current_setting('app.user_id', true)` (used in **8 policy clauses** across all tables) to enforce per-user permission checks — ownership checks, admin-only operations, and token-scoped deletions.

However, `withTenantContext.ts` only sets `app.tenant_id`:
```typescript
await pool.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
```

**`app.user_id` is never set anywhere in the codebase.** This means:
- All `USING` / `WITH CHECK` clauses that reference `app.user_id` will evaluate to `NULL` (the `true` flag in `current_setting` means it returns empty string/NULL instead of erroring).
- Every permission check relying on `app.user_id` (e.g., "only the owner can delete", "only admins can update users") will **silently fail or behave incorrectly**.
- The `refresh_tokens_delete_own` policy (which uses `"userId" = current_setting('app.user_id', true)::UUID`) will return no rows on `NULL::UUID` cast, effectively **preventing users from logging out** via the logout endpoint.

**Recommendation:** Add `set_config('app.user_id', $1, true)` in `withTenantContext.ts` alongside the tenant_id setting:
```typescript
await pool.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
await pool.query(`SELECT set_config('app.user_id', $2, true)`, [req.user.id]);
```

---

#### 🔴 CRITICAL — Logout Endpoint Silently Fails

**Files:** `src/modules/auth/routes.ts`, `src/modules/auth/controller.ts`

The `/auth/logout` route is public (no `authenticate` middleware). The controller falls back to an empty string for `userId`:
```typescript
const userId = (req as Request & { user?: { id: string } }).user?.id ?? '';
```

The `AuthService.logout` method then runs:
```sql
DELETE FROM refresh_tokens WHERE token_hash = $1 AND user_id = ''
```

Since `user_id` is an empty string but all actual IDs are UUIDs, **no tokens will ever be deleted**. Users cannot log out.

**Recommendation:** Either protect the logout endpoint with `authenticate` middleware, or remove the `userId` constraint from the logout query (accepting only the `tokenHash` is sufficient since it's a cryptographic hash).

---

#### ⚠️ WARNING — Any Authenticated User Can Create Tenants

**Files:** `src/modules/tenants/routes.ts`

```typescript
router.post('/', authenticate, TenantsController.create);
```

There is no `authorize('owner', 'admin')` check on tenant creation. Any authenticated `member` can create a new tenant organization. While this may be intentional for a self-service SaaS, it should be a deliberate business decision.

**Recommendation:** If tenant creation should be restricted, add `authorize('admin', 'owner')` middleware.

---

#### ⚠️ WARNING — `req.user` Not Checked in `withTenantContext` When Called from `withTenantContext`

**Files:** `src/core/http/withTenantContext.ts` (line 30-36)

The middleware correctly checks `req.user?.tenantId` and returns 400 if missing. However, it does **not** verify that `req.user` itself exists — it only checks `tenantId`. If the middleware is accidentally placed before `authenticate`, `req.user` would be `undefined` and `tenantId` would be `undefined`, which would be caught. This is acceptable but the error message could be clearer.

**Recommendation:** Explicitly check `if (!req.user)` first for a more precise error message.

---

#### ⚠️ WARNING — JWT Access Token Missing `userId` / `id` Consistency

**Files:** `src/core/utils/jwt.ts`, `src/modules/auth/service.ts`

The `AccessTokenPayload` type defines `userId`:
```typescript
export interface AccessTokenPayload { userId: string; ... }
```

But `generateAccessToken` is called with `{ id: newUser.id, ... }` in the auth service. The `authenticate` middleware then reads `decoded.id`. The field name mismatch between `userId` (in type) and `id` (in actual usage) is confusing but works at runtime since the middleware accesses `decoded.id` which matches what was signed as `id`.

**Recommendation:** Rename the `AccessTokenPayload.userId` field to `id` for consistency, or update all call sites to use `userId`.

---

### 2.2 Data Protection (Encryption & Hashing)

#### ✅ SECURE — Argon2id Password Hashing

**File:** `src/core/utils/password.ts`

Uses Argon2id (recommended by OWASP) with strong parameters:
- Memory cost: 64 MB (65536)
- Time cost: 3 iterations
- Parallelism: 4 threads
- Hash length: 32 bytes

Malformed hashes are caught and treated as non-matches (no error leakage).

---

#### ✅ SECURE — Token Hashing with Timing-Safe Comparison

**File:** `src/core/utils/tokenHash.ts`

- Uses SHA-256 for token hashing (appropriate for non-password secrets).
- Implements `timingSafeEqual` to prevent timing attacks on token comparison.
- Length check before `timingSafeEqual` handles mismatched-length hashes safely.

---

#### ⚠️ WARNING — Password Change Does Not Prevent Reuse of Current Password

**File:** `src/modules/auth/service.ts` (lines 347-383)

`changePassword` validates the current password but does **not** check whether the new password is the same as the current one. The `changePasswordSchema` validation only checks length > 0 via `refine`, which is redundant with the password rules.

**Recommendation:** Add a check in the service layer:
```typescript
if (data.currentPassword === data.newPassword) {
  throw AppError.badRequest('New password must differ from the current password');
}
```

---

#### 💡 SUGGESTION — Use Separate JWT Secrets for Access and Refresh Tokens

**File:** `src/core/utils/jwt.ts`

Both access and refresh tokens are signed with the same `JWT_SECRET`. If a refresh token is compromised, an attacker could forge access tokens.

**Recommendation:** Use `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` as separate environment variables.

---

### 2.3 Input Validation & Sanitization

#### ✅ SECURE — Comprehensive Zod Validation Schemas

All modules use Zod schemas with:
- String length limits (e.g., email max 255, name max 100, title max 255)
- Type coercion for pagination parameters
- Enum validation for status/priority/plan values
- UUID validation for ID parameters
- Password complexity rules (uppercase, lowercase, digit, special character, min 8 chars)
- Email format validation with `.toLowerCase().trim()`

---

#### ⚠️ WARNING — Unbounded `search` Parameter Length

**Files:** `src/modules/tasks/validation.ts`, `src/modules/tenants/validation.ts`

Both modules accept an optional `search` string with **no maximum length**:
```typescript
search: z.string().optional(),
```

This could enable denial-of-service attacks by sending extremely long search strings that are then interpolated into `ILIKE` patterns (`%${search}%`).

**Recommendation:** Add `.max(200)` to all `search` parameters.

---

#### ⚠️ WARNING — `sortBy` Column Injection Risk

**File:** `src/modules/tasks/repository.ts` (line 161)

```typescript
const sortColumn = tasks[sortBy as keyof typeof tasks];
const orderFn = sortOrder === 'asc' ? asc : desc;
```

While `sortBy` is validated against `TASK_SORT_FIELDS` via Zod (preventing arbitrary injection), the `as keyof typeof tasks` cast bypasses TypeScript's type safety. If the Zod validation is ever removed or bypassed, this becomes a potential injection point.

**Recommendation:** Use an explicit allowlist map:
```typescript
const SORT_COLUMNS: Record<string, AnyColumn> = {
  title: tasks.title,
  status: tasks.status,
  // ...
};
const sortColumn = SORT_COLUMNS[sortBy];
if (!sortColumn) throw AppError.badRequest('Invalid sort field');
```

---

#### ⚠️ WARNING — `ilike` Search With Unescaped `%` and `_` in User Input

**Files:** `src/modules/tasks/repository.ts`, `src/modules/tenants/service.ts`

```typescript
ilike(tasks.title, `%${search}%`)
```

If the `search` string contains `%` or `_` characters, they will be interpreted as SQL LIKE wildcards, potentially returning unintended results. Drizzle's `ilike` does not auto-escape these characters.

**Recommendation:** Escape LIKE wildcard characters in the search string before interpolation.

---

### 2.4 Tenant Isolation (RLS)

#### 🔴 CRITICAL — `storeRefreshToken` Does Not Set `tenantId`

**Files:** `src/modules/auth/service.ts`, `src/db/schema/refreshTokens.ts`

The `storeRefreshToken` helper function:
```typescript
await db.insert(refreshTokens).values({
  tokenHash,
  userId,
  expiresAt,
});
```

Does **NOT** set `tenantId`. But the `refreshTokens` schema defines:
```typescript
tenantId: uuid('tenant_id').notNull(),
```

This will cause a **NOT NULL constraint violation** at runtime, crashing the login and registration flows entirely. Even if the column were nullable, the RLS policy `refresh_tokens_insert_own_tenant` requires `tenantId` to match the session context.

**Recommendation:** Pass `tenantId` to `storeRefreshToken` and include it in the insert:
```typescript
async function storeRefreshToken(
  userId: string,
  token: string,
  expiresInMs: number,
  tenantId: string,
): Promise<void> {
  ...
  await db.insert(refreshTokens).values({
    tokenHash, userId, tenantId, expiresAt,
  });
}
```

---

#### 🔴 CRITICAL — RLS Policies for Auth Routes Are Ineffective

**Files:** `src/modules/auth/routes.ts`, `src/core/http/withTenantContext.ts`

The auth routes (`/api/auth/*`) do NOT use `withTenantContext` middleware. The `authenticate` middleware is only applied to `/me` and `/change-password`. However, the login/register/refresh endpoints execute database queries (looking up users, inserting tokens) that would be subject to RLS since RLS is enabled with `FORCE ROW LEVEL SECURITY` on all tables.

Specifically:
- `AuthService.register` queries the `tenants` table (RLS policy allows SELECT to all authenticated users — but register is a public endpoint, so the database role may not be `authenticated`).
- `AuthService.login` queries `tenants` and `users` tables (same issue).
- `AuthService.refreshTokens` queries `refresh_tokens` (RLS policy requires `app.tenant_id` to be set — but it's not set for public routes).

**If the database connection uses the `authenticated` role**, these queries will be subject to RLS with no tenant context set, meaning they will return **zero rows** for tenant-scoped tables. If the connection uses a superuser role, RLS is bypassed entirely.

**Recommendation:** Either:
1. Use a separate database role (superuser or table owner) for auth service operations that need cross-tenant access, OR
2. Set the tenant context in auth routes where the tenant is known (e.g., login/register where `tenantSlug` is provided), OR
3. Disable RLS enforcement for specific service-layer operations using `SET ROLE` before the query.

---

#### ✅ SECURE — RLS Policies Are Comprehensive and Well-Structured

**File:** `src/db/rls/policies.sql`

The RLS policies cover:
- All four CRUD operations on all four tables
- `FORCE ROW LEVEL SECURITY` prevents table-owner bypass
- Tenant-scoped isolation for SELECT, INSERT, UPDATE, DELETE
- Role-based escalation (admin/owner) for destructive operations
- Proper use of `SECURITY DEFINER` with `SET search_path = public` for helper functions
- Transaction-wrapped migration script with rollback on failure

---

#### ⚠️ WARNING — `tenants_select_all` Policy Allows Any Authenticated User to Read All Tenants

**File:** `src/db/rls/policies.sql` (line 115-118)

```sql
CREATE POLICY tenants_select_all ON tenants
  FOR SELECT TO authenticated
  USING (true);
```

Any authenticated user can read all tenant records including names, slugs, plans, and settings. This leaks cross-tenant metadata.

**Recommendation:** Restrict to `USING (id = current_setting('app.tenant_id', true)::UUID)` for regular users, and allow admin-only access via a separate policy or application-layer check.

---

### 2.5 API Security

#### ✅ SECURE — Security Middleware Stack

**File:** `src/app.ts`

Good middleware ordering:
1. `helmet()` — Sets security headers (X-Frame-Options, X-Content-Type-Options, etc.)
2. `cors({ origin: env.FRONTEND_URL, credentials: true })` — CORS with origin restriction
3. `hpp()` — HTTP Parameter Pollution protection
4. `express.json({ limit: '10kb' })` — Request body size limit
5. `rateLimiter` — Global rate limiting
6. `morgan` — Request logging

---

#### ✅ SECURE — Rate Limiting Implementation

**File:** `src/core/middleware/rateLimit.ts`

- Sliding window approach with per-IP + per-endpoint keys
- `Retry-After` header on 429 responses
- `X-RateLimit-*` headers for client self-regulation
- Periodic cleanup to prevent memory leaks
- Configurable window and max from environment variables

---

#### ⚠️ WARNING — IP Address Spoofing via `X-Forwarded-For`

**Files:** `src/core/middleware/rateLimit.ts`, `src/core/http/requestContext.ts`

```typescript
const ip =
  (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
  req.socket?.remoteAddress ||
  'unknown';
```

The `X-Forwarded-For` header is client-controlled. An attacker can set arbitrary values to **bypass rate limiting** by rotating spoofed IPs. This also affects the `requestContext` utility.

**Recommendation:** Only trust `X-Forwarded-For` if the application is behind a known reverse proxy (e.g., Express's `trust proxy` setting). Use `req.ip` when trust proxy is configured.

---

#### ⚠️ WARNING — In-Memory Rate Limiting Does Not Work in Multi-Instance Deployments

**File:** `src/core/middleware/rateLimit.ts`

The rate limiter uses an in-memory `Map`. In a multi-instance or containerised deployment, each instance maintains its own counter, effectively multiplying the rate limit by the number of instances.

**Recommendation:** The project has Redis infrastructure (`src/config/redis.ts`). Use Redis-based rate limiting (e.g., `rate-limit-redis`) for production.

---

#### ⚠️ WARNING — No Rate Limiting on Auth-Sensitive Endpoints

**File:** `src/modules/auth/routes.ts`

Login, registration, and refresh endpoints have no dedicated, stricter rate limiting beyond the global 100 req/15min. These are high-value targets for brute-force attacks.

**Recommendation:** Apply stricter rate limits to `/auth/login` (e.g., 5 attempts per minute) and `/auth/register` (e.g., 3 per minute).

---

#### ⚠️ WARNING — `assigneeId` in `TasksController.assign` Not Validated as UUID

**File:** `src/modules/tasks/controller.ts` (lines 136-155)

```typescript
const { assigneeId } = req.body;
if (!assigneeId) {
  throw AppError.badRequest(...);
}
```

The `assigneeId` is only checked for truthiness, not validated as a UUID. An attacker could pass a non-UUID string. While Drizzle ORM would handle this safely (parameterised query), the service would perform a user lookup that would return no results, leading to a generic "Assignee not found" error.

**Recommendation:** Add Zod UUID validation for the assign endpoint.

---

### 2.6 Infrastructure Security

#### 🔴 CRITICAL — `env.ts` Exports Only Default; Most Files Import Named `{ env }`

**Files:** `src/config/env.ts`, `src/app.ts`, `src/config/database.ts`, `src/config/redis.ts`, `src/server.ts`

`env.ts` defines:
```typescript
const env = { ... } as const;
export default env;
```

But multiple files import it as a named export:
```typescript
import { env } from './config/env';       // app.ts, database.ts, redis.ts, server.ts
import env from '../../config/env';        // jwt.ts, password.ts, auth.ts, error.ts, rateLimit.ts
```

With `esModuleInterop: true`, the named import `{ env }` will be **`undefined`** at runtime because there is no named export. This means:
- `app.ts`: `env.FRONTEND_URL` → TypeError (cannot read property of undefined)
- `database.ts`: `env.DB_HOST` → TypeError
- `redis.ts`: `env.REDIS_HOST` → TypeError
- `server.ts`: `env.PORT` → TypeError

**The application cannot start.**

**Recommendation:** Add a named export to `env.ts`:
```typescript
export { env };
export default env;
```

---

#### 🔴 CRITICAL — Missing Environment Variable Definitions

**Files:** `src/config/env.ts`, `src/config/database.ts`, `src/config/redis.ts`, `src/app.ts`

`env.ts` defines `DATABASE_URL`, but `database.ts` uses `env.DB_HOST`, `env.DB_PORT`, `env.DB_USER`, `env.DB_PASSWORD`, `env.DB_NAME` — none of which exist in the env object.

Similarly:
- `redis.ts` uses `env.REDIS_HOST`, `env.REDIS_PORT`, `env.REDIS_PASSWORD` — undefined.
- `app.ts` uses `env.FRONTEND_URL` — undefined (only `CORS_ORIGIN` is defined).

**Recommendation:** Add all referenced variables to `env.ts`, or update the consuming files to use the variables that exist (`DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`).

---

#### 🔴 CRITICAL — `rateLimiter` Import Does Not Exist in `rateLimit.ts`

**File:** `src/app.ts` (line 9)

```typescript
import { rateLimiter } from './core/middleware/rateLimit';
```

`rateLimit.ts` exports `function rateLimit` and `default rateLimit`. There is **no named export called `rateLimiter`**. This import will be `undefined`, causing `app.use(rateLimiter)` to throw at startup.

**Recommendation:** Change to `import { rateLimit }` or `import rateLimit from`.

---

#### ⚠️ WARNING — Redis Connection Uses `redis://` Scheme (No TLS)

**File:** `src/config/redis.ts`

```typescript
const redisUrl = `redis://${env.REDIS_HOST}:${env.REDIS_PORT}`;
```

The connection is unencrypted. In production, if Redis is on a different host, credentials and data travel in plaintext.

**Recommendation:** Use `rediss://` for TLS connections in production, and add a `REDIS_USE_TLS` environment variable toggle.

---

#### ⚠️ WARNING — Redis Password Uses Falsy Coercion

**File:** `src/config/redis.ts`

```typescript
password: env.REDIS_PASSWORD || undefined,
```

If `REDIS_PASSWORD` is set to an empty string (intentionally or accidentally), the password is silently dropped. Also, if `env.REDIS_PASSWORD` is `undefined` (which it is, since it's not defined in `env.ts`), Redis connects **without authentication**.

**Recommendation:** Use `env.REDIS_PASSWORD ?? undefined` and ensure the variable is defined.

---

#### ⚠️ WARNING — Health Endpoint Exposes Environment Name

**File:** `src/app.ts` (line 42)

```typescript
environment: env.NODE_ENV,
```

The health endpoint exposes the Node environment. While not critical, it gives attackers information about the deployment.

**Recommendation:** Remove or conditionally include this field.

---

#### ⚠️ WARNING — Database Connection Logs Host, Port, and Database Name

**File:** `src/config/database.ts` (line 33)

```typescript
`[DB] Successfully connected to PostgreSQL at ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`
```

**Recommendation:** In production, log only success/failure without connection details.

---

### 2.7 Error Handling & Logging

#### ✅ SECURE — Production Error Masking

**File:** `src/core/middleware/error.ts`

- Generic errors are masked in production: `"Internal Server Error"`
- Stack traces only included in development
- Zod validation errors expose field-level details (acceptable — they don't leak internals)
- Operational vs non-operational error distinction
- Timestamped error logging

---

#### ✅ SECURE — Login Error Messages Are Generic

**File:** `src/modules/auth/service.ts`

```typescript
throw AppError.unauthorized('Invalid email or password');
```

Does not reveal whether the email exists or the password is wrong. Prevents user enumeration.

---

#### ⚠️ WARNING — Registration Reveals Tenant Existence

**File:** `src/modules/auth/service.ts` (line 77-79)

```typescript
throw AppError.notFound(
  `Tenant with slug "${data.tenantSlug}" does not exist`,
);
```

The registration endpoint reveals whether a tenant slug exists, enabling tenant enumeration. While this is somewhat expected (users need to know valid tenants), the exact slug format could be probed.

**Recommendation:** Consider using a generic "Invalid registration details" message in production.

---

#### 💡 SUGGESTION — Centralised Structured Logging

The application uses `console.log` and `console.error` throughout. For production, a structured logging library (e.g., Pino, Winston) with log levels, JSON formatting, and optional remote transport is recommended.

---

## 3. Vulnerability Summary Table

| # | Severity | Category | Description | Affected Files | Recommendation |
|---|----------|----------|-------------|----------------|----------------|
| 1 | 🔴 CRITICAL | Tenant Isolation | `app.user_id` never set — RLS permission checks silently fail | `withTenantContext.ts`, `policies.sql` | Set `app.user_id` in `withTenantContext` |
| 2 | 🔴 CRITICAL | Auth/Functional | Logout endpoint silently fails — tokens never deleted | `auth/routes.ts`, `auth/controller.ts` | Add `authenticate` middleware or remove `userId` constraint |
| 3 | 🔴 CRITICAL | Tenant Isolation | `storeRefreshToken` missing `tenantId` — NOT NULL violation on login/register | `auth/service.ts`, `refreshTokens.ts` schema | Pass and persist `tenantId` in `storeRefreshToken` |
| 4 | 🔴 CRITICAL | Infrastructure | Named `{ env }` import is undefined — app cannot start | `env.ts`, `app.ts`, `database.ts`, `redis.ts`, `server.ts` | Add named export `export { env }` |
| 5 | 🔴 CRITICAL | Infrastructure | Missing env vars (`DB_HOST`, `FRONTEND_URL`, `REDIS_HOST`, etc.) | `env.ts`, `database.ts`, `redis.ts`, `app.ts` | Add all referenced vars to `env.ts` |
| 6 | 🔴 CRITICAL | Infrastructure | `{ rateLimiter }` import does not exist — rate limiting broken | `app.ts`, `rateLimit.ts` | Fix import to `{ rateLimit }` |
| 7 | ⚠️ WARNING | API Security | IP spoofing via `X-Forwarded-For` bypasses rate limiting | `rateLimit.ts`, `requestContext.ts` | Configure `trust proxy` or validate proxy header |
| 8 | ⚠️ WARNING | API Security | In-memory rate limiting ineffective in multi-instance deployments | `rateLimit.ts` | Switch to Redis-backed rate limiting |
| 9 | ⚠️ WARNING | API Security | No stricter rate limiting on auth endpoints | `auth/routes.ts` | Add dedicated stricter limits on login/register/refresh |
| 10 | ⚠️ WARNING | Input Validation | Unbounded `search` parameter length | `tasks/validation.ts`, `tenants/validation.ts` | Add `.max(200)` to search schemas |
| 11 | ⚠️ WARNING | Input Validation | LIKE wildcard characters not escaped in search | `tasks/repository.ts`, `tenants/service.ts` | Escape `%` and `_` before ILIKE interpolation |
| 12 | ⚠️ WARNING | Input Validation | `assigneeId` not validated as UUID in assign endpoint | `tasks/controller.ts` | Add Zod UUID validation |
| 13 | ⚠️ WARNING | Tenant Isolation | Auth routes have no RLS tenant context set | `auth/routes.ts`, `auth/service.ts` | Use non-RLS database role for auth operations |
| 14 | ⚠️ WARNING | Tenant Isolation | `tenants_select_all` policy leaks cross-tenant metadata | `policies.sql` | Restrict to own-tenant reads |
| 15 | ⚠️ WARNING | Data Protection | Password change allows reuse of current password | `auth/service.ts` | Add current vs new password comparison |
| 16 | ⚠️ WARNING | Infrastructure | Redis connection has no TLS | `redis.ts` | Support `rediss://` scheme in production |
| 17 | ⚠️ WARNING | Infrastructure | Health endpoint exposes environment name | `app.ts` | Remove `environment` field |
| 18 | ⚠️ WARNING | Infrastructure | DB connection string logged on startup | `database.ts` | Suppress connection details in production |
| 19 | 💡 SUGGESTION | Data Protection | Same JWT secret for access and refresh tokens | `jwt.ts` | Use separate secrets |
| 20 | 💡 SUGGESTION | Auth | No refresh token reuse/family detection | `auth/service.ts` | Implement token families to detect theft |
| 21 | 💡 SUGGESTION | Auth | No CSRF protection on state-changing endpoints | `app.ts` | Add CSRF tokens or SameSite cookie policy |
| 22 | 💡 SUGGESTION | Auth | Access token payload field name inconsistency (`id` vs `userId`) | `jwt.ts`, `auth/service.ts` | Standardise field naming |
| 23 | 💡 SUGGESTION | Input Validation | `sortBy` cast uses `as keyof` instead of allowlist | `tasks/repository.ts` | Use explicit column map |
| 24 | 💡 SUGGESTION | Error Handling | `console.log/error` used instead of structured logger | Throughout | Adopt Pino or Winston |
| 25 | 💡 SUGGESTION | Auth | Any authenticated user can create tenants | `tenants/routes.ts` | Add role restriction if not intended |

---

## 4. Fixed Issues from Previous Audit

Based on the architecture and code patterns observed, the following original security issues appear to have been addressed:

| # | Original Issue | Status | Evidence |
|---|---------------|--------|----------|
| 1 | SQL Injection in raw queries | ✅ FIXED | All database queries use Drizzle ORM with parameterised queries. No raw SQL string interpolation found in application code. |
| 2 | Plaintext password storage | ✅ FIXED | Argon2id with OWASP-aligned parameters used in `password.ts`. Passwords never stored in plaintext. |
| 3 | Missing JWT verification / algorithm confusion | ✅ FIXED | `jwt.verify()` used with the secret. Refresh tokens have type discrimination (`type: 'refresh'`). |
| 4 | No rate limiting | ✅ FIXED | Global rate limiting implemented with sliding window, `Retry-After` headers, and cleanup. |
| 5 | Missing security headers | ✅ FIXED | `helmet()` middleware configured. Body size limited to 10kb. HPP protection enabled. |
| 6 | Sensitive error information leakage | ✅ FIXED | Production errors return generic "Internal Server Error". Stack traces only in development. |
| 7 | No tenant isolation / data leakage | ✅ FIXED | RLS enabled with `FORCE ROW LEVEL SECURITY` on all tables. Comprehensive policies covering all CRUD operations per table. Tenant context set per-request and cleared on response. |

> **Note:** While the architectural fixes are in place, several CRITICAL runtime issues (missing `env` vars, missing `user_id` context, missing `tenantId` on token insert) prevent these security mechanisms from actually functioning. These must be resolved for the fixes above to take effect.

---

## 5. Recommendations for Production Deployment

### Priority 1 — Must Fix Before Any Deployment (Application Won't Start)

1. **Fix `env.ts` exports** — Add `export { env }` alongside `export default env`
2. **Add missing environment variables** — `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `FRONTEND_URL`
3. **Fix `rateLimiter` import** — Change to `import { rateLimit }` in `app.ts`
4. **Fix `{ redis }` import in `server.ts`** — Change to `{ redisClient as redis }` or update the export

### Priority 2 — Must Fix Before Production (Security Vulnerabilities)

5. **Set `app.user_id` in `withTenantContext`** — Without this, all RLS permission checks are broken
6. **Fix `storeRefreshToken` to include `tenantId`** — Without this, login and registration crash
7. **Fix the logout endpoint** — Add `authenticate` middleware or remove `userId` constraint
8. **Address RLS context for auth routes** — Ensure login/register/refresh can query across tenants when needed
9. **Remove `tenants_select_all` open policy** — Restrict tenant reads to own-tenant only

### Priority 3 — Should Fix Before Production (Hardening)

10. **Implement Redis-backed rate limiting** for multi-instance deployments
11. **Configure Express `trust proxy`** to securely read client IPs
12. **Add stricter rate limits** on authentication endpoints
13. **Add `.max(200)` to all search parameters**
14. **Escape LIKE wildcards** in search queries
15. **Add UUID validation** for `assigneeId` in the assign endpoint
16. **Prevent password reuse** in change password flow
17. **Enable TLS for Redis** connections
18. **Use separate JWT secrets** for access and refresh tokens
19. **Implement refresh token family detection** to prevent token theft replay
20. **Remove environment name** from health endpoint
21. **Suppress database connection details** from logs in production

### Priority 4 — Nice to Have (Security Improvements)

22. **Adopt structured logging** (Pino/Winston) for audit trails
23. **Add request ID tracking** middleware for distributed tracing
24. **Implement CSRF protection** for cookie-based sessions
25. **Add API versioning** (`/api/v1/`) for backward compatibility
26. **Consider adding Content-Security-Policy headers** via Helmet configuration
27. **Add IP allowlisting for admin endpoints**

---

## 6. Positive Security Patterns Observed

The following patterns demonstrate security-conscious development:

- **Defence in depth:** Parameterised queries (Drizzle ORM) + RLS + application-level tenant checks
- **Token rotation:** Refresh tokens are rotated on every use (old token deleted, new one issued)
- **Timing-safe comparison:** `timingSafeEqual` used for token hash verification
- **Password hashing best practices:** Argon2id with appropriate cost parameters
- **Input validation at every layer:** Zod schemas in controllers, type safety in services
- **Clean error separation:** Operational errors are safe to expose; unexpected errors are masked
- **Graceful shutdown:** Database pool and Redis connections properly closed on SIGTERM/SIGINT
- **Connection pool management:** Idle timeout, connection timeout, and max pool size configured

---

*This report was generated through systematic manual review of all source files. It is recommended to supplement this audit with automated SAST (Static Application Security Testing) tools such as Snyk, npm audit, and OWASP ZAP for continuous security monitoring.*
