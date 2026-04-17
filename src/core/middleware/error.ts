/**
 * Global error handling middleware for the SaaS platform.
 *
 * Catches all errors propagated via `next(error)` and returns a structured
 * JSON response. In development mode the full stack trace and error details
 * are included; in production only a safe message is returned.
 *
 * Supports:
 * - Zod `ValidationError` (field-level details)
 * - Custom `AppError` (operational errors with status codes)
 * - Generic `Error` (unexpected failures – masked in production)
 */

import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import AppError from '../errors/AppError';
import env from '../../config/env';

interface ErrorResponseBody {
  success: false;
  message: string;
  details?: Array<{ field: string; message: string }>;
  stack?: string;
}

// ─── Error Handler ──────────────────────────────────────────────────────────

/**
 * Express error-handling middleware (must be registered with four arguments).
 *
 * @param err  – The error thrown somewhere in the request pipeline.
 * @param _req – Express request (prefixed with underscore to indicate unused).
 * @param res  – Express response.
 * @param _next – Express next middleware (unused but required for signature).
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const isDevelopment = env.NODE_ENV === 'development';

  // Default values – will be overridden by specific handlers below.
  let statusCode = 500;
  let message = 'Internal Server Error';
  let details: Array<{ field: string; message: string }> | undefined;
  let operational = false;

  // ── Zod Validation Error ──────────────────────────────────────────────
  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed. Please check your input.';
    operational = true;
    details = err.errors.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  }

  // ── AppError (custom operational error) ──────────────────────────────
  else if (err instanceof AppError) {
    statusCode = err.statusCode;
    operational = err.isOperational;

    if (isDevelopment) {
      message = err.message;
      details = err.details;
    } else if (err.isOperational) {
      // Only expose operational error messages in production — these are
      // intentionally crafted for the client (e.g. "Not found", "Forbidden").
      message = err.message;
      details = err.details;
    } else {
      // Non-operational AppError treated like a generic error in production.
      message = 'Internal Server Error';
    }
  }

  // ── Generic Error ────────────────────────────────────────────────────
  else {
    // Do NOT expose internal error messages (database errors, file paths,
    // stack traces, etc.) to clients in production.
    if (!isDevelopment) {
      message = 'Internal Server Error';
    } else {
      message = err.message || 'Internal Server Error';
    }
  }

  // Build the response body.
  const body: ErrorResponseBody = {
    success: false,
    message,
  };

  // Include field-level validation details in all environments.
  if (details && details.length > 0) {
    body.details = details;
  }

  // Include the request ID for traceability.
  const reqId = (_req as any).requestId;
  if (reqId) {
    res.setHeader('X-Request-Id', reqId);
  }

  // Include the stack trace only in development.
  if (isDevelopment && err.stack) {
    body.stack = err.stack;
  }

  // Log the full error server-side for operational visibility.
  // This always includes the raw message and stack — safe because it
  // only goes to server logs, never to the client.
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ERROR (${statusCode})${reqId ? ` [${reqId}]` : ''}: ${err.message}`, {
    operational,
    stack: err.stack,
    name: err.name,
    ...(details && { details }),
  });

  res.status(statusCode).json(body);
}

export default errorHandler;
