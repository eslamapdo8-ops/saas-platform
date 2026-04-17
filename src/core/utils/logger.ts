/**
 * Structured logging utility for the SaaS platform.
 *
 * Provides consistent, JSON-formatted log entries that include:
 * - Timestamp (ISO 8601)
 * - Log level (debug, info, warn, error)
 * - Request ID (when available from Express request context)
 * - Message and optional structured metadata
 *
 * In development mode logs are pretty-printed; in production they
 * are single-line JSON for easy parsing by log aggregation tools
 * (e.g. ELK Stack, Datadog, CloudWatch).
 *
 * SECURITY NOTE: The `meta` object is included in log output. Never
 * pass sensitive data (passwords, tokens, connection strings) as
 * metadata. Use the `sanitizeForLog()` helper to strip known
 * sensitive keys before passing objects to log functions.
 */

import { Response, NextFunction, Request } from 'express';
import env from '../../config/env';

// ─── Types ──────────────────────────────────────────────────────────────────

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  requestId?: string;
  message: string;
  [key: string]: unknown;
}

// ─── Sensitive Key Patterns ─────────────────────────────────────────────────

/**
 * Keys matching these patterns are redacted in log output to prevent
 * accidental leakage of secrets, tokens, and credentials.
 */
const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /authorization/i,
  /cookie/i,
  /credit/i,
  /card/i,
  /ssn/i,
  /database_url/i,
  /redis_url/i,
  /connection.*string/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
];

/**
 * Recursively strip sensitive values from an object before logging.
 * Matching keys are replaced with '[REDACTED]'.
 */
function sanitizeForLog(obj: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const isSensitive = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
    if (isSensitive) {
      sanitized[key] = '[REDACTED]';
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeForLog(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Format the current time as ISO 8601 UTC. */
function isoNow(): string {
  return new Date().toISOString();
}

/** Determine if a given log level should be output. */
function shouldLog(level: LogLevel): boolean {
  const levels: LogLevel[] = ['debug', 'info', 'warn', 'error'];
  const configuredLevel = (env.LOG_LEVEL || 'info') as LogLevel;
  const configuredIdx = levels.indexOf(configuredLevel);
  const currentIdx = levels.indexOf(level);
  return currentIdx >= configuredIdx;
}

/** Core output function. */
function emit(entry: LogEntry): void {
  if (!shouldLog(entry.level)) return;

  const isDev = env.NODE_ENV === 'development';

  if (isDev) {
    // Pretty-print for development readability
    const colorMap: Record<LogLevel, string> = {
      debug: '\x1b[36m', // cyan
      info: '\x1b[32m',  // green
      warn: '\x1b[33m',  // yellow
      error: '\x1b[31m', // red
    };
    const reset = '\x1b[0m';
    const color = colorMap[entry.level] || '';
    const meta = Object.entries(entry)
      .filter(([k]) => !['timestamp', 'level', 'message'].includes(k))
      .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
      .join(' ');

    console.log(
      `${color}[${entry.level.toUpperCase()}]${reset} ${entry.timestamp}` +
        (entry.requestId ? ` [${entry.requestId}]` : '') +
        ` — ${entry.message}` +
        (meta ? ` | ${meta}` : ''),
    );
  } else {
    // Single-line JSON for production log aggregation
    console.log(JSON.stringify(entry));
  }
}

// ─── Logger API ─────────────────────────────────────────────────────────────

function createLogFn(level: LogLevel) {
  return (message: string, meta?: Record<string, unknown>, requestId?: string): void => {
    const sanitizedMeta = meta ? sanitizeForLog(meta) : undefined;
    const entry: LogEntry = {
      timestamp: isoNow(),
      level,
      message,
      ...(sanitizedMeta ? sanitizedMeta : {}),
    };
    if (requestId) {
      entry.requestId = requestId;
    }
    emit(entry);
  };
}

export const logger = {
  debug: createLogFn('debug'),
  info: createLogFn('info'),
  warn: createLogFn('warn'),
  error: createLogFn('error'),
};

// ─── Express Middleware ─────────────────────────────────────────────────────

/** Request-scoped logger interface attached to `req.log`. */
interface RequestLogger {
  debug: (msg: string, meta?: Record<string, unknown>) => void;
  info: (msg: string, meta?: Record<string, unknown>) => void;
  warn: (msg: string, meta?: Record<string, unknown>) => void;
  error: (msg: string, meta?: Record<string, unknown>) => void;
}

/**
 * Express middleware that provides a request-scoped logger.
 * Attaches `req.log` with the request ID pre-injected.
 *
 * FIXED: Replaced `Function` type with proper `NextFunction` from Express.
 * The `Function` type is unsafe (accepts any arguments and return type)
 * and is flagged by `@typescript-eslint/no-unsafe-function-type`.
 */
export function requestLogger(req: Request, _res: Response, next: NextFunction): void {
  const reqLogger: RequestLogger = {
    debug: (msg: string, meta?: Record<string, unknown>) => logger.debug(msg, meta, req.requestId),
    info: (msg: string, meta?: Record<string, unknown>) => logger.info(msg, meta, req.requestId),
    warn: (msg: string, meta?: Record<string, unknown>) => logger.warn(msg, meta, req.requestId),
    error: (msg: string, meta?: Record<string, unknown>) => logger.error(msg, meta, req.requestId),
  };
  req.log = reqLogger;
  next();
}

export default logger;
