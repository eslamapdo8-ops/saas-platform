/**
 * Request context utilities for the SaaS platform.
 *
 * Provides a typed interface that captures tenant, user, and request-scoped
 * metadata (such as a unique request ID and the client IP address). Context
 * objects are typically attached to the request early in the middleware chain
 * so that downstream handlers and services can access them without reaching
 * back into the raw Express request.
 */

import { randomUUID } from 'crypto';
import { Request } from 'express';

// ─── Interface ──────────────────────────────────────────────────────────────

/**
 * Immutable snapshot of contextual information for a single HTTP request.
 */
export interface RequestContext {
  /** The tenant that the current request is scoped to. */
  tenantId: string;

  /** ID of the authenticated user making the request. */
  userId: string;

  /** Role of the authenticated user (e.g., 'admin', 'member'). */
  userRole: string;

  /** Unique identifier for this request, useful for distributed tracing. */
  requestId: string;

  /** IP address of the originating client. */
  ipAddress: string;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/**
 * Generates a unique request ID using a version-4 UUID.
 */
export function generateRequestId(): string {
  return randomUUID();
}

/**
 * Extracts a `RequestContext` from an Express `Request` object.
 *
 * Expects that the `authenticate` middleware has already run so that
 * `req.user` is populated. Falls back to empty strings when values
 * are unavailable so callers can decide how strict they want to be.
 *
 * @param req - The incoming Express request.
 * @returns A fully populated `RequestContext`.
 */
export function extractRequestContext(req: Request): RequestContext {
  const user = (req as any).user;

  // Determine the client IP – account for reverse proxies.
  const ipAddress =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown';

  return {
    tenantId: user?.tenantId ?? '',
    userId: user?.id ?? '',
    userRole: user?.role ?? '',
    requestId: (req as any).requestId ?? generateRequestId(),
    ipAddress,
  };
}

export default { generateRequestId, extractRequestContext };
