import { eq, and, desc } from 'drizzle-orm';
import { db } from '@/config/database';
import { users, refreshTokens, tenants, passwordHistory, PASSWORD_HISTORY_CHECK_LIMIT, PASSWORD_HISTORY_RETENTION } from '@/db/schema';
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from '@/core/utils/jwt';
import { hashPassword, verifyPassword } from '@/core/utils/password';
import { hashToken, verifyTokenHash } from '@/core/utils/tokenHash';
import { AppError } from '@/core/errors/AppError';
import env from '@/config/env';
import type {
  RegisterInput,
  LoginInput,
  ChangePasswordInput,
} from './validation';

// ── Helper: strip sensitive fields from user record ────────────────────────

interface SafeUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  tenantId: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function sanitizeUser(user: Record<string, unknown>): SafeUser {
  const { passwordHash, ...safe } = user;
  return safe as unknown as SafeUser;
}

// ── Helper: persist a refresh token hash ───────────────────────────────────

async function storeRefreshToken(
  userId: string,
  token: string,
  expiresInMs: number,
  tenantId: string,
): Promise<void> {
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + expiresInMs);

  await db.insert(refreshTokens).values({
    tokenHash,
    userId,
    tenantId,
    expiresAt,
  });
}

// ── AuthService ────────────────────────────────────────────────────────────

export class AuthService {
  // ─── Register ──────────────────────────────────────────────────────────

  /**
   * Register a new user under the specified tenant.
   *
   * 1. Verify the tenant exists and is active.
   * 2. Ensure the email is not already taken within THAT tenant.
   * 3. Hash the password and insert the user row.
   * 4. Issue access + refresh tokens.
   */
  static async register(data: RegisterInput) {
    // --- Validate tenant ---
    const [tenant] = await db
      .select({ id: tenants.id, isActive: tenants.isActive })
      .from(tenants)
      .where(eq(tenants.slug, data.tenantSlug))
      .limit(1);

    if (!tenant) {
      throw AppError.notFound(
        `Tenant with slug "${data.tenantSlug}" does not exist`,
      );
    }

    if (!tenant.isActive) {
      throw AppError.forbidden(
        `Tenant "${data.tenantSlug}" is currently suspended`,
      );
    }

    // --- Check email uniqueness within the tenant ---
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, data.email), eq(users.tenantId, tenant.id)))
      .limit(1);

    if (existingUser) {
      throw AppError.conflict(
        'An account with this email already exists in this tenant',
      );
    }

    // --- Create user ---
    const passwordHash = await hashPassword(data.password);

    const [newUser] = await db
      .insert(users)
      .values({
        email: data.email,
        passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        tenantId: tenant.id,
        role: 'member',
        isActive: true,
      })
      .returning();

    // --- Issue tokens ---
    const accessToken = generateAccessToken({
      userId: newUser.id,
      email: newUser.email,
      role: newUser.role,
      tenantId: newUser.tenantId,
    });

    const refreshToken = generateRefreshToken({
      userId: newUser.id,
      tenantId: newUser.tenantId,
    });

    await storeRefreshToken(newUser.id, refreshToken, env.JWT_REFRESH_EXPIRY_MS, newUser.tenantId);

    return {
      user: sanitizeUser(newUser),
      accessToken,
      refreshToken,
    };
  }

  // ─── Login ─────────────────────────────────────────────────────────────

  /**
   * Authenticate a user by email scoped to a specific tenant.
   *
   * The tenantSlug is required because the same email address may belong
   * to different users across tenants.
   */
  static async login(data: LoginInput) {
    // --- Resolve tenant ---
    const [tenant] = await db
      .select({ id: tenants.id, slug: tenants.slug })
      .from(tenants)
      .where(eq(tenants.slug, data.tenantSlug))
      .limit(1);

    if (!tenant) {
      throw AppError.notFound(
        `Tenant with slug "${data.tenantSlug}" does not exist`,
      );
    }

    // --- Find user within the tenant ---
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, data.email), eq(users.tenantId, tenant.id)))
      .limit(1);

    if (!user) {
      throw AppError.unauthorized('Invalid email or password');
    }

    // --- Verify credentials ---
    const isPasswordValid = await verifyPassword(user.passwordHash, data.password);
    if (!isPasswordValid) {
      throw AppError.unauthorized('Invalid email or password');
    }

    if (!user.isActive) {
      throw AppError.forbidden(
        'This account has been deactivated. Please contact your administrator.',
      );
    }

    // --- Update last login timestamp ---
    await db
      .update(users)
      .set({ lastLoginAt: new Date() })
      .where(eq(users.id, user.id));

    // --- Issue tokens (rotate any previous refresh tokens) ---
    const accessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });

    const refreshToken = generateRefreshToken({
      userId: user.id,
      tenantId: user.tenantId,
    });

    // Delete any existing refresh tokens for this user before storing the new one
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, user.id));

    await storeRefreshToken(user.id, refreshToken, env.JWT_REFRESH_EXPIRY_MS, user.tenantId);

    return {
      user: sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }

  // ─── Refresh Tokens ────────────────────────────────────────────────────

  /**
   * Rotate refresh tokens.
   *
   * Verifies the provided refresh token JWT, ensures the token hash exists
   * in the database and has not expired, then issues a brand-new pair
   * of access + refresh tokens (token rotation pattern).
   */
  static async refreshTokens(refreshToken: string) {
    // --- Verify JWT signature and expiry ---
    let payload: { userId: string; tenantId: string };
    try {
      payload = verifyRefreshToken(refreshToken) as unknown as {
        userId: string;
        tenantId: string;
      };
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token');
    }

    // --- Look up the token hash in the database ---
    const tokenHash = hashToken(refreshToken);

    const [stored] = await db
      .select()
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          eq(refreshTokens.userId, payload.userId),
        ),
      )
      .limit(1);

    if (!stored) {
      throw AppError.unauthorized('Refresh token not recognised');
    }

    if (stored.expiresAt && new Date(stored.expiresAt) < new Date()) {
      // Clean up the expired token
      await db
        .delete(refreshTokens)
        .where(eq(refreshTokens.id, stored.id));
      throw AppError.unauthorized('Refresh token has expired');
    }

    // --- Issue a fresh token pair ---
    // Fetch the user record to get email and role for the new access token
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        tenantId: users.tenantId,
      })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);

    if (!user) {
      throw AppError.unauthorized('User associated with refresh token not found');
    }

    const newAccessToken = generateAccessToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    });

    const newRefreshToken = generateRefreshToken({
      userId: payload.userId,
      tenantId: payload.tenantId,
    });

    // Delete old token hash and persist the new one (rotation)
    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.id, stored.id));

    await storeRefreshToken(
      payload.userId,
      newRefreshToken,
      env.JWT_REFRESH_EXPIRY_MS,
      payload.tenantId,
    );

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  // ─── Logout ────────────────────────────────────────────────────────────

  /**
   * Invalidate a refresh token so it can no longer be used.
   * Both the token hash and the userId must match for safety.
   */
  static async logout(refreshToken: string, userId: string) {
    const tokenHash = hashToken(refreshToken);

    await db
      .delete(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          eq(refreshTokens.userId, userId),
        ),
      );

    return { success: true, message: 'Logged out successfully' };
  }

  // ─── Logout by Token Only ─────────────────────────────────────────────

  /**
   * Invalidate a refresh token using only the token hash.
   * Used when the user is not authenticated (access token expired)
   * but the refresh token in the body is sufficient for identification.
   */
  static async logoutByToken(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);

    await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash));

    return { success: true, message: 'Logged out successfully' };
  }

  // ─── Get Profile ───────────────────────────────────────────────────────

  /**
   * Retrieve the authenticated user's profile (password excluded).
   */
  static async getProfile(userId: string) {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        tenantId: users.tenantId,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw AppError.notFound('User not found');
    }

    return user;
  }

  // ─── Change Password ───────────────────────────────────────────────────

  /**
   * Allow an authenticated user to change their password.
   *
   * 1. Validates the current password before updating to the new one.
   * 2. Prevents reuse of the current password (exact match).
   * 3. Checks against the last N passwords stored in `password_history`.
   * 4. Archives the old password hash for future reuse checks.
   * 5. Prunes old history entries beyond the retention limit.
   * 6. Invalidates all existing refresh tokens (force re-login).
   */
  static async changePassword(
    userId: string,
    data: ChangePasswordInput,
  ) {
    // --- Fetch current password hash ---
    const [user] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw AppError.notFound('User not found');
    }

    // --- Prevent reuse of current password ---
    if (data.currentPassword === data.newPassword) {
      throw AppError.badRequest(
        'New password must differ from the current password',
      );
    }

    // --- Verify current password ---
    const isCurrentPasswordValid = await verifyPassword(
      user.passwordHash,
      data.currentPassword,
    );
    if (!isCurrentPasswordValid) {
      throw AppError.badRequest('Current password is incorrect');
    }

    // --- Check against recent password history ---
    const recentHistory = await db
      .select({ passwordHash: passwordHistory.passwordHash })
      .from(passwordHistory)
      .where(eq(passwordHistory.userId, userId))
      .orderBy(desc(passwordHistory.createdAt))
      .limit(PASSWORD_HISTORY_CHECK_LIMIT);

    for (const entry of recentHistory) {
      const isReused = await verifyPassword(entry.passwordHash, data.newPassword);
      if (isReused) {
        throw AppError.badRequest(
          'Password has been used recently. Please choose a different password.',
        );
      }
    }

    // --- Archive the old password hash before updating ---
    await db.insert(passwordHistory).values({
      passwordHash: user.passwordHash,
      userId,
    });

    // --- Prune old history beyond retention limit ---
    const allHistory = await db
      .select({ id: passwordHistory.id })
      .from(passwordHistory)
      .where(eq(passwordHistory.userId, userId))
      .orderBy(desc(passwordHistory.createdAt));

    if (allHistory.length > PASSWORD_HISTORY_RETENTION) {
      const idsToRemove = allHistory
        .slice(PASSWORD_HISTORY_RETENTION)
        .map((row) => row.id);

      // Batch delete using SQL IN clause for efficiency (replaces individual deletes)
      if (idsToRemove.length > 0) {
        const { inArray } = await import('drizzle-orm');
        await db
          .delete(passwordHistory)
          .where(inArray(passwordHistory.id, idsToRemove));
      }
    }

    // --- Update to new password ---
    const newHash = await hashPassword(data.newPassword);

    await db
      .update(users)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(users.id, userId));

    // --- Invalidate all existing refresh tokens (force re-login on other devices) ---
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));

    return { success: true, message: 'Password changed successfully' };
  }
}
