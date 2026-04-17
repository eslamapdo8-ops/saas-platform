/**
 * Integration tests for Auth routes.
 *
 * Tests cover: register, login, refresh, logout, me, change-password.
 * Uses supertest with mocked database and JWT.
 * Matches the actual codebase structure (Drizzle ORM, argon2, etc.).
 */

import request from 'supertest';
import express from 'express';

import { authRoutes } from '../../modules/auth/routes';
import { db } from '../../config/database';
import * as jwt from '../../core/utils/jwt';
import * as password from '../../core/utils/password';

// ---------------------------------------------------------------------------
// Mocks — matching the actual module structure
// ---------------------------------------------------------------------------
jest.mock('../../config/database', () => ({
  db: {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    eq: jest.fn(),
    and: jest.fn(),
    limit: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    returning: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    transaction: jest.fn(),
    pool: { query: jest.fn() },
  },
}));

jest.mock('../../core/utils/jwt', () => ({
  generateAccessToken: jest.fn(() => 'mock-access-token'),
  generateRefreshToken: jest.fn(() => 'mock-refresh-token'),
  verifyAccessToken: jest.fn(),
  verifyRefreshToken: jest.fn(),
}));

jest.mock('../../core/utils/password', () => ({
  hashPassword: jest.fn(() => Promise.resolve('$argon2-hash')),
  verifyPassword: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('../../core/utils/tokenHash', () => ({
  hashToken: jest.fn((token: string) => `sha256-${token}`),
}));

jest.mock('../../core/middleware/rateLimit', () => ({
  rateLimit: jest.fn(() => (_req: any, _res: any, next: any) => next()),
}));

declare const jest: any;

const mockedDb = db as any;
const mockedJwt = jwt as any;
const mockedPassword = password as any;

// ---------------------------------------------------------------------------
// Build a minimal Express app that mounts the auth routes
// ---------------------------------------------------------------------------
function buildApp(): express.Application {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  return app;
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
describe('Auth Routes – Integration', () => {
  let app: express.Application;

  beforeAll(() => {
    app = buildApp();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // =========================================================================
  // POST /api/auth/register
  // =========================================================================
  describe('POST /api/auth/register', () => {
    const validPayload = {
      email: 'newuser@example.com',
      password: 'Str0ng!Pass1',
      firstName: 'New',
      lastName: 'User',
      tenantSlug: 'acme',
    };

    it('should return 201 and tokens on successful registration', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'tenant-1', isActive: true }])
        .mockResolvedValueOnce([]); // no existing user

      mockedDb.insert().values().returning.mockResolvedValueOnce([{
        id: 'user-1',
        email: 'newuser@example.com',
        passwordHash: '$argon2-hash',
        firstName: 'New',
        lastName: 'User',
        role: 'member',
        tenantId: 'tenant-1',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }]);

      const res = await request(app).post('/api/auth/register').send(validPayload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
      expect(res.body.data).toHaveProperty('refreshToken');
    });

    it('should return 400 when required fields are missing', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'incomplete@example.com' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 for a weak password', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ ...validPayload, password: '123' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('should return 409 when email already exists in tenant', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'tenant-1', isActive: true }])
        .mockResolvedValueOnce([{ id: 'existing-user' }]);

      const res = await request(app).post('/api/auth/register').send(validPayload);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('should return 404 when tenant does not exist', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      const res = await request(app).post('/api/auth/register').send(validPayload);

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  // =========================================================================
  // POST /api/auth/login
  // =========================================================================
  describe('POST /api/auth/login', () => {
    const validLogin = {
      email: 'alice@example.com',
      password: 'Str0ng!Pass1',
      tenantSlug: 'acme',
    };

    it('should return 200 and tokens on successful login', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'tenant-1', slug: 'acme' }])
        .mockResolvedValueOnce([{
          id: 'user-1',
          email: 'alice@example.com',
          passwordHash: '$argon2-hash',
          firstName: 'Alice',
          lastName: 'Smith',
          role: 'member',
          tenantId: 'tenant-1',
          isActive: true,
          lastLoginAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        }]);

      mockedDb.update().set().where.mockResolvedValue(undefined);
      mockedDb.delete().where.mockResolvedValue(undefined);
      mockedDb.insert().values().returning.mockResolvedValue([]);

      const res = await request(app).post('/api/auth/login').send(validLogin);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('accessToken');
    });

    it('should return 401 for wrong password', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'tenant-1', slug: 'acme' }])
        .mockResolvedValueOnce([{
          id: 'user-1',
          email: 'alice@example.com',
          passwordHash: '$argon2-hash',
          isActive: true,
        }]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(false);

      const res = await request(app).post('/api/auth/login').send(validLogin);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 400 when tenantSlug is missing', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'alice@example.com', password: 'Str0ng!Pass1' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  // =========================================================================
  // POST /api/auth/refresh
  // =========================================================================
  describe('POST /api/auth/refresh', () => {
    it('should return 200 with new tokens for a valid refresh token', async () => {
      mockedJwt.verifyRefreshToken.mockReturnValueOnce({
        userId: 'user-1',
        tenantId: 'tenant-1',
        type: 'refresh',
      });

      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'rt-1', tokenHash: 'sha256-old', userId: 'user-1', expiresAt: new Date(Date.now() + 86400000) }])
        .mockResolvedValueOnce([{ id: 'user-1', email: 'alice@example.com', role: 'member', tenantId: 'tenant-1' }]);

      mockedDb.delete().where.mockResolvedValue(undefined);
      mockedDb.insert().values().returning.mockResolvedValue([]);

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'valid-refresh' });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('accessToken');
    });

    it('should return 401 for an expired refresh token', async () => {
      mockedJwt.verifyRefreshToken.mockImplementationOnce(() => {
        throw new Error('jwt expired');
      });

      const res = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'expired-token' });

      expect(res.status).toBe(401);
    });
  });

  // =========================================================================
  // POST /api/auth/logout
  // =========================================================================
  describe('POST /api/auth/logout', () => {
    it('should return 200 on successful logout', async () => {
      mockedDb.delete().where.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/auth/logout')
        .send({ refreshToken: 'some-valid-token' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  // =========================================================================
  // GET /api/auth/me
  // =========================================================================
  describe('GET /api/auth/me', () => {
    it('should return 200 with user profile when authenticated', async () => {
      mockedJwt.verifyAccessToken.mockReturnValueOnce({
        id: 'user-1',
        email: 'alice@example.com',
        role: 'member',
        tenantId: 'tenant-1',
      });

      mockedDb.select().from().where().limit.mockResolvedValueOnce([{
        id: 'user-1',
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Smith',
        role: 'member',
        tenantId: 'tenant-1',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }]);

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer mock-access-token');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('email');
    });

    it('should return 401 when no authorization header is provided', async () => {
      const res = await request(app).get('/api/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('should return 401 for an invalid token', async () => {
      mockedJwt.verifyAccessToken.mockImplementationOnce(() => {
        throw new Error('jwt malformed');
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer bad-token');

      expect(res.status).toBe(401);
    });
  });

  // =========================================================================
  // POST /api/auth/change-password
  // =========================================================================
  describe('POST /api/auth/change-password', () => {
    it('should return 200 on successful password change', async () => {
      mockedJwt.verifyAccessToken.mockReturnValueOnce({
        id: 'user-1',
        email: 'alice@example.com',
        role: 'member',
        tenantId: 'tenant-1',
      });

      mockedDb.select().from().where().limit.mockResolvedValueOnce([{
        passwordHash: '$argon2-hash',
      }]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(true);

      mockedDb.update().set().where.mockResolvedValue(undefined);
      mockedDb.delete().where.mockResolvedValue(undefined);

      const res = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', 'Bearer mock-access-token')
        .send({ currentPassword: 'OldPass!1', newPassword: 'NewStr0ng!Pass2' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should return 401 when not authenticated', async () => {
      const res = await request(app)
        .post('/api/auth/change-password')
        .send({ currentPassword: 'OldPass!1', newPassword: 'NewStr0ng!Pass2' });

      expect(res.status).toBe(401);
    });

    it('should return 400 for wrong current password', async () => {
      mockedJwt.verifyAccessToken.mockReturnValueOnce({
        id: 'user-1',
        email: 'alice@example.com',
        role: 'member',
        tenantId: 'tenant-1',
      });

      mockedDb.select().from().where().limit.mockResolvedValueOnce([{
        passwordHash: '$argon2-hash',
      }]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(false);

      const res = await request(app)
        .post('/api/auth/change-password')
        .set('Authorization', 'Bearer mock-access-token')
        .send({ currentPassword: 'WrongPass!1', newPassword: 'NewStr0ng!Pass2' });

      expect(res.status).toBe(400);
    });
  });
});
