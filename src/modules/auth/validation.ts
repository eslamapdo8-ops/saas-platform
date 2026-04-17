import { z } from 'zod';

/**
 * Password validation rules enforced across the platform.
 * Requires uppercase, lowercase, digit, and special character.
 */
const passwordRules = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(100, 'Password must not exceed 100 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

/**
 * Schema for user registration.
 * Requires tenantSlug so the user is created under the correct tenant.
 */
export const registerSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Please provide a valid email address')
    .max(255, 'Email must not exceed 255 characters')
    .toLowerCase()
    .trim(),
  password: passwordRules,
  firstName: z
    .string()
    .min(2, 'First name must be at least 2 characters')
    .max(100, 'First name must not exceed 100 characters')
    .trim(),
  lastName: z
    .string()
    .min(2, 'Last name must be at least 2 characters')
    .max(100, 'Last name must not exceed 100 characters')
    .trim(),
  tenantSlug: z
    .string()
    .min(2, 'Tenant slug must be at least 2 characters')
    .max(50, 'Tenant slug must not exceed 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Tenant slug must be lowercase alphanumeric with hyphens only')
    .trim(),
});

/**
 * Schema for user login.
 * CRITICAL: tenantSlug is required because the same email can exist
 * across different tenants (multi-tenant isolation).
 */
export const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Please provide a valid email address')
    .max(255, 'Email must not exceed 255 characters')
    .toLowerCase()
    .trim(),
  password: z.string().min(1, 'Password is required'),
  tenantSlug: z
    .string()
    .min(2, 'Tenant slug must be at least 2 characters')
    .max(50, 'Tenant slug must not exceed 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Tenant slug must be lowercase alphanumeric with hyphens only')
    .trim(),
});

/**
 * Schema for refreshing authentication tokens.
 */
export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

/**
 * Schema for changing the authenticated user's password.
 * Uses `.refine()` to ensure the new password differs from the current one
 * at the validation layer (defense-in-depth alongside the service-level check).
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordRules,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must differ from the current password',
    path: ['newPassword'],
  });

/**
 * Schema for initiating a forgot-password flow.
 * tenantSlug is required to scope the lookup to a specific tenant.
 */
export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, 'Email is required')
    .email('Please provide a valid email address')
    .max(255, 'Email must not exceed 255 characters')
    .toLowerCase()
    .trim(),
  tenantSlug: z
    .string()
    .min(2, 'Tenant slug must be at least 2 characters')
    .max(50, 'Tenant slug must not exceed 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Tenant slug must be lowercase alphanumeric with hyphens only')
    .trim(),
});

// ── Inferred TypeScript types ──────────────────────────────────────────────

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
