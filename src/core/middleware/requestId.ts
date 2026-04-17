/**
 * Request ID middleware for the SaaS platform.
 *
 * Assigns a unique identifier (UUID v4) to every incoming request.
 * The ID is attached to `req.requestId` and included in the
 * `X-Request-Id` response header for distributed tracing and
 * log correlation.
 *
 * If the client sends an `X-Request-Id` header it is reused (after
 * basic sanitisation) so that tracing context can span microservices.
 */

import { randomUUID } from 'crypto';
import { Response, NextFunction } from 'express';

/**
 * Express middleware that attaches a unique request ID.
 */
export function requestId(req: any, res: Response, next: NextFunction): void {
  // Reuse the client-provided ID if it looks like a UUID, otherwise generate one.
  const incoming = (req.headers['x-request-id'] as string) || '';
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const id = UUID_RE.test(incoming) ? incoming : randomUUID();

  req.requestId = id;
  res.setHeader('X-Request-Id', id);

  next();
}

export default requestId;
