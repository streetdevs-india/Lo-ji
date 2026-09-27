import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { hashSecret, normalizeMobile, parsePagination, slugify } from '../utils/crypto';
import { Prisma, OutletStatus } from '@prisma/client';

export async function writeAuditLog(input: {
  adminId?: string;
  action: string;
  module: string;
  entityType?: string;
  entityId?: string;
  description?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}) {
  return prisma.auditLog.create({
    data: {
      adminId: input.adminId,
      action: input.action,
      module: input.module,
      entityType: input.entityType,
      entityId: input.entityId,
      description: input.description,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      metadata: input.metadata as Prisma.InputJsonValue,
    },
  });
}

function dateRange(filter?: string, from?: string, to?: string) {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  switch (filter) {
    case 'TODAY':
      return { gte: start, lte: now };
    case '7_DAYS':
      return { gte: new Date(now.getTime() - 7 * 86400000), lte: now };
    case '30_DAYS':
      return { gte: new Date(now.getTime() - 30 * 86400000), lte: now };
    case 'THIS_MONTH': {
      const m = new Date(now.getFullYear(), now.getMonth(), 1);
      return { gte: m, lte: now };
    }
    case 'CUSTOM':
      return {
        gte: from ? new Date(from) : new Date(now.getTime() - 30 * 86400000),
        lte: to ? new Date(to) : now,
      };
    default:
      return { gte: new Date(now.getTime() - 30 * 86400000), lte: now };
  }
}

export async function getAdminDashboard(rangeFilter = '30_DAYS') {
  const range = dateRange(rangeFilter);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    totalUsers,
    activeUsers,
    newUsers,
    totalOutlets,
    activeOutlets,
    totalCoupons,
    activeCoupons,
    claims,
    redemptions,
    activeMemberships,
    membershipRevenue,
    todayRedemptions,
    todayNewUsers,
    todayClaims,
    pendingApplications,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'CUSTOMER' } }),
    prisma.user.count({ where: { role: 'CUSTOMER', status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'CUSTOMER', createdAt: range } }),
    prisma.outlet.count(),
    prisma.outlet.count({ where: { status: 'ACTIVE' } }),
    prisma.coupon.count(),
    prisma.coupon.count({ where: { status: 'ACTIVE' } }),
    prisma.couponClaim.count({ where: { claimedAt: range } }),
    prisma.redemption.count({ where: { status: 'SUCCESSFUL', redeemedAt: range } }),
    prisma.userMembership.count({ where: { status: 'ACTIVE' } }),
    prisma.payment.aggregate({
      where: { status: 'SUCCESS', paidAt: range },
      _sum: { amount: true },
    }),
    prisma.redemption.count({
      where: { status: 'SUCCESSFUL', redeemedAt: { gte: todayStart } },
    }),
    prisma.user.count({
      where: { role: 'CUSTOMER', createdAt: { gte: todayStart } },
    }),
    prisma.couponClaim.count({ where: { claimedAt: { gte: todayStart } } }),
    prisma.outletApplication.count({ where: { status: 'PENDING' } }),
  ]);

  const redemptionRate = claims > 0 ? Number(((redemptions / claims) * 100).toFixed(2)) : 0;

  return {
    totalUsers,
    activeUsers,
    newUsers,
    totalOutlets,
    activeOutlets,
    totalCoupons,
    activeCoupons,
    couponClaims: claims,
    couponRedemptions: redemptions,
    redemptionRate,
    activeMemberships,
    membershipRevenue: membershipRevenue._sum.amount ?? 0,
    todayRedemptions,
    todayNewUsers,
    todayClaims,
    pendingApplications,
  };
}

export async function listUsers(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const where: Prisma.UserWhereInput = {
    role: 'CUSTOMER',
    ...(query.status ? { status: String(query.status) as never } : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { mobile: { contains: search } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        mobile: true,
        email: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        isMobileVerified: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return { items, page, limit, total };
}

export async function updateUserStatus(adminId: string, userId: string, status: string) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: { status: status as never },
    select: { id: true, status: true, fullName: true, mobile: true },
  });

  await writeAuditLog({
    adminId,
    action: 'USER_STATUS_UPDATED',
    module: 'USERS',
    entityType: 'User',
    entityId: userId,
    description: `User status set to ${status}`,
  });

  return user;
}

export async function listOutletsAdmin(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const where: Prisma.OutletWhereInput = {
    ...(query.status ? { status: String(query.status) as never } : {}),
    ...(query.search
      ? {
          OR: [
            { businessName: { contains: String(query.search), mode: 'insensitive' } },
            { city: { contains: String(query.search), mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.outlet.findMany({
      where,
      include: { category: true, brand: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.outlet.count({ where }),
  ]);

  return { items, page, limit, total };
}

export async function updateOutletStatus(
  adminId: string,
  outletId: string,
  status: OutletStatus,
) {
  const outlet = await prisma.outlet.update({
    where: { id: outletId },
    data: { status },
  });

  await writeAuditLog({
    adminId,
    action: 'OUTLET_STATUS_UPDATED',
    module: 'OUTLETS',
    entityType: 'Outlet',
    entityId: outletId,
    description: `Outlet status set to ${status}`,
  });

  return outlet;
}

export async function createOutletApplication(input: {
  businessName: string
  ownerName: string
  mobile: string
  email: string
  password: string
  city: string
  address: string
  description?: string | null
  discount?: string | number | null
  specialDiscount?: string | number | null
  specialDiscountUntil?: string | null
  state?: string | null
  pincode?: string | null
  images?: Array<{ name: string; type?: string; size?: number }> | null
  openingInfo?: {
    days?: string
    open?: string
    close?: string
    note?: string
    discountPercent?: string | number
    specialDiscount?: string | number
    specialDiscountUntil?: string
  } | null
}) {
  const mobile = input.mobile.replace(/\D/g, '')
  const email = String(input.email).trim().toLowerCase()
  if (!email) {
    throw new AppError('Email is required for outlet login', 400, ErrorCodes.INVALID_REQUEST)
  }
  if (!input.password || input.password.length < 8) {
    throw new AppError('Password must be at least 8 characters', 400, ErrorCodes.INVALID_REQUEST)
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } })
  if (existingEmail && existingEmail.role === 'OUTLET_ADMIN') {
    throw new AppError('This email is already registered as an outlet', 409, ErrorCodes.CONFLICT)
  }

  const discountRaw =
    input.discount ?? input.openingInfo?.discountPercent ?? null
  const specialRaw =
    input.specialDiscount ?? input.openingInfo?.specialDiscount ?? null
  const specialUntil =
    input.specialDiscountUntil?.trim() ||
    input.openingInfo?.specialDiscountUntil?.trim() ||
    null

  const discountNote =
    discountRaw != null && String(discountRaw).trim()
      ? `Regular discount: ${String(discountRaw).trim()}%`
      : null
  const specialNote =
    specialRaw != null && String(specialRaw).trim()
      ? `Special discount: ${String(specialRaw).trim()}%${
          specialUntil ? ` (valid until ${specialUntil})` : ''
        }`
      : null

  const description = [input.description?.trim(), discountNote, specialNote]
    .filter(Boolean)
    .join('\n')

  const passwordHash = await hashSecret(input.password)

  const openingInfo = {
    days: input.openingInfo?.days?.trim() || undefined,
    open: input.openingInfo?.open?.trim() || undefined,
    close: input.openingInfo?.close?.trim() || undefined,
    note: input.openingInfo?.note?.trim() || undefined,
    discountPercent:
      discountRaw != null && String(discountRaw).trim()
        ? String(discountRaw).trim()
        : undefined,
    specialDiscount:
      specialRaw != null && String(specialRaw).trim()
        ? String(specialRaw).trim()
        : undefined,
    specialDiscountUntil: specialUntil || undefined,
  }

  const images =
    input.images && input.images.length > 0
      ? input.images.map((img) => ({
          name: img.name,
          type: img.type,
          size: img.size,
        }))
      : undefined

  return prisma.outletApplication.create({
    data: {
      businessName: input.businessName.trim(),
      ownerName: input.ownerName.trim(),
      mobile,
      email,
      passwordHash,
      city: input.city.trim(),
      address: input.address.trim(),
      state: input.state?.trim() || null,
      pincode: input.pincode?.trim() || null,
      description: description || null,
      images: images ? (images as Prisma.InputJsonValue) : undefined,
      openingInfo: openingInfo as Prisma.InputJsonValue,
      status: 'PENDING',
    },
    select: {
      id: true,
      businessName: true,
      email: true,
      status: true,
      createdAt: true,
    },
  })
}

export async function approveOutletApplication(adminId: string, applicationId: string) {
  return prisma.$transaction(async (tx) => {
    const app = await tx.outletApplication.findUnique({ where: { id: applicationId } });
    if (!app) throw new AppError('Application not found', 404, ErrorCodes.NOT_FOUND);
    if (app.status !== 'PENDING') {
      throw new AppError('Application already reviewed', 409, ErrorCodes.CONFLICT);
    }

    const mobile = normalizeMobile(app.mobile);
    const loginEmail = (
      app.email?.trim() ||
      `outlet${mobile.slice(-10)}@loji.app`
    ).toLowerCase();
    const usedFallbackEmail = !app.email?.trim();
    const usedFallbackPassword = !app.passwordHash;
    const passwordHash =
      app.passwordHash || (await hashSecret(`Outlet@${mobile.slice(-4)}`));

    const imageList = Array.isArray(app.images)
      ? (app.images as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];

    const outlet = await tx.outlet.create({
      data: {
        businessName: app.businessName,
        ownerName: app.ownerName,
        mobile: app.mobile,
        email: loginEmail,
        categoryId: app.categoryId,
        address: app.address,
        city: app.city,
        state: app.state,
        pincode: app.pincode,
        description: app.description,
        logo: app.logo,
        coverImage: imageList[0] ?? null,
        openingInfo: (app.openingInfo as Prisma.InputJsonValue) ?? undefined,
        status: 'ACTIVE',
      },
    });

    // Reuse existing user by email or mobile (avoid unique constraint crashes)
    let adminUser = await tx.user.findFirst({
      where: {
        OR: [{ email: loginEmail }, { mobile }],
      },
    });

    if (adminUser) {
      adminUser = await tx.user.update({
        where: { id: adminUser.id },
        data: {
          fullName: app.ownerName,
          email: loginEmail,
          mobile,
          passwordHash,
          role: 'OUTLET_ADMIN',
          status: 'ACTIVE',
          isMobileVerified: true,
          isEmailVerified: true,
        },
      });
    } else {
      adminUser = await tx.user.create({
        data: {
          fullName: app.ownerName,
          mobile,
          email: loginEmail,
          passwordHash,
          role: 'OUTLET_ADMIN',
          status: 'ACTIVE',
          isMobileVerified: true,
          isEmailVerified: true,
        },
      });
    }

    await tx.outletAdmin.upsert({
      where: {
        outletId_userId: { outletId: outlet.id, userId: adminUser.id },
      },
      create: {
        outletId: outlet.id,
        userId: adminUser.id,
        status: 'ACTIVE',
      },
      update: { status: 'ACTIVE' },
    });

    // Persist email on application if it was missing
    const updated = await tx.outletApplication.update({
      where: { id: applicationId },
      data: {
        status: 'APPROVED',
        reviewedById: adminId,
        reviewedAt: new Date(),
        email: loginEmail,
        passwordHash: null,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId,
        action: 'OUTLET_APPROVED',
        module: 'OUTLET_APPLICATIONS',
        entityType: 'OutletApplication',
        entityId: applicationId,
        description: `Approved application for ${app.businessName}`,
        metadata: {
          outletId: outlet.id,
          outletAdminUserId: adminUser.id,
          loginEmail,
          usedFallbackEmail,
          usedFallbackPassword,
        },
      },
    });

    return {
      application: updated,
      outlet,
      outletAdminUserId: adminUser.id,
      login: {
        email: loginEmail,
        temporaryPassword: usedFallbackPassword
          ? `Outlet@${mobile.slice(-4)}`
          : null,
        note: usedFallbackEmail
          ? 'Application had no email — generated login email. Share credentials with the partner.'
          : usedFallbackPassword
            ? 'No password was set on join — temporary password generated.'
            : 'Partner can login with the email and password from join form.',
      },
    };
  });
}

export async function rejectOutletApplication(
  adminId: string,
  applicationId: string,
  rejectionReason: string,
) {
  const app = await prisma.outletApplication.findUnique({ where: { id: applicationId } });
  if (!app) throw new AppError('Application not found', 404, ErrorCodes.NOT_FOUND);
  if (app.status !== 'PENDING') {
    throw new AppError('Application already reviewed', 409, ErrorCodes.CONFLICT);
  }

  const updated = await prisma.outletApplication.update({
    where: { id: applicationId },
    data: {
      status: 'REJECTED',
      rejectionReason,
      reviewedById: adminId,
      reviewedAt: new Date(),
    },
  });

  await writeAuditLog({
    adminId,
    action: 'OUTLET_REJECTED',
    module: 'OUTLET_APPLICATIONS',
    entityType: 'OutletApplication',
    entityId: applicationId,
    description: `Rejected: ${rejectionReason}`,
  });

  return updated;
}

export async function getSettings() {
  const rows = await prisma.systemSetting.findMany();
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function updateSettings(
  adminId: string,
  updates: Record<string, unknown>,
) {
  const sensitive = [
    'MSG91_API_KEY',
    'MSG91_AUTH_KEY',
    'AISENSY_API_KEY',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'JWT_SECRET',
    'DATABASE_URL',
  ];

  for (const key of Object.keys(updates)) {
    if (sensitive.includes(key) || key.toLowerCase().includes('secret')) {
      throw new AppError(
        'Sensitive secrets cannot be stored via settings API',
        400,
        ErrorCodes.INVALID_REQUEST,
      );
    }
  }

  await prisma.$transaction(
    Object.entries(updates).map(([key, value]) =>
      prisma.systemSetting.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue },
        update: { value: value as Prisma.InputJsonValue },
      }),
    ),
  );

  await writeAuditLog({
    adminId,
    action: 'SETTINGS_UPDATED',
    module: 'SETTINGS',
    description: `Updated keys: ${Object.keys(updates).join(', ')}`,
  });

  return getSettings();
}

export async function listAuditLogs(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      include: {
        admin: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count(),
  ]);
  return { items, page, limit, total };
}

export async function getOutletDashboard(outletId: string) {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [todayRedemptions, totalRedemptions, successful, outlet] = await Promise.all([
    prisma.redemption.count({
      where: { outletId, redeemedAt: { gte: todayStart }, status: 'SUCCESSFUL' },
    }),
    prisma.redemption.count({ where: { outletId } }),
    prisma.redemption.count({ where: { outletId, status: 'SUCCESSFUL' } }),
    prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessName: true, status: true, city: true },
    }),
  ]);

  return {
    outlet,
    todayRedemptions,
    totalRedemptions,
    successfulRedemptions: successful,
    successRate:
      totalRedemptions > 0
        ? Number(((successful / totalRedemptions) * 100).toFixed(2))
        : 100,
  };
}

export async function createAdminUser(
  actorId: string,
  data: {
    fullName: string;
    email: string;
    mobile: string;
    password: string;
    role: 'ADMIN' | 'MANAGER';
    permissions?: string[];
  },
) {
  const passwordHash = await hashSecret(data.password);
  const user = await prisma.user.create({
    data: {
      fullName: data.fullName,
      email: data.email.toLowerCase(),
      mobile: normalizeMobile(data.mobile),
      passwordHash,
      role: data.role,
      status: 'ACTIVE',
      isMobileVerified: true,
      isEmailVerified: true,
      permissions: data.permissions ?? [],
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      mobile: true,
      role: true,
      status: true,
      permissions: true,
      createdAt: true,
    },
  });

  await writeAuditLog({
    adminId: actorId,
    action: 'ADMIN_CREATED',
    module: 'ADMINS',
    entityType: 'User',
    entityId: user.id,
    description: `Created ${data.role} ${data.email}`,
  });

  return user;
}

export async function createCampaign(
  adminId: string,
  data: {
    name: string;
    description?: string;
    couponId?: string | null;
    targetType: 'ALL_USERS' | 'NEW_USERS' | 'MEMBERS' | 'CATEGORY' | 'OUTLET' | 'CUSTOM';
    startDate: Date;
    endDate: Date;
    status?: 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
    targets?: Array<{ targetRef?: string; metadata?: unknown }>;
  },
) {
  const campaign = await prisma.campaign.create({
    data: {
      name: data.name,
      description: data.description,
      couponId: data.couponId ?? undefined,
      targetType: data.targetType,
      startDate: data.startDate,
      endDate: data.endDate,
      status: data.status ?? 'DRAFT',
      createdById: adminId,
      targets: data.targets
        ? {
            create: data.targets.map((t) => ({
              targetRef: t.targetRef,
              metadata: t.metadata as Prisma.InputJsonValue,
            })),
          }
        : undefined,
    },
    include: { targets: true },
  });

  await writeAuditLog({
    adminId,
    action: 'CAMPAIGN_CREATED',
    module: 'CAMPAIGNS',
    entityType: 'Campaign',
    entityId: campaign.id,
    description: `Created campaign ${campaign.name}`,
  });

  return campaign;
}

export { slugify };
