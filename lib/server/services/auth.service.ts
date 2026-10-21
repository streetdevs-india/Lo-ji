import { createHash } from 'crypto';
import { OtpPurpose, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../models/prisma';
import { verifyWidgetAccessToken } from '../integrations/msg91/client';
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
import {
  assertLoginAllowed,
  clearLoginFailures,
  recordLoginFailure,
} from '../utils/login-guard';

/** OTP lookup key for email-channel signup (account not created yet). */
function syntheticMobileFromEmail(email: string, salt = 0): string {
  const hex = createHash('sha256')
    .update(`${email.toLowerCase()}:${salt}`)
    .digest('hex');
  const n = BigInt('0x' + hex.slice(0, 12)) % BigInt(10_000_000_000);
  let s = n.toString().padStart(10, '0');
  if (s[0] < '6') s = `6${s.slice(1)}`;
  return normalizeMobile(s);
}

export async function customerRequestOtp(input: {
  mobile: string;
  purpose?: OtpPurpose;
  ipAddress?: string;
  email?: string | null;
  fullName?: string | null;
}) {
  return requestOtp({
    mobile: input.mobile,
    purpose: input.purpose ?? 'LOGIN',
    ipAddress: input.ipAddress,
    email: input.email,
    fullName: input.fullName,
    // Phone API must never email OTP — SMS / MSG91 widget only
    smsOnly: true,
  });
}

async function completeCustomerMobileAuth(input: {
  mobile: string;
  fullName?: string;
  email?: string | null;
}) {
  const mobile = normalizeMobile(input.mobile);
  const email = input.email?.trim().toLowerCase() || null;

  async function assertEmailAvailable() {
    if (!email) return;
    const taken = await prisma.user.findFirst({
      where: { email, NOT: { mobile } },
      select: { id: true },
    });
    if (taken) {
      throw new AppError(
        'This email is already linked to another account',
        409,
        ErrorCodes.CONFLICT,
      );
    }
  }

  let user = await prisma.user.findUnique({ where: { mobile } });
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    await assertEmailAvailable();
    user = await prisma.user.create({
      data: {
        mobile,
        fullName: input.fullName ?? null,
        email,
        isEmailVerified: Boolean(email),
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
    // Returning user: never fail OTP login on email conflict — attach only if free + empty
    let emailToAttach: string | null = null;
    if (email && !user.email) {
      const taken = await prisma.user.findFirst({
        where: { email, NOT: { mobile } },
        select: { id: true },
      });
      if (!taken) emailToAttach = email;
    }
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        isMobileVerified: true,
        lastLoginAt: new Date(),
        ...(input.fullName && !user.fullName ? { fullName: input.fullName } : {}),
        ...(emailToAttach
          ? { email: emailToAttach, isEmailVerified: true }
          : {}),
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

export async function customerVerifyOtp(input: {
  mobile: string;
  otp: string;
  purpose?: OtpPurpose;
  fullName?: string;
  email?: string | null;
}) {
  const purpose = input.purpose ?? 'LOGIN';
  const { mobile } = await verifyOtp({
    mobile: input.mobile,
    otp: input.otp,
    purpose,
  });
  return completeCustomerMobileAuth({
    mobile,
    fullName: input.fullName,
    email: input.email,
  });
}

export async function customerVerifyMsg91Widget(input: {
  mobile: string;
  msg91AccessToken: string;
  purpose?: OtpPurpose;
  fullName?: string;
  email?: string | null;
}) {
  const expected = normalizeMobile(input.mobile);
  let verified;
  try {
    verified = await verifyWidgetAccessToken(input.msg91AccessToken);
  } catch (e) {
    throw new AppError(
      e instanceof Error ? e.message : 'OTP verification failed',
      400,
      ErrorCodes.INVALID_REQUEST,
    );
  }
  const fromToken = normalizeMobile(verified.identifier);
  if (fromToken !== expected) {
    throw new AppError(
      'Verified mobile does not match the number you entered',
      400,
      ErrorCodes.INVALID_REQUEST,
    );
  }

  return completeCustomerMobileAuth({
    mobile: expected,
    fullName: input.fullName,
    email: input.email,
  });
}

export function getMsg91WidgetPublicConfig() {
  if (!env.msg91WidgetEnabled) {
    return { enabled: false as const };
  }
  const serverVerifyReady = Boolean(env.msg91.authKey || env.msg91.apiKey);
  return {
    enabled: true as const,
    widgetId: env.msg91.widgetId,
    tokenAuth: env.msg91.widgetTokenAuth,
    serverVerifyReady,
  };
}

export async function customerRequestEmailSignupOtp(input: {
  fullName: string;
  email: string;
  mobile: string;
  ipAddress?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email already registered', 409, ErrorCodes.CONFLICT);
  }

  const mobile = normalizeMobile(input.mobile);
  const mobileTaken = await prisma.user.findUnique({
    where: { mobile },
    select: { id: true },
  });
  if (mobileTaken) {
    throw new AppError(
      'This mobile is already registered — use phone login or another number',
      409,
      ErrorCodes.CONFLICT,
    );
  }

  // Stable OTP key for email channel (before account exists)
  const otpKey = syntheticMobileFromEmail(email, 0);
  return requestOtp({
    mobile: otpKey,
    purpose: 'SIGNUP',
    email,
    fullName: input.fullName,
    ipAddress: input.ipAddress,
    emailOnly: true,
  });
}

export async function customerRegisterWithEmail(input: {
  fullName: string;
  email: string;
  mobile: string;
  password: string;
  otp: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email already registered', 409, ErrorCodes.CONFLICT);
  }

  const mobile = normalizeMobile(input.mobile);
  if (mobile.length < 12) {
    throw new AppError('Invalid mobile number', 400, ErrorCodes.INVALID_REQUEST);
  }
  const mobileTaken = await prisma.user.findUnique({
    where: { mobile },
    select: { id: true },
  });
  if (mobileTaken) {
    throw new AppError(
      'This mobile is already registered — use phone login or another number',
      409,
      ErrorCodes.CONFLICT,
    );
  }

  await verifyOtp({
    mobile: syntheticMobileFromEmail(email, 0),
    otp: input.otp,
    purpose: 'SIGNUP',
  });

  const passwordHash = await hashSecret(input.password);

  const user = await prisma.user.create({
    data: {
      mobile,
      email,
      fullName: input.fullName.trim(),
      passwordHash,
      role: UserRole.CUSTOMER,
      status: 'ACTIVE',
      isEmailVerified: true,
      isMobileVerified: false,
      lastLoginAt: new Date(),
    },
  });

  const welcomeClaim = await claimWelcomeCoupon(user.id);

  await createInAppNotification({
    userId: user.id,
    type: 'SYSTEM',
    title: 'Welcome to Lo-ji',
    body: 'Your email account is ready. Explore coupons and save more.',
  });

  const token = signToken({ sub: user.id, role: user.role });
  const verifiedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const clickToChatUrl = buildClickToChatUrl({
    name: user.fullName ?? input.fullName,
    mobile: user.mobile,
    status: 'VERIFIED',
    verifiedAt,
  });

  void sendWhatsAppMessage({
    mobile: user.mobile,
    userId: user.id,
    messageType: 'NEW_USER_VERIFIED',
    payload: {
      name: user.fullName ?? input.fullName,
      mobile: user.mobile,
      email,
      time: verifiedAt,
      status: 'VERIFIED',
    },
  });

  return {
    token,
    user: sanitizeUser(user),
    isNewUser: true,
    welcomeCoupon: welcomeClaim,
    whatsapp: {
      clickToChatUrl,
      apiEnabled: false,
    },
  };
}

export async function customerLoginWithEmail(input: {
  email: string;
  password: string;
}) {
  const email = input.email.trim().toLowerCase();
  assertLoginAllowed('customer-email', email, { maxFails: 8 });

  const found = await prisma.user.findFirst({
    where: {
      email,
      role: UserRole.CUSTOMER,
    },
  });

  if (!found || !found.passwordHash) {
    recordLoginFailure('customer-email', email, { maxFails: 8 });
    throw new AppError('Invalid email or password', 401, ErrorCodes.UNAUTHORIZED);
  }

  const ok = await verifySecret(found.passwordHash, input.password);
  if (!ok) {
    recordLoginFailure('customer-email', email, { maxFails: 8 });
    throw new AppError('Invalid email or password', 401, ErrorCodes.UNAUTHORIZED);
  }

  if (found.status === 'BLOCKED' || found.status === 'DISABLED') {
    throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
  }

  clearLoginFailures('customer-email', email);

  const user = await prisma.user.update({
    where: { id: found.id },
    data: { lastLoginAt: new Date(), isEmailVerified: true },
  });

  await createInAppNotification({
    userId: user.id,
    type: 'SYSTEM',
    title: 'Signed in successfully',
    body: 'Welcome back to Lo-ji.',
  });

  const token = signToken({ sub: user.id, role: user.role });
  return {
    token,
    user: sanitizeUser(user),
    isNewUser: false,
    welcomeCoupon: null,
    whatsapp: null,
  };
}

export async function adminLogin(input: {
  email?: string;
  mobile?: string;
  password: string;
}) {
  const idKey = (input.email || input.mobile || 'unknown').toLowerCase();
  assertLoginAllowed('admin', idKey, { maxFails: 5, lockMs: 30 * 60_000 });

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
    recordLoginFailure('admin', idKey, { maxFails: 5, lockMs: 30 * 60_000 });
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  const ok = await verifySecret(user.passwordHash, input.password);
  if (!ok) {
    recordLoginFailure('admin', idKey, { maxFails: 5, lockMs: 30 * 60_000 });
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
  }

  clearLoginFailures('admin', idKey);

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  // Shorter session for admin (12h) — still uses JWT_EXPIRES_IN if shorter
  const token = signToken({ sub: user.id, role: user.role });
  return { token, user: sanitizeUser(user) };
}

export async function outletLogin(input: {
  email?: string;
  outletId?: string;
  mobile?: string;
  password: string;
}) {
  const outletIdRaw = (input.outletId || '').trim();
  const emailRaw = (input.email || '').trim();
  const looksLikeEmail = emailRaw.includes('@');
  // Prefer explicit Outlet ID (codePrefix). Do not treat outlet codes as email.
  const codePrefixLogin =
    outletIdRaw && !outletIdRaw.includes('@')
      ? outletIdRaw
      : !looksLikeEmail && emailRaw && !emailRaw.includes('@')
        ? emailRaw
        : '';

  const idKey = (
    codePrefixLogin ||
    emailRaw ||
    input.mobile ||
    'unknown'
  ).toLowerCase();
  assertLoginAllowed('outlet', idKey, { maxFails: 6, lockMs: 20 * 60_000 });

  let user =
    looksLikeEmail || input.mobile
      ? await prisma.user.findFirst({
          where: {
            OR: [
              looksLikeEmail
                ? { email: emailRaw.toLowerCase() }
                : undefined,
              input.mobile
                ? { mobile: normalizeMobile(input.mobile) }
                : undefined,
            ].filter(Boolean) as Array<{ email: string } | { mobile: string }>,
            role: UserRole.OUTLET_ADMIN,
          },
        })
      : null;

  let preferredOutletId: string | undefined;

  // Login with public Outlet ID (codePrefix), e.g. LJ-PDD001 / LJ-VA001
  if (codePrefixLogin) {
    const outlet = await prisma.outlet.findFirst({
      where: {
        codePrefix: { equals: codePrefixLogin, mode: 'insensitive' },
      },
    });
    if (!outlet) {
      recordLoginFailure('outlet', idKey, { maxFails: 6, lockMs: 20 * 60_000 });
      throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
    }
    if (outlet.status !== 'ACTIVE') {
      throw new AppError(
        outlet.status === 'REJECTED'
          ? 'Outlet application was rejected'
          : outlet.status === 'PENDING'
            ? 'Outlet is still pending approval'
            : 'Outlet is not active',
        403,
        ErrorCodes.FORBIDDEN,
      );
    }
    preferredOutletId = outlet.id;
    const linkForOutlet = await prisma.outletAdmin.findFirst({
      where: { outletId: outlet.id, status: 'ACTIVE' },
      include: { user: true },
    });
    if (!linkForOutlet?.user || linkForOutlet.user.role !== UserRole.OUTLET_ADMIN) {
      recordLoginFailure('outlet', idKey, { maxFails: 6, lockMs: 20 * 60_000 });
      throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
    }
    // When logging in with Outlet ID, always bind that outlet — even if the
    // same email also admins other outlets (email login would otherwise pick first).
    user = linkForOutlet.user;
  }

  if (!user || !user.passwordHash) {
    recordLoginFailure('outlet', idKey, { maxFails: 6, lockMs: 20 * 60_000 });
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  const ok = await verifySecret(user.passwordHash, input.password);
  if (!ok) {
    recordLoginFailure('outlet', idKey, { maxFails: 6, lockMs: 20 * 60_000 });
    throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is not active', 403, ErrorCodes.FORBIDDEN);
  }

  const link = preferredOutletId
    ? await prisma.outletAdmin.findFirst({
        where: {
          userId: user.id,
          outletId: preferredOutletId,
          status: 'ACTIVE',
        },
        include: { outlet: true },
      })
    : await prisma.outletAdmin.findFirst({
        where: { userId: user.id, status: 'ACTIVE' },
        include: { outlet: true },
        orderBy: { createdAt: 'asc' },
      });

  if (!link) {
    throw new AppError('No active outlet assignment', 403, ErrorCodes.FORBIDDEN);
  }

  if (link.outlet.status === 'SUSPENDED') {
    throw new AppError('Outlet is suspended', 403, ErrorCodes.OUTLET_SUSPENDED);
  }

  if (link.outlet.status !== 'ACTIVE') {
    throw new AppError(
      'Outlet is not active — pending or rejected outlets cannot login',
      403,
      ErrorCodes.FORBIDDEN,
    );
  }

  clearLoginFailures('outlet', idKey);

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
      codePrefix: link.outlet.codePrefix,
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
