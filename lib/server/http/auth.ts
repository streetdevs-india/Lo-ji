import { cookies } from 'next/headers';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { cookieOptions, toAuthUser, verifyToken } from '../utils/jwt';
import { AuthUser } from '../types/auth';

function pickToken(headerAuth: string | null, cookieName: string, cookieStore: Awaited<ReturnType<typeof cookies>>) {
  const fromCookie = cookieStore.get(cookieName)?.value;
  if (fromCookie) return fromCookie;
  if (headerAuth?.startsWith('Bearer ')) return headerAuth.slice(7);
  return null;
}

async function loadUser(
  token: string,
  allowedRoles?: UserRole[],
): Promise<AuthUser> {
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw new AppError('Invalid or expired session', 401, ErrorCodes.UNAUTHORIZED);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, role: true, status: true },
  });

  if (!user || user.status === 'DISABLED' || user.status === 'BLOCKED') {
    throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new AppError('Insufficient permissions', 403, ErrorCodes.FORBIDDEN);
  }

  return toAuthUser({
    sub: user.id,
    role: user.role,
    outletId: payload.outletId,
    outletAdminId: payload.outletAdminId,
  });
}

export async function requireCustomer(req: Request): Promise<AuthUser> {
  const cookieStore = await cookies();
  const token = pickToken(req.headers.get('authorization'), env.cookieName, cookieStore);
  if (!token) throw new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED);
  // Customer cookie only — do not allow outlet/admin roles on customer APIs
  return loadUser(token, [UserRole.CUSTOMER]);
}

export async function optionalCustomer(req: Request): Promise<AuthUser | null> {
  try {
    return await requireCustomer(req);
  } catch {
    return null;
  }
}

export async function requireAdmin(req: Request): Promise<AuthUser> {
  const cookieStore = await cookies();
  const token = pickToken(req.headers.get('authorization'), env.adminCookieName, cookieStore);
  if (!token) throw new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED);
  return loadUser(token, [UserRole.ADMIN, UserRole.MANAGER, UserRole.SUPER_ADMIN]);
}

export async function requireOutlet(req: Request): Promise<AuthUser> {
  const cookieStore = await cookies();
  const token = pickToken(req.headers.get('authorization'), env.outletCookieName, cookieStore);
  if (!token) throw new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED);

  const user = await loadUser(token, [UserRole.OUTLET_ADMIN, UserRole.SUPER_ADMIN]);

  // Always re-check ACTIVE assignment from DB so revoked links cannot use a stale JWT outletId.
  if (user.role === UserRole.OUTLET_ADMIN) {
    const link = user.outletId
      ? await prisma.outletAdmin.findFirst({
          where: {
            userId: user.id,
            outletId: user.outletId,
            status: 'ACTIVE',
          },
          select: { id: true, outletId: true },
        })
      : await prisma.outletAdmin.findFirst({
          where: { userId: user.id, status: 'ACTIVE' },
          select: { id: true, outletId: true },
          orderBy: { createdAt: 'asc' },
        });
    if (!link) {
      throw new AppError('Outlet assignment not found', 403, ErrorCodes.FORBIDDEN);
    }
    user.outletId = link.outletId;
    user.outletAdminId = link.id;
  }

  return user;
}

export async function requirePermission(user: AuthUser, moduleKey: string) {
  if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.ADMIN) return;

  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { permissions: true },
  });
  const perms = (row?.permissions as string[] | null) ?? [];
  if (!perms.includes(moduleKey) && !perms.includes('*')) {
    throw new AppError('Module access denied', 403, ErrorCodes.FORBIDDEN);
  }
}

export async function setAuthCookie(
  kind: 'customer' | 'admin' | 'outlet',
  token: string,
) {
  const cookieStore = await cookies();
  const name =
    kind === 'admin'
      ? env.adminCookieName
      : kind === 'outlet'
        ? env.outletCookieName
        : env.cookieName;

  cookieStore.set(name, token, cookieOptions());
}

export async function clearAuthCookie(kind: 'customer' | 'admin' | 'outlet') {
  const cookieStore = await cookies();
  const name =
    kind === 'admin'
      ? env.adminCookieName
      : kind === 'outlet'
        ? env.outletCookieName
        : env.cookieName;

  cookieStore.set(name, '', { ...cookieOptions(), maxAge: 0 });
}
