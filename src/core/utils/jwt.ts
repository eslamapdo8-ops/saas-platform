/**
 * JWT token generation and verification utilities for the SaaS platform.
 *
 * Provides typed helper functions for creating and validating access tokens
 * and refresh tokens, keeping the signing/verification logic centralised so
 * that changes to secret or expiry configuration only need to be made here.
 */

import jwt, { JwtPayload } from 'jsonwebtoken';
import env from '../../config/env';

// ─── Payload Types ──────────────────────────────────────────────────────────

/** Data encoded inside an access token. */
export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: string;
  tenantId: string;
  type: 'access';
  iat?: number;
  exp?: number;
}

/** Data encoded inside a refresh token. */
export interface RefreshTokenPayload {
  userId: string;
  tenantId: string;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

// ─── Access Token ───────────────────────────────────────────────────────────

/**
 * Generates a signed JWT access token.
 *
 * @param payload - Claims to embed in the token.
 * @returns The signed JWT string.
 */
export function generateAccessToken(
  payload: Omit<AccessTokenPayload, 'iat' | 'exp' | 'type'>,
): string {
  return jwt.sign({ ...payload, type: 'access' }, env.JWT_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRY as any,
    issuer: 'saas-platform',
    subject: payload.userId,
  });
}

/**
 * Verifies and decodes a JWT access token.
 *
 * @param token - The raw JWT string.
 * @returns The decoded payload.
 * @throws {JsonWebTokenError} If the token is invalid or expired.
 */
export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: 'saas-platform',
  }) as AccessTokenPayload;
  return decoded;
}

// ─── Refresh Token ──────────────────────────────────────────────────────────

/**
 * Generates a signed JWT refresh token.
 *
 * Refresh tokens include a discriminating `type: 'refresh'` claim so that
 * they can be distinguished from access tokens during verification.
 *
 * @param payload - Claims to embed in the token.
 * @returns The signed JWT string.
 */
export function generateRefreshToken(
  payload: Omit<RefreshTokenPayload, 'iat' | 'exp' | 'type'>,
): string {
  return jwt.sign({ ...payload, type: 'refresh' }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRY as any,
    issuer: 'saas-platform',
    subject: payload.userId,
    jwtid: crypto.randomUUID(),
  });
}

/**
 * Verifies and decodes a JWT refresh token.
 *
 * Rejects tokens that do not carry `type: 'refresh'` to prevent refresh
 * tokens from being accepted where access tokens are expected.
 *
 * @param token - The raw JWT string.
 * @returns The decoded payload.
 * @throws {JsonWebTokenError} If the token is invalid, expired, or not a refresh token.
 */
export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
    issuer: 'saas-platform',
  }) as JwtPayload & {
    type?: string;
  };

  if (decoded.type !== 'refresh') {
    throw new jwt.JsonWebTokenError(
      'Invalid token type: expected a refresh token.',
    );
  }

  return decoded as RefreshTokenPayload;
}

export default {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
};
