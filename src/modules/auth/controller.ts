import { Request, Response, NextFunction } from 'express';
import { AuthService } from './service';
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  changePasswordSchema,
} from './validation';
import { AppError } from '@/core/errors/AppError';

// ── AuthController ─────────────────────────────────────────────────────────

/**
 * Thin controller layer that validates incoming requests and delegates
 * business logic to AuthService. All methods follow the Express
 * (req, res, next) signature and forward errors via next(error).
 */
export class AuthController {
  // ─── Register ──────────────────────────────────────────────────────────

  /**
   * POST /auth/register
   * Registers a new user under the specified tenant.
   */
  static async register(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = registerSchema.safeParse(req.body);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw AppError.badRequest(
          firstIssue?.message ?? 'Validation failed',
        );
      }

      const result = await AuthService.register(parsed.data);

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Login ─────────────────────────────────────────────────────────────

  /**
   * POST /auth/login
   * Authenticates a user scoped to the given tenant.
   */
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = loginSchema.safeParse(req.body);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw AppError.badRequest(
          firstIssue?.message ?? 'Validation failed',
        );
      }

      const result = await AuthService.login(parsed.data);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Refresh Tokens ────────────────────────────────────────────────────

  /**
   * POST /auth/refresh
   * Rotates a valid refresh token into a new access + refresh pair.
   */
  static async refreshTokens(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const parsed = refreshTokenSchema.safeParse(req.body);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw AppError.badRequest(
          firstIssue?.message ?? 'Validation failed',
        );
      }

      const result = await AuthService.refreshTokens(
        parsed.data.refreshToken,
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Logout ────────────────────────────────────────────────────────────

  /**
   * POST /auth/logout
   * Invalidates the provided refresh token.
   */
  static async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = refreshTokenSchema.safeParse(req.body);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw AppError.badRequest(
          firstIssue?.message ?? 'Validation failed',
        );
      }

      // Prefer userId from the authenticated user when available;
      // fall back to empty string for tokenHash-only deletion.
      // Note: tokenHash alone is sufficient since it is a cryptographic hash.
      const userId =
        (req as Request & { user?: { id: string } }).user?.id ?? '';

      const result = userId
        ? await AuthService.logout(parsed.data.refreshToken, userId)
        : await AuthService.logoutByToken(parsed.data.refreshToken);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Get Profile ───────────────────────────────────────────────────────

  /**
   * GET /auth/me
   * Returns the profile of the currently authenticated user.
   */
  static async getProfile(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const userId = (req as Request & { user?: { id: string } }).user?.id;

      if (!userId) {
        throw AppError.unauthorized('Authentication required');
      }

      const user = await AuthService.getProfile(userId);

      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Change Password ───────────────────────────────────────────────────

  /**
   * POST /auth/change-password
   * Allows an authenticated user to change their password.
   */
  static async changePassword(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const parsed = changePasswordSchema.safeParse(req.body);

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw AppError.badRequest(
          firstIssue?.message ?? 'Validation failed',
        );
      }

      const userId = (req as Request & { user?: { id: string } }).user?.id;

      if (!userId) {
        throw AppError.unauthorized('Authentication required');
      }

      const result = await AuthService.changePassword(
        userId,
        parsed.data,
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
