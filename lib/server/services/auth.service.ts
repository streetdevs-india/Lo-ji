import { OtpPurpose, UserRole } from '@prisma/client';
import { prisma } from '../models/prisma';
import { requestOtp, verifyOtp } from './otp.service';
import { claimWelcomeCoupon } from './coupon.service';
import {
  buildClickToChatUrl,
  sendWhatsAppMessage,
} from '../integrations/whatsapp/client';
import { hashSecret, normalizeMobile, verifySecret } from '../utils/crypto';
import { AppError, ErrorCodes } from '../utils/errors';
import { signToken } from '../utils/jwt';
import { createInAppNotification } from './notification.service';

export async function customerRequestOtp(input: {
  mobile: string;
  purpose?: OtpPurpose;
  ipAddress?: string;
}) {
  return requestOtp({
    mobile: input.mobile,
    purpose: input.purpose ?? 'LOGIN',
    ipAddress: input.ipAddress,
  });
}

export async function customerVerifyOtp(input: {
  mobile: string;
  otp: string;
  purpose?: OtpPurpose;
  fullName?: string;
}) {
  const purpose = input.purpose ?? 'LOGIN';
  const { mobile } = await verifyOtp({
    mobile: input.mobile,
    otp: input.otp,
    purpose,
  });

  let user = await prisma.user.findUnique({ where: { mobile } });
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        mobile,
        fullName: input.fullName ?? null,
        role: UserRole.CUSTOMER,
        status: 'ACTIVE',
        isMobileVerified: true,
        lastLoginAt: new Date(),
      },
    });
  } else {
    if (user.status === 'BLOCKED' || user.status === 'DISABLED') {
      throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
    }
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        isMobileVerified: true,
        lastLoginAt: new Date(),
        ...(input.fullName && !user.fullName ? { fullName: input.fullName } : {}),
      },
    });
  }

  let welcomeClaim = null;
  if (isNewUser) {
    welcomeClaim = await claimWelcomeCoupon(user.id);
  }

  const verifiedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const displayName = user.fullName ?? 'Customer';

  // WhatsApp notify only on first signup — not on every login
  if (isNewUser) {
    void sendWhatsAppMessage({
      mobile,
      userId: user.id,
      messageType: 'NEW_USER_VERIFIED',
      payload: {
        name: displayName,
        mobile,
        time: verifiedAt,
        status: 'VERIFIED',
      },
    });
  }

  await createInAppNotification({
    userId: user.id,
    type: 'SYSTEM',
    title: isNewUser ? 'Welcome to REDEEM' : 'Signed in successfully',
    body: isNewUser
      ? 'Your mobile number is verified. Explore coupons and save more.'
      : 'Welcome back to REDEEM.',
  });

  const token = signToken({ sub: user.id, role: user.role });
  const clickToChatUrl = isNewUser
    ? buildClickToChatUrl({
        name: displayName,
        mobile,
        status: 'VERIFIED',
        verifiedAt,
      })
    : null;

  return {
    token,
    user: sanitizeUser(user),
    isNewUser,
    welcomeCoupon: welcomeClaim,
    whatsapp: clickToChatUrl
      ? {
          clickToChatUrl,
          apiEnabled: false,
        }
      : null,
  };
}

export async function adminLogin(input: {
  email?: string;
  mobile?: string;
  password: string;
}) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        input.email ? { email: input.email.toLowerCase() } : undefined,
        input.mobile ? { mobile: normalizeMobile(input.mobile) } : undefined,
      ].filter(Boolean) as Array<{ email: string } | { mobile: string }>,
      role: { in: [UserRole.ADMIN, UserRole.MANAGER, UserRole.SUPER_ADMIN] },
    },
  });

  if (!user || !user.passwordHash) {
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  const ok = await verifySecret(user.passwordHash, input.password);
  if (!ok) {
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signToken({ sub: user.id, role: user.role });
  return { token, user: sanitizeUser(user) };
}

export async function outletLogin(input: {
  email?: string;
  mobile?: string;
  password: string;
}) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [
        input.email ? { email: input.email.toLowerCase() } : undefined,
        input.mobile ? { mobile: normalizeMobile(input.mobile) } : undefined,
      ].filter(Boolean) as Array<{ email: string } | { mobile: string }>,
      role: UserRole.OUTLET_ADMIN,
    },
  });

  if (!user || !user.passwordHash) {
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  const ok = await verifySecret(user.passwordHash, input.password);
  if (!ok) {
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  const link = await prisma.outletAdmin.findFirst({
    where: { userId: user.id, status: 'ACTIVE' },
    include: { outlet: true },
  });

  if (!link) {
    throw new AppError('No active outlet assignment', 403, ErrorCodes.FORBIDDEN);
  }

  if (link.outlet.status === 'SUSPENDED') {
    throw new AppError('Outlet is suspended', 403, ErrorCodes.OUTLET_SUSPENDED);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signToken({
    sub: user.id,
    role: user.role,
    outletId: link.outletId,
    outletAdminId: link.id,
  });

  return {
    token,
    user: sanitizeUser(user),
    outlet: {
      id: link.outlet.id,
      businessName: link.outlet.businessName,
      status: link.outlet.status,
    },
  };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('User not found', 404, ErrorCodes.USER_NOT_FOUND);
  return sanitizeUser(user);
}

export async function createPasswordUser(input: {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  role: UserRole;
  permissions?: string[];
}) {
  const passwordHash = await hashSecret(input.password);
  return prisma.user.create({
    data: {
      fullName: input.fullName,
      email: input.email.toLowerCase(),
      mobile: normalizeMobile(input.mobile),
      passwordHash,
      role: input.role,
      status: 'ACTIVE',
      isMobileVerified: true,
      isEmailVerified: true,
      permissions: input.permissions ?? [],
    },
  });
}

export function sanitizeUser(user: {
  id: string;
  fullName: string | null;
  mobile: string;
  email: string | null;
  role: UserRole;
  status: string;
  isMobileVerified: boolean;
  isEmailVerified: boolean;
  profileImage: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  permissions?: unknown;
}) {
  return {
    id: user.id,
    fullName: user.fullName,
    mobile: user.mobile,
    email: user.email,
    role: user.role,
    status: user.status,
    isMobileVerified: user.isMobileVerified,
    isEmailVerified: user.isEmailVerified,
    profileImage: user.profileImage,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    permissions: user.permissions ?? undefined,
  };
}
