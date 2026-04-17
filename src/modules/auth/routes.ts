import { Router } from 'express';
import { AuthController } from './controller';
import { authenticate, optionalAuthenticate } from '@/core/middleware/auth';
import { rateLimit } from '@/core/middleware/rateLimit';

const router = Router();

// ── Stricter rate limits for auth-sensitive endpoints ─────────────────────────

const loginLimiter = rateLimit(60_000, 5);      // 5 attempts per minute
const registerLimiter = rateLimit(60_000, 3);   // 3 attempts per minute
const refreshLimiter = rateLimit(60_000, 10);  // 10 attempts per minute
const logoutLimiter = rateLimit(60_000, 10);   // 10 attempts per minute
const changePasswordLimiter = rateLimit(60_000, 3); // 3 attempts per minute

// ── Public routes (no authentication required) ─────────────────────────────

/**
 * POST /register
 * Create a new user account under the specified tenant.
 */
router.post('/register', registerLimiter, AuthController.register);

/**
 * POST /login
 * Authenticate an existing user scoped to a tenant.
 */
router.post('/login', loginLimiter, AuthController.login);

/**
 * POST /refresh
 * Exchange a valid refresh token for a new access + refresh token pair.
 */
router.post('/refresh', refreshLimiter, AuthController.refreshTokens);

/**
 * POST /logout
 * Invalidate a refresh token.
 * Uses optionalAuthenticate so that if the access token is still valid,
 * the userId from it can be used as an additional verification check.
 * If the access token is missing/expired, the refreshToken in the body
 * is still sufficient for identification (tokenHash is a crypto hash).
 */
router.post('/logout', logoutLimiter, optionalAuthenticate, AuthController.logout);

// ── Protected routes (authentication required) ─────────────────────────────

/**
 * GET /me
 * Retrieve the authenticated user's profile.
 */
router.get('/me', authenticate, AuthController.getProfile);

/**
 * POST /change-password
 * Change the authenticated user's password.
 * Stricter rate limit to prevent brute-force attempts at guessing
 * the current password.
 */
router.post('/change-password', authenticate, changePasswordLimiter, AuthController.changePassword);

export { router as authRoutes };
