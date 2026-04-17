/**
 * Authentication and authorization middleware for the SaaS platform.
 *
 * - `authenticate` validates JWT Bearer tokens and attaches the decoded user
 *   payload to the Express request object.
 * - `authorize` is a middleware factory that enforces role-based access control
 *   by checking the authenticated user's role against an allow-list.
 */

import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import env from '../../config/env';

// ─── Types ──────────────────────────────────────────────────────────────────

/** Payload embedded inside access tokens after successful authentication. */
export interface UserPayload {
  id: string;
  email: string;
  role: string;
  tenantId: string;
}

// ─── Authenticate ───────────────────────────────────────────────────────────

/**
 * Express middleware that extracts and verifies a JWT Bearer token from the
 * Authorization header. On success the decoded payload is attached to
 * `req.user`. On any failure a 401 response is sent.
 */
export function authenticate(
  req: any,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Please provide a valid Bearer token.',
    });
    return;
  }

  const token = authHeader.split(' ')[1];

  if (!token) {
    res.status(401).json({
      success: false,
      message: 'Authentication required. Token is missing.',
    });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as UserPayload;

    // Ensure the token is not a refresh token being used as an access token
    if ((decoded as any).type === 'refresh') {
      res.status(401).json({
        success: false,
        message: 'Invalid token type. Refresh tokens cannot be used for authentication.',
      });
      return;
    }

    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      tenantId: decoded.tenantId,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({
        success: false,
        message: 'Token has expired. Please sign in again.',
      });
      return;
    }

    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({
        success: false,
        message: 'Invalid token. Authentication failed.',
      });
      return;
    }

    res.status(401).json({
      success: false,
      message: 'Authentication failed.',
    });
  }
}

// ─── Authorize ──────────────────────────────────────────────────────────────

/**
 * Middleware factory that restricts access to users whose `role` is included
 * in the provided `roles` array.
 *
 * @example
 * ```ts
 * router.delete('/users/:id', authenticate, authorize('admin'), handler);
 * ```
 */
export function authorize(...roles: string[]) {
  return (req: any, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required before authorization.',
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `Access denied. Required role(s): ${roles.join(', ')}.`,
      });
      return;
    }

    next();
  };
}

// ─── Optional Authenticate ───────────────────────────────────────────────

/**
 * Like `authenticate` but does NOT reject unauthenticated requests.
 * Instead, it sets `req.user` only when a valid token is present.
 *
 * Useful for endpoints that behave differently depending on whether the
 * caller is authenticated (e.g. logout — extra safety when we can also
 * verify the userId matches the token).
 */
export function optionalAuthenticate(
  req: any,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // No token present — continue without a user object.
    return next();
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as UserPayload;
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      tenantId: decoded.tenantId,
    };
  } catch {
    // Token is invalid or expired — continue without a user object
    // rather than rejecting the request.
  }

  next();
}

export default { authenticate, authorize, optionalAuthenticate };
