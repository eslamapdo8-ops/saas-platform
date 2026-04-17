/**
 * Unit tests for AuthService.
 *
 * Tests cover: register, login, refreshTokens, logout, logoutByToken,
 * getProfile, and changePassword.
 *
 * Uses Drizzle ORM mock pattern (not raw query) matching the actual codebase.
 * Uses argon2 (not bcrypt) matching the actual password utility.
 */

import { AuthService } from '../../modules/auth/service';
import { db } from '../../config/database';
import * as jwt from '../../core/utils/jwt';
import * as password from '../../core/utils/password';
import * as tokenHash from '../../core/utils/tokenHash';
import { AppError } from '../../core/errors/AppError';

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
  },
}));

jest.mock('../../core/utils/jwt', () => ({
  generateAccessToken: jest.fn(() => 'mock-access-token'),
  generateRefreshToken: jest.fn(() => 'mock-refresh-token'),
  verifyRefreshToken: jest.fn(),
}));

jest.mock('../../core/utils/password', () => ({
  hashPassword: jest.fn(() => Promise.resolve('$argon2-hash')),
  verifyPassword: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('../../core/utils/tokenHash', () => ({
  hashToken: jest.fn((token: string) => `sha256-${token}`),
  verifyTokenHash: jest.fn(() => true),
}));

const mockedDb = db as any;
const mockedJwt = jwt as any;
const mockedPassword = password as any;

// ---------------------------------------------------------------------------
// Helper factories
// ---------------------------------------------------------------------------
declare const jest: any;

const mockTenant = (overrides: Record<string, unknown> = {}) => ({
  id: 'tenant-1',
  slug: 'acme',
  isActive: true,
  ...overrides,
});

const mockUser = (overrides: Record<string, unknown> = {}) => ({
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
  ...overrides,
});

// Helper to mock a chain of Drizzle calls and return a value
function mockChain(returnValues: any[]): void {
  // Reset all chain methods
  const chainMethods = [
    { fn: 'select', key: 'select' },
    { fn: 'from', key: 'from' },
    { fn: 'where', key: 'where' },
    { fn: 'limit', key: 'limit' },
  ];

  let current = mockedDb;
  for (const method of chainMethods) {
    current[method.fn] = jest.fn().mockReturnValue(current);
    current = current[method.fn];
  }

  // The last method in the chain should return the final value
  // For our pattern: db.select().from().where().limit() → resolved value
  const lastMethod = current;

  // Override limit to return the promise
  lastMethod.mockImplementation(() => {
    const val = returnValues.shift();
    return Promise.resolve(val);
  });
}

function resetMockChain(): void {
  mockedDb.select = jest.fn().mockReturnThis();
  mockedDb.select().from = jest.fn().mockReturnThis();
  mockedDb.select().from().where = jest.fn().mockReturnThis();
  mockedDb.select().from().where().limit = jest.fn().mockResolvedValue([]);
  mockedDb.insert = jest.fn().mockReturnThis();
  mockedDb.insert().values = jest.fn().mockReturnThis();
  mockedDb.insert().values().returning = jest.fn().mockResolvedValue([]);
  mockedDb.update = jest.fn().mockReturnThis();
  mockedDb.update().set = jest.fn().mockReturnThis();
  mockedDb.update().set().where = jest.fn().mockResolvedValue(undefined);
  mockedDb.delete = jest.fn().mockReturnThis();
  mockedDb.delete().where = jest.fn().mockResolvedValue(undefined);
}

// ---------------------------------------------------------------------------
// Test suite
// ---------------------------------------------------------------------------
describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetMockChain();
  });

  // =========================================================================
  // register
  // =========================================================================
  describe('register', () => {
    it('should successfully register a new user', async () => {
      // First select: find tenant by slug
      // Second select: check existing email
      // Insert: create user
      const chain1 = mockedDb.select().from().where().limit;
      chain1.mockResolvedValueOnce([mockTenant()]);
      chain1.mockResolvedValueOnce([]); // no existing user

      mockedDb.insert().values().returning.mockResolvedValueOnce([mockUser()]);

      const result = await AuthService.register({
        email: 'alice@example.com',
        password: 'Str0ng!Pass1',
        firstName: 'Alice',
        lastName: 'Smith',
        tenantSlug: 'acme',
      });

      expect(result.user.email).toBe('alice@example.com');
      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBe('mock-refresh-token');
      expect(mockedPassword.hashPassword).toHaveBeenCalledWith('Str0ng!Pass1');
    });

    it('should throw if the email is already registered in the tenant', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([mockTenant()])
        .mockResolvedValueOnce([{ id: 'existing-user' }]);

      await expect(
        AuthService.register({
          email: 'alice@example.com',
          password: 'Str0ng!Pass1',
          firstName: 'Alice',
          lastName: 'Smith',
          tenantSlug: 'acme',
        }),
      ).rejects.toThrow(/already exists/i);
    });

    it('should throw if the tenant is inactive', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([mockTenant({ isActive: false })]);

      await expect(
        AuthService.register({
          email: 'alice@example.com',
          password: 'Str0ng!Pass1',
          firstName: 'Alice',
          lastName: 'Smith',
          tenantSlug: 'acme',
        }),
      ).rejects.toThrow(/suspended/i);
    });

    it('should throw if the tenant slug does not exist', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      await expect(
        AuthService.register({
          email: 'alice@example.com',
          password: 'Str0ng!Pass1',
          firstName: 'Alice',
          lastName: 'Smith',
          tenantSlug: 'nonexistent',
        }),
      ).rejects.toThrow(/does not exist/i);
    });
  });

  // =========================================================================
  // login
  // =========================================================================
  describe('login', () => {
    it('should return tokens on successful login', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([mockTenant()])
        .mockResolvedValueOnce([mockUser()]);

      mockedDb.update().set().where.mockResolvedValue(undefined);
      mockedDb.delete().where.mockResolvedValue(undefined);
      mockedDb.insert().values().returning.mockResolvedValue([]);

      const result = await AuthService.login({
        email: 'alice@example.com',
        password: 'Str0ng!Pass1',
        tenantSlug: 'acme',
      });

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBe('mock-refresh-token');
      expect(mockedPassword.verifyPassword).toHaveBeenCalled();
    });

    it('should throw on wrong password', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([mockTenant()])
        .mockResolvedValueOnce([mockUser()]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(false);

      await expect(
        AuthService.login({
          email: 'alice@example.com',
          password: 'WrongPass!1',
          tenantSlug: 'acme',
        }),
      ).rejects.toThrow(/Invalid email or password/i);
    });

    it('should throw if the user account is inactive', async () => {
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([mockTenant()])
        .mockResolvedValueOnce([mockUser({ isActive: false })]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(true);

      await expect(
        AuthService.login({
          email: 'alice@example.com',
          password: 'Str0ng!Pass1',
          tenantSlug: 'acme',
        }),
      ).rejects.toThrow(/deactivated/i);
    });

    it('should throw if the tenant is not found', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      await expect(
        AuthService.login({
          email: 'alice@example.com',
          password: 'Str0ng!Pass1',
          tenantSlug: 'nonexistent',
        }),
      ).rejects.toThrow(/does not exist/i);
    });
  });

  // =========================================================================
  // refreshTokens
  // =========================================================================
  describe('refreshTokens', () => {
    it('should rotate tokens successfully', async () => {
      mockedJwt.verifyRefreshToken.mockReturnValueOnce({
        userId: 'user-1',
        tenantId: 'tenant-1',
        type: 'refresh',
      });

      // Lookup token hash in DB
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'rt-1', tokenHash: 'sha256-old', userId: 'user-1', expiresAt: new Date(Date.now() + 86400000) }]);

      // Fetch user for new access token
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'user-1', email: 'alice@example.com', role: 'member', tenantId: 'tenant-1' }]);

      mockedDb.delete().where.mockResolvedValue(undefined);
      mockedDb.insert().values().returning.mockResolvedValue([]);

      const result = await AuthService.refreshTokens('old-refresh-token');

      expect(result.accessToken).toBe('mock-access-token');
      expect(result.refreshToken).toBe('mock-refresh-token');
    });

    it('should throw if the refresh token is expired', async () => {
      mockedJwt.verifyRefreshToken.mockReturnValueOnce({
        userId: 'user-1',
        tenantId: 'tenant-1',
        type: 'refresh',
      });

      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ id: 'rt-1', tokenHash: 'sha256-old', userId: 'user-1', expiresAt: new Date('2020-01-01') }]);

      mockedDb.delete().where.mockResolvedValue(undefined);

      await expect(
        AuthService.refreshTokens('expired-token'),
      ).rejects.toThrow(/expired/i);
    });

    it('should throw if the refresh token is invalid', async () => {
      mockedJwt.verifyRefreshToken.mockImplementationOnce(() => {
        throw new Error('jwt malformed');
      });

      await expect(
        AuthService.refreshTokens('bad-token'),
      ).rejects.toThrow(/Invalid or expired/i);
    });

    it('should throw if the token hash is not found in DB', async () => {
      mockedJwt.verifyRefreshToken.mockReturnValueOnce({
        userId: 'user-1',
        tenantId: 'tenant-1',
        type: 'refresh',
      });

      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      await expect(
        AuthService.refreshTokens('unknown-token'),
      ).rejects.toThrow(/not recognised/i);
    });
  });

  // =========================================================================
  // logout
  // =========================================================================
  describe('logout', () => {
    it('should delete the refresh token successfully', async () => {
      mockedDb.delete().where.mockResolvedValue(undefined);

      const result = await AuthService.logout('some-token', 'user-1');

      expect(result.success).toBe(true);
      expect(mockedDb.delete).toHaveBeenCalled();
    });
  });

  // =========================================================================
  // logoutByToken
  // =========================================================================
  describe('logoutByToken', () => {
    it('should delete token using only token hash', async () => {
      mockedDb.delete().where.mockResolvedValue(undefined);

      const result = await AuthService.logoutByToken('some-token');

      expect(result.success).toBe(true);
    });
  });

  // =========================================================================
  // getProfile
  // =========================================================================
  describe('getProfile', () => {
    it('should return user profile without password', async () => {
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

      const result = await AuthService.getProfile('user-1');

      expect(result.email).toBe('alice@example.com');
      expect(result).not.toHaveProperty('passwordHash');
    });

    it('should throw if user is not found', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      await expect(
        AuthService.getProfile('nonexistent'),
      ).rejects.toThrow(/not found/i);
    });
  });

  // =========================================================================
  // changePassword
  // =========================================================================
  describe('changePassword', () => {
    it('should change password successfully', async () => {
      // First select: fetch current password hash
      // Second select: fetch password history (empty)
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ passwordHash: '$argon2-hash' }])
        .mockResolvedValueOnce([]); // no password history

      mockedDb.orderBy.mockReturnValueOnce({ limit: jest.fn().mockResolvedValue([]) });

      mockedPassword.verifyPassword.mockResolvedValueOnce(true);

      mockedDb.insert().values().returning.mockResolvedValue([]);
      mockedDb.update().set().where.mockResolvedValue(undefined);
      mockedDb.delete().where.mockResolvedValue(undefined);

      const result = await AuthService.changePassword('user-1', {
        currentPassword: 'OldPass!1',
        newPassword: 'NewStr0ng!Pass2',
      });

      expect(result.success).toBe(true);
      expect(mockedPassword.hashPassword).toHaveBeenCalledWith('NewStr0ng!Pass2');
    });

    it('should throw if current password is incorrect', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([{
        passwordHash: '$argon2-hash',
      }]);

      mockedPassword.verifyPassword.mockResolvedValueOnce(false);

      await expect(
        AuthService.changePassword('user-1', {
          currentPassword: 'WrongPass!1',
          newPassword: 'NewStr0ng!Pass2',
        }),
      ).rejects.toThrow(/incorrect/i);
    });

    it('should throw if new password is the same as current', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([{
        passwordHash: '$argon2-hash',
      }]);

      await expect(
        AuthService.changePassword('user-1', {
          currentPassword: 'SamePass!1',
          newPassword: 'SamePass!1',
        }),
      ).rejects.toThrow(/must differ/i);
    });

    it('should throw if user is not found', async () => {
      mockedDb.select().from().where().limit.mockResolvedValueOnce([]);

      await expect(
        AuthService.changePassword('nonexistent', {
          currentPassword: 'OldPass!1',
          newPassword: 'NewStr0ng!Pass2',
        }),
      ).rejects.toThrow(/not found/i);
    });

    it('should throw if new password was recently used (password history)', async () => {
      // First select: fetch current password hash
      mockedDb.select().from().where().limit
        .mockResolvedValueOnce([{ passwordHash: '$argon2-hash' }]);

      // Second select: fetch password history (one old password that matches)
      mockedDb.orderBy.mockReturnValueOnce({
        limit: jest.fn().mockResolvedValue([{ passwordHash: '$old-argon2-hash' }]),
      });

      mockedPassword.verifyPassword
        .mockResolvedValueOnce(true) // current password correct
        .mockResolvedValueOnce(true); // new password matches old history entry

      await expect(
        AuthService.changePassword('user-1', {
          currentPassword: 'OldPass!1',
          newPassword: 'Old reused password',
        }),
      ).rejects.toThrow(/used recently/i);
    });
  });
});
