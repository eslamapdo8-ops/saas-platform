import { createClient, type RedisClientType } from 'redis';
import env from './env';

const redisUrl = env.REDIS_URL;

const client: RedisClientType = createClient({
  url: redisUrl || undefined,
  socket: {
    reconnectStrategy(retries) {
      // Exponential backoff with a 3-second cap
      const delay = Math.min(retries * 200, 3_000);
      console.log(`[REDIS] Reconnecting in ${delay}ms (attempt ${retries})`);
      return delay;
    },
    // Enable TLS in production when REDIS_URL uses rediss:// protocol
    ...(redisUrl?.startsWith('rediss://') ? { tls: true } : {}),
  },
});

// Event handlers -----------------------------------------------------------

client.on('error', (err) => {
  console.error('[REDIS] Connection error:', err.message);
});

client.on('connect', () => {
  console.log(`[REDIS] Connecting to Redis…`);
});

client.on('ready', () => {
  console.log('[REDIS] Client ready — connection established');
});

client.on('reconnecting', () => {
  console.log('[REDIS] Attempting to reconnect...');
});

client.on('end', () => {
  console.log('[REDIS] Connection closed');
});

// Lazy connect — does not block the event loop on startup
if (redisUrl) {
  client.connect().catch((err) => {
    console.error('[REDIS] Initial connection failed:', err.message);
  });
}

// Helper functions ---------------------------------------------------------

/**
 * Store a string value in the cache.
 *
 * @param key    Cache key
 * @param value  Stringified value
 * @param expirySeconds Optional TTL in seconds
 */
export async function setCache(
  key: string,
  value: string,
  expirySeconds?: number
): Promise<void> {
  if (expirySeconds && expirySeconds > 0) {
    await client.setEx(key, expirySeconds, value);
  } else {
    await client.set(key, value);
  }
}

/**
 * Retrieve a cached value by key.
 *
 * @returns The cached string or `null` when the key does not exist.
 */
export async function getCache(key: string): Promise<string | null> {
  return client.get(key);
}

/**
 * Delete a single cache key.
 */
export async function deleteCache(key: string): Promise<void> {
  await client.del(key);
}

/**
 * Remove all keys matching a glob-style pattern (e.g. `users:*`).
 *
 * Uses the SCAN command instead of KEYS to avoid blocking the Redis
 * event loop on large datasets. SCAN returns a cursor-based iterator
 * that processes keys in small batches.
 */
export async function invalidatePattern(pattern: string): Promise<void> {
  let cursor = 0;
  let totalDeleted = 0;

  do {
    const reply = await client.scan(cursor, {
      MATCH: pattern,
      COUNT: 100,
    });

    cursor = reply.cursor;
    const keys = reply.keys;

    if (keys.length > 0) {
      await client.del(keys);
      totalDeleted += keys.length;
    }
  } while (cursor !== 0);

  if (totalDeleted > 0) {
    console.log(`[REDIS] Invalidated ${totalDeleted} key(s) matching pattern "${pattern}"`);
  }
}

export { client as redisClient };
