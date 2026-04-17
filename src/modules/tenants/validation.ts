/**
 * Validation schemas for the Tenants module.
 *
 * All schemas use Zod to enforce type-safe request parsing and
 * automatic error messages for invalid input.
 */

import { z } from 'zod';

// ─── Constants ───────────────────────────────────────────────────────────────

/** Allowed subscription plan values. */
export const TENANT_PLANS = ['free', 'pro', 'enterprise'] as const;

/** Type representing a valid tenant plan. */
export type TenantPlan = (typeof TENANT_PLANS)[number];

/** Fields that can be used to sort the tenants listing. */
export const TENANT_SORT_FIELDS = ['name', 'createdAt', 'updatedAt', 'plan'] as const;

// ─── Schemas ─────────────────────────────────────────────────────────────────

/**
 * Schema for validating tenant creation requests.
 *
 * - `name` is required (2–255 characters).
 * - `slug` is optional; if omitted the service will auto-generate one from the name.
 * - `plan` defaults to `'free'` and must be one of the allowed values.
 */
export const createTenantSchema = z.object({
  name: z
    .string()
    .min(2, 'Tenant name must be at least 2 characters')
    .max(255, 'Tenant name must not exceed 255 characters'),
  slug: z
    .string()
    .max(100, 'Slug must not exceed 100 characters')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must be lowercase alphanumeric with hyphens only',
    )
    .optional(),
  description: z
    .string()
    .max(1000, 'Description must not exceed 1000 characters')
    .optional(),
  domain: z
    .string()
    .url('Domain must be a valid URL')
    .max(255, 'Domain must not exceed 255 characters')
    .optional(),
  plan: z
    .enum(TENANT_PLANS, {
      errorMap: () => ({ message: `Plan must be one of: ${TENANT_PLANS.join(', ')}` }),
    })
    .default('free'),
});

/** Type inferred from the create tenant schema (includes defaults). */
export type CreateTenantInput = z.infer<typeof createTenantSchema>;

/**
 * Schema for validating tenant update requests.
 *
 * All fields are optional to support partial updates.
 */
export const updateTenantSchema = z.object({
  name: z
    .string()
    .min(2, 'Tenant name must be at least 2 characters')
    .max(255, 'Tenant name must not exceed 255 characters')
    .optional(),
  slug: z
    .string()
    .max(100, 'Slug must not exceed 100 characters')
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must be lowercase alphanumeric with hyphens only',
    )
    .optional(),
  description: z
    .string()
    .max(1000, 'Description must not exceed 1000 characters')
    .optional()
    .nullable(),
  domain: z
    .string()
    .url('Domain must be a valid URL')
    .max(255, 'Domain must not exceed 255 characters')
    .optional()
    .nullable(),
  plan: z
    .enum(TENANT_PLANS, {
      errorMap: () => ({ message: `Plan must be one of: ${TENANT_PLANS.join(', ')}` }),
    })
    .optional(),
});

/** Type inferred from the update tenant schema. */
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;

/**
 * Schema for validating query parameters on the tenants listing endpoint.
 *
 * - `page` defaults to 1.
 * - `limit` defaults to 20 and is capped at 100.
 * - `search` filters by name or description (case-insensitive).
 * - `plan` and `isActive` are optional filters.
 */
export const getTenantsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  search: z.string().max(200, 'Search query must not exceed 200 characters').optional(),
  plan: z.enum(TENANT_PLANS).optional(),
  isActive: z
    .string()
    .transform((val) => {
      if (val === 'true' || val === '1') return true;
      if (val === 'false' || val === '0') return false;
      return undefined;
    })
    .optional(),
});

/** Type inferred from the query schema. */
export type GetTenantsQuery = z.infer<typeof getTenantsQuerySchema>;
