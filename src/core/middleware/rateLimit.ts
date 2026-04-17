/**
 * Redis-backed rate limiter middleware for the SaaS platform.
 *
 * Tracks requests per IP + endpoint combination within a sliding time window
 * using Redis INCR + EXPIRE pattern. This ensures rate limiting works
 * correctly across multiple server instances/processes in production.
 *
 * Falls back to an in-memory store when Redis is unavailable, ensuring
 * the service remains operational even during Redis outages.
 *
 * Returns HTTP 429 with a `Retry-After` header when the limit is exceeded.
 */

import { Response, NextFunction } from 'express';
import env from '../../config/env';
import { redisClient } from '../../config/redis';

// ─── Types ──────────────────────────────────────────────────────────────────

interface RateLimitEntry {
  /** Array of timestamps (ms) of each request within the current window. */
  timestamps: number[];
}

// ─── Configuration ──────────────────────────────────────────────────────────

/** Default window in milliseconds (falls back to 15 minutes). */
const DEFAULT_WINDOW_MS = env.RATE_LIMIT_WINDOW_MS || 900_000;

/** Default maximum number of requests per window. */
const DEFAULT_MAX_REQUESTS = env.RATE_LIMIT_MAX_REQUESTS || 100;

/** Interval for periodic cleanup of stale entries (5 minutes). */
const CLEANUP_INTERVAL_MS = 300_000;

// ─── In-Memory Fallback Store ──────────────────────────────────────────────
// Used only when Redis is unavailable. Not shared across instances.

const fallbackStore = new Map<string, RateLimitEntry>();

/**
 * Removes all entries whose timestamps have fully expired beyond the
 * configured window. Only used for the in-memory fallback store.
 */
function pruneExpiredEntries(): void {
  const now = Date.now();

  for (const [key, entry] of fallbackStore.entries()) {
    entry.timestamps = entry.timestamps.filter(
      (ts) => now - ts < DEFAULT_WINDOW_MS,
    );

    if (entry.timestamps.length === 0) {
      fallbackStore.delete(key);
    }
  }
}

// Periodic cleanup for the fallback store
setInterval(pruneExpiredEntries, CLEANUP_INTERVAL_MS);

// ─── Redis Helpers ──────────────────────────────────────────────────────────

/**
 * Check if Redis is available and connected.
 */
function isRedisReady(): boolean {
  return redisClient && redisClient.isReady;
}

/**
 * Perform rate limiting using Redis INCR + EXPIRE.
 *
 * Uses a fixed-window approach with atomic Redis operations:
 * 1. INCR the key to get the current count
 * 2. If this is the first request (count === 1), set EXPIRE
 * 3. Compare against max to decide allow/deny
 *
 * Returns the current count and TTL for the key.
 */
async function redisRateLimit(
  key: string,
  windowSeconds: number,
  max: number,
): Promise<{ count: number; ttl: number }> {
  const multi = redisClient.multi();
  multi.incr(key);
  multi.expire(key, windowSeconds);
  const results = await multi.exec();

  const count = (results?.[0] as [Error | null, number] | null)?.[1] ?? 0;
  const ttl = windowSeconds;

  return { count, ttl };
}

// ─── In-Memory Fallback ────────────────────────────────────────────────────

/**
 * Perform rate limiting using the in-memory fallback store.
 * Uses a sliding window approach matching the original implementation.
 */
function memoryRateLimit(
  key: string,
  windowMs: number,
  max: number,
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();

  let entry = fallbackStore.get(key);
  if (!entry) {
    entry = { timestamps: [] };
    fallbackStore.set(key, entry);
  }

  // Remove timestamps outside the sliding window
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < windowMs);

  if (entry.timestamps.length >= max) {
    const oldestTimestamp = entry.timestamps[0];
    const retryAfterMs = oldestTimestamp + windowMs - now;
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  entry.timestamps.push(now);
  return {
    allowed: true,
    remaining: Math.max(0, max - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

// ─── Middleware Factory ─────────────────────────────────────────────────────

/**
 * Creates a rate-limiting middleware with the given options.
 *
 * Automatically uses Redis when available, falls back to in-memory
 * when Redis is not configured or not connected.
 *
 * @param windowMs  – Time window in milliseconds (default: `RATE_LIMIT_WINDOW_MS` or 15 min).
 * @param max       – Maximum number of requests allowed per window (default: `RATE_LIMIT_MAX_REQUESTS` or 100).
 */
export function rateLimit(
  windowMs: number = DEFAULT_WINDOW_MS,
  max: number = DEFAULT_MAX_REQUESTS,
) {
  const windowSeconds = Math.ceil(windowMs / 1000);

  return async (req: any, res: Response, next: NextFunction): Promise<void> => {
    // Resolve client IP
    const ip =
      req.ip ||
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';

    const endpoint = req.route?.path || req.baseUrl + req.path || req.path;
    const key = `ratelimit:${ip}:${endpoint}`;

    // Set rate limit headers so clients can self-regulate
    res.setHeader('X-RateLimit-Limit', String(max));

    try {
      if (isRedisReady()) {
        // ─── Redis-backed rate limiting ──────────────────────────────────
        const { count, ttl } = await redisRateLimit(key, windowSeconds, max);

        const remaining = Math.max(0, max - count);
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + ttl));

        if (count > max) {
          res.setHeader('Retry-After', String(ttl));
          res.status(429).json({
            success: false,
            message: `Too many requests. Please retry after ${ttl} second(s).`,
          });
          return;
        }
      } else {
        // ─── In-memory fallback ──────────────────────────────────────────
        const result = memoryRateLimit(key, windowMs, max);

        res.setHeader('X-RateLimit-Remaining', String(result.remaining));
        if (result.allowed) {
          const resetTimeMs = Date.now() + windowMs;
          res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetTimeMs / 1000)));
        } else {
          res.setHeader('Retry-After', String(result.retryAfterSeconds));
          res.status(429).json({
            success: false,
            message: `Too many requests. Please retry after ${result.retryAfterSeconds} second(s).`,
          });
          return;
        }
      }

      next();
    } catch (error) {
      // If Redis operation fails, allow the request but log the error
      // This prevents Redis failures from blocking all requests
      console.error('[rateLimit] Error checking rate limit, allowing request:', error);
      res.setHeader('X-RateLimit-Remaining', String(max));
      next();
    }
  };
}

export default rateLimit;
