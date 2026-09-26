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

export function cookieOptions(maxAgeSeconds = 7 * 24 * 60 * 60) {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? ('none' as const) : ('lax' as const),
    domain: env.isProd ? env.cookieDomain : undefined,
    maxAge: maxAgeSeconds,
    path: '/',
  };
}
