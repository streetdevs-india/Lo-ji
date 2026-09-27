import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { AuthUser } from '../types/auth';

export type JwtPayload = {
  sub: string;
  role: UserRole;
  outletId?: string;
  outletAdminId?: string;
};

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, env.jwtSecret) as JwtPayload;
}

export function toAuthUser(payload: JwtPayload): AuthUser {
  return {
    id: payload.sub,
    role: payload.role,
    outletId: payload.outletId,
    outletAdminId: payload.outletAdminId,
  };
}

/**
 * Host-only cookies on Render (no Domain=localhost).
 * Same-site API on lo-ji.onrender.com → SameSite=Lax + Secure in prod.
 */
export function cookieOptions(maxAgeSeconds = 7 * 24 * 60 * 60) {
  const raw = (env.cookieDomain || '').trim()
  const domain =
    env.isProd &&
    raw &&
    raw !== 'localhost' &&
    !raw.endsWith('.localhost')
      ? raw
      : undefined

  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeSeconds,
    ...(domain ? { domain } : {}),
  }
}
