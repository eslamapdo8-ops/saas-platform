import app from './app';
import env from './config/env';
import { pool } from './config/database';
import { redisClient } from './config/redis';

const PORT = env.PORT;

const server = app.listen(PORT, () => {
  console.log(`[server] Running in ${env.NODE_ENV} mode on http://localhost:${PORT}`);
});

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

// Track whether shutdown has already been initiated to prevent double-shutdown
// from both SIGTERM and SIGINT signals firing in quick succession.
let isShuttingDown = false;

async function shutdown(signal: string) {
  if (isShuttingDown) {
    console.info(`[server] ${signal} received but shutdown already in progress. Ignoring.`);
    return;
  }
  isShuttingDown = true;

  console.info(`\n[server] ${signal} received. Shutting down gracefully…`);

  // Set a hard deadline — force exit if graceful shutdown takes too long
  const FORCE_EXIT_TIMEOUT_MS = 10_000;
  const forceExitTimer = setTimeout(() => {
    console.error(`[server] Graceful shutdown timed out after ${FORCE_EXIT_TIMEOUT_MS}ms. Forcing exit.`);
    process.exit(1);
  }, FORCE_EXIT_TIMEOUT_MS);

  // Stop accepting new connections
  server.close(() => {
    console.info('[server] HTTP server closed.');
  });

  // Clean up resources in parallel
  const cleanupPromises = [
    (async () => {
      try {
        await pool.end();
        console.info('[database] Connection pool closed.');
      } catch (dbErr) {
        console.error('[database] Error closing pool:', dbErr);
      }
    })(),
    (async () => {
      try {
        if (redisClient.isReady) {
          await redisClient.quit();
          console.info('[redis] Connection closed.');
        }
      } catch (redisErr) {
        console.error('[redis] Error closing connection:', redisErr);
      }
    })(),
  ];

  await Promise.allSettled(cleanupPromises);

  clearTimeout(forceExitTimer);
  console.info('[server] Graceful shutdown complete.');
  process.exit(0);
}

// Use `once` listeners so each signal handler fires at most once
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

// ---------------------------------------------------------------------------
// Unhandled rejections & uncaught exceptions
// ---------------------------------------------------------------------------
process.on('unhandledRejection', (reason) => {
  console.error('[fatal] Unhandled Rejection at:', reason);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('[fatal] Uncaught Exception:', err);
  process.exit(1);
});

export default server;
