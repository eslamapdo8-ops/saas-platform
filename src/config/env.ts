/**
 * Environment configuration for the SaaS platform.
 * Centralizes all environment variables with type safety and default values.
 */

const env = {
  // Server
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '3000', 10),

  // JWT
  JWT_SECRET: process.env.JWT_SECRET || 'development-jwt-secret-change-in-production',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'development-jwt-refresh-secret-change-in-production',
  JWT_ACCESS_EXPIRY: process.env.JWT_ACCESS_EXPIRY || '15m',
  JWT_REFRESH_EXPIRY: process.env.JWT_REFRESH_EXPIRY || '7d',
  JWT_REFRESH_EXPIRY_MS: parseInt(process.env.JWT_REFRESH_EXPIRY_MS || '604800000', 10), // 7 days in ms

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),

  // Database
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://localhost:5432/saas_platform',

  // Redis (optional)
  REDIS_URL: process.env.REDIS_URL || '',

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',

  // Password History
  PASSWORD_HISTORY_CHECK_LIMIT: parseInt(process.env.PASSWORD_HISTORY_CHECK_LIMIT || '5', 10),
  PASSWORD_HISTORY_RETENTION: parseInt(process.env.PASSWORD_HISTORY_RETENTION || '10', 10),

  // Logging
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',

  // Rate Limit Backend
  RATE_LIMIT_BACKEND: process.env.RATE_LIMIT_BACKEND || 'redis', // 'redis' or 'memory'

  // Argon2
  ARGON2_MEMORY_COST: parseInt(process.env.ARGON2_MEMORY_COST || '65536', 10),
  ARGON2_TIME_COST: parseInt(process.env.ARGON2_TIME_COST || '3', 10),
  ARGON2_PARALLELISM: parseInt(process.env.ARGON2_PARALLELISM || '4', 10),
} as const;

// ─── Production Safety Checks ────────────────────────────────────────────────
// These checks run at startup time and will crash the application if critical
// security variables are not properly configured in the production environment.

if (env.NODE_ENV === 'production') {
  if (
    !process.env.JWT_SECRET ||
    env.JWT_SECRET.includes('development') ||
    env.JWT_SECRET.length < 32
  ) {
    console.error(
      '[SECURITY] CRITICAL: JWT_SECRET is not configured for production. ' +
        'Set a strong, random secret of at least 32 characters via the JWT_SECRET environment variable.',
    );
    process.exit(1);
  }

  if (
    !process.env.JWT_REFRESH_SECRET ||
    process.env.JWT_REFRESH_SECRET.length < 32 ||
    process.env.JWT_REFRESH_SECRET === process.env.JWT_SECRET
  ) {
    console.error(
      '[SECURITY] CRITICAL: JWT_REFRESH_SECRET must be set to a unique value ' +
        '(at least 32 characters) that differs from JWT_SECRET in production.',
    );
    process.exit(1);
  }

  if (env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1')) {
    console.error(
      '[SECURITY] WARNING: DATABASE_URL appears to point to a local database. ' +
        'Ensure this is intentional for your production deployment.',
    );
  }
}

export default env;
