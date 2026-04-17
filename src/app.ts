import express, { Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import hpp from 'hpp';

import env from './config/env';
import { rateLimit } from './core/middleware/rateLimit';
import { errorHandler } from './core/middleware/error';
import { withTenantContext } from './core/http/withTenantContext';
import { authenticate } from './core/middleware/auth';
import { requestId } from './core/middleware/requestId';
import { requestLogger } from './core/utils/logger';

import { authRoutes } from './modules/auth/routes';
import tenantsRoutes from './modules/tenants/routes';
import tasksRoutes from './modules/tasks/routes';

const app = express();

// ── Trust proxy ─────────────────────────────────────────────────────────────
// In production the app runs behind nginx / a load balancer.
// Trust the first proxy so req.ip reflects the real client IP.
// The value can be overridden via TRUST_PROXY env var.
const trustProxyValue = process.env.TRUST_PROXY
  ? process.env.TRUST_PROXY === 'true'
    ? true
    : parseInt(process.env.TRUST_PROXY, 10)
  : 1;
app.set('trust proxy', trustProxyValue);

// ---------------------------------------------------------------------------
// Security & parsing middleware (order matters)
// ---------------------------------------------------------------------------
app.use(helmet({
  contentSecurityPolicy: env.NODE_ENV === 'production' ? undefined : false,
  crossOriginEmbedderPolicy: false,
}));

// CORS — allow configured origins or default to localhost
const corsOrigins = env.CORS_ORIGIN.includes(',')
  ? env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : env.CORS_ORIGIN;
app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  maxAge: 86400, // Preflight cache: 24 hours
}));

app.use(compression());
app.use(hpp());
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// Request ID must be early so all downstream middleware and handlers
// can use req.requestId for tracing.
app.use(requestId);

// Structured request logger
app.use(requestLogger);

// HTTP request logging (morgan) — skip in test environment
if (env.NODE_ENV !== 'test') {
  app.use(morgan('combined'));
}

// Global rate limiting
app.use(rateLimit());

// ---------------------------------------------------------------------------
// Request timeout — prevents slow-read / hanging connections
// ---------------------------------------------------------------------------
const REQUEST_TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT_MS || '30000', 10);
app.use((req: any, res: Response, next: NextFunction) => {
  req.setTimeout(REQUEST_TIMEOUT_MS, () => {
    if (!res.headersSent) {
      res.status(504).json({
        success: false,
        message: 'Request timeout. Please try again.',
        requestId: req.requestId,
      });
    }
  });
  next();
});

// ---------------------------------------------------------------------------
// Health check — shallow (no DB/Redis dependency)
// ---------------------------------------------------------------------------
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: process.env.npm_package_version || '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ---------------------------------------------------------------------------
// Readiness check — deep (verifies DB and Redis connectivity)
// ---------------------------------------------------------------------------
app.get('/ready', async (_req, res) => {
  const checks: Record<string, any> = {
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };

  let healthy = true;

  // Check PostgreSQL connectivity
  try {
    const { pool } = await import('./config/database');
    const result = await pool.query('SELECT 1 as ok');
    checks.database = result.rows?.[0]?.ok === 1 ? 'ok' : 'degraded';
  } catch (dbError: any) {
    checks.database = `error: ${dbError.message}`;
    healthy = false;
  }

  // Check Redis connectivity (optional — don't fail if not configured)
  try {
    const { redisClient } = await import('./config/redis');
    if (redisClient.isReady) {
      await redisClient.ping();
      checks.redis = 'ok';
    } else if (!env.REDIS_URL) {
      checks.redis = 'not_configured';
    } else {
      checks.redis = 'disconnected';
      // Redis failure is a warning, not a hard failure
    }
  } catch (redisError: any) {
    checks.redis = `error: ${redisError.message}`;
    // Don't set healthy = false for Redis since it's optional for rate limiting
  }

  const statusCode = healthy ? 200 : 503;
  res.status(statusCode).json({
    status: healthy ? 'ok' : 'degraded',
    ...checks,
  });
});

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/tenants', tenantsRoutes);
// Tasks routes handle their own auth + tenant context internally
app.use('/api/tasks', tasksRoutes);

// ---------------------------------------------------------------------------
// 404 handler – must come after all route definitions
// ---------------------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Cannot ${req.method} ${req.originalUrl}`,
    requestId: (req as any).requestId,
  });
});

// ---------------------------------------------------------------------------
// Global error handler – must be last
// ---------------------------------------------------------------------------
app.use(errorHandler);

export default app;
