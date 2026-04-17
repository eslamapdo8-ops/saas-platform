/**
 * Jest global setup file.
 *
 * - Forces NODE_ENV to "test" so that configuration layers pick the correct
 *   environment variables and feature flags.
 * - Extends the default test timeout to accommodate slower CI runners and
 *   integration tests that touch external services (mocked or otherwise).
 */

process.env.NODE_ENV = 'test';

// Allow up to 30 seconds per test – helpful for integration tests
declare const jest: any;
jest.setTimeout(30_000);
