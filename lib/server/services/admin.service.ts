import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { hashSecret, normalizeMobile, parsePagination, slugify } from '../utils/crypto';
import { Prisma, OutletStatus } from '@prisma/client';
import { env } from '../config/env';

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
        isEmailVerified: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  const { isCustomerAccountVerified } = await import('@/lib/account-verified');

  return {
    items: items.map((u) => ({
      ...u,
      isAccountVerified: isCustomerAccountVerified(u),
    })),
    page,
    limit,
    total,
  };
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

  const [rawItems, total] = await Promise.all([
    prisma.outlet.findMany({
      where,
      include: {
        category: true,
        brand: true,
        admins: {
          where: { status: 'ACTIVE' },
          take: 1,
          orderBy: { createdAt: 'asc' },
          include: { user: { select: { id: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.outlet.count({ where }),
  ]);

  // Admin-visible login password (auth still uses User.passwordHash).
  // Ensure every outlet with an admin has a recoverable password for support login.
  const { generateOutletPassword } = await import('../integrations/email/client');
  const items = await Promise.all(
    rawItems.map(async (outlet) => {
      const { admins, ...rest } = outlet;
      const adminUserId = admins[0]?.user?.id;
      if (!adminUserId) return rest;

      if (outlet.loginPassword) {
        return rest;
      }

      // No stored plaintext — generate once, sync hash, return for admin list.
      const plainPassword = generateOutletPassword();
      const passwordHash = await hashSecret(plainPassword);
      await prisma.$transaction([
        prisma.user.update({
          where: { id: adminUserId },
          data: { passwordHash },
        }),
        prisma.outlet.update({
          where: { id: outlet.id },
          data: { loginPassword: plainPassword },
        }),
      ]);
      return { ...rest, loginPassword: plainPassword };
    }),
  );

  return { items, page, limit, total };
}

async function linkOutletToYearlyMembership(
  tx: Prisma.TransactionClient | typeof prisma,
  outletId: string,
) {
  const { LOJI_MEMBERSHIP_SLUG } = await import('@/lib/membership-pricing')
  const yearlyPlan =
    (await tx.membershipPlan.findUnique({
      where: { slug: LOJI_MEMBERSHIP_SLUG },
    })) ??
    (await tx.membershipPlan.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    }))
  if (!yearlyPlan) return null
  await tx.membershipPlanOutlet.upsert({
    where: {
      planId_outletId: { planId: yearlyPlan.id, outletId },
    },
    create: { planId: yearlyPlan.id, outletId },
    update: {},
  })
  return yearlyPlan.id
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

  if (status === 'ACTIVE') {
    await linkOutletToYearlyMembership(prisma, outletId)
  }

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

/** Re-issue outlet login password (shown once + emailed). Outlet ID unchanged. */
export async function resetOutletPassword(adminId: string, outletId: string) {
  const outlet = await prisma.outlet.findUnique({
    where: { id: outletId },
    select: {
      id: true,
      businessName: true,
      codePrefix: true,
      status: true,
      email: true,
    },
  });
  if (!outlet) throw new AppError('Outlet not found', 404, ErrorCodes.OUTLET_NOT_FOUND);

  const link = await prisma.outletAdmin.findFirst({
    where: { outletId, status: 'ACTIVE' },
    include: {
      user: { select: { id: true, email: true, fullName: true, status: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!link?.user) {
    throw new AppError('No active outlet admin for this outlet', 404, ErrorCodes.NOT_FOUND);
  }

  const { generateOutletPassword, sendOutletPasswordReset } = await import(
    '../integrations/email/client'
  );
  const plainPassword = generateOutletPassword();
  const passwordHash = await hashSecret(plainPassword);

  await prisma.user.update({
    where: { id: link.user.id },
    data: { passwordHash, status: 'ACTIVE' },
  });

  await prisma.outlet.update({
    where: { id: outletId },
    data: { loginPassword: plainPassword },
  });

  const loginEmail =
    (link.user.email || outlet.email || '').trim().toLowerCase() || null;
  const loginUrl = env.outletLoginUrl;
  const publicOutletId = outlet.codePrefix || outlet.id;

  let mail: { emailed: boolean; provider?: string; error?: string } = {
    emailed: false,
  };
  if (loginEmail) {
    mail = await sendOutletPasswordReset({
      to: loginEmail,
      businessName: outlet.businessName,
      email: loginEmail,
      password: plainPassword,
      loginUrl,
      outletId: publicOutletId,
    });
  }

  await writeAuditLog({
    adminId,
    action: 'OUTLET_PASSWORD_RESET',
    module: 'OUTLETS',
    entityType: 'Outlet',
    entityId: outletId,
    description: `Password reset for ${outlet.businessName} (${publicOutletId})`,
    metadata: {
      outletId: publicOutletId,
      loginEmail,
      emailed: mail.emailed,
    },
  });

  return {
    outletId: publicOutletId,
    businessName: outlet.businessName,
    email: loginEmail,
    temporaryPassword: plainPassword,
    emailed: mail.emailed,
    emailError: mail.error ?? null,
    note: mail.emailed
      ? `New password emailed to ${loginEmail}.`
      : loginEmail
        ? `Password reset but email not sent. ${mail.error || 'Check BREVO_API_KEY.'}`
        : 'Password reset. No email on file — copy credentials now.',
  };
}

export async function createOutletApplication(input: {
  businessName: string
  ownerName: string
  mobile: string
  email: string
  password?: string | null
  category?: string | null
  categoryId?: string | null
  city: string
  address: string
  description?: string | null
  discount?: string | number | null
  specialDiscount?: string | number | null
  specialDiscountUntil?: string | null
  state?: string | null
  pincode?: string | null
  capacityMin?: string | number | null
  capacityMax?: string | number | null
  capacity?: string | number | null
  serviceRange?: string | null
  offerOn?: string[] | null
  logo?: string | null
  coverImage?: string | null
  googleMapsUrl?: string | null
  images?: Array<
    | string
    | { name: string; type?: string; size?: number; dataUrl?: string }
  > | null
  openingInfo?: {
    days?: string
    open?: string
    close?: string
    note?: string
    discountPercent?: string | number
    specialDiscount?: string | number
    specialDiscountUntil?: string
    capacityMin?: string | number
    capacityMax?: string | number
    capacity?: string | number
    serviceRange?: string
    offerOn?: string[]
    category?: string
    googleMapsUrl?: string
    coverImage?: string
    schedule?: Array<{
      day: string
      open?: string
      close?: string
      closed?: boolean
    }>
  } | null
}) {
  const mobile = input.mobile.replace(/\D/g, '')
  const email = String(input.email).trim().toLowerCase()
  if (!email) {
    throw new AppError(
      'Email is required — login credentials will be sent here after approval',
      400,
      ErrorCodes.INVALID_REQUEST,
    )
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } })
  if (existingEmail && existingEmail.role === 'OUTLET_ADMIN') {
    throw new AppError(
      'This email is already registered as an outlet',
      409,
      ErrorCodes.CONFLICT,
    )
  }

  const categoryLabel = (
    input.category?.trim() ||
    input.openingInfo?.category?.trim() ||
    ''
  ).trim()

  let categoryId = input.categoryId?.trim() || null
  if (!categoryId && categoryLabel) {
    const catSlug = slugify(categoryLabel)
    const existing = await prisma.category.findUnique({ where: { slug: catSlug } })
    if (existing) {
      categoryId = existing.id
    } else {
      const created = await prisma.category.create({
        data: {
          name: categoryLabel,
          slug: catSlug,
          status: 'ACTIVE',
        },
      })
      categoryId = created.id
    }
  }

  const discountRaw =
    input.discount ?? input.openingInfo?.discountPercent ?? null
  const specialRaw =
    input.specialDiscount ?? input.openingInfo?.specialDiscount ?? null
  const specialUntil =
    input.specialDiscountUntil?.trim() ||
    input.openingInfo?.specialDiscountUntil?.trim() ||
    null

  const capacitySingle =
    input.capacity ?? input.openingInfo?.capacity ?? null
  const capacityMin =
    input.capacityMin ?? input.openingInfo?.capacityMin ?? capacitySingle
  const capacityMax =
    input.capacityMax ?? input.openingInfo?.capacityMax ?? capacitySingle
  const serviceRange =
    input.serviceRange?.trim() ||
    input.openingInfo?.serviceRange?.trim() ||
    null
  const offerOn = Array.from(
    new Set(
      [...(input.offerOn ?? []), ...(input.openingInfo?.offerOn ?? [])]
        .map((x) => String(x).trim())
        .filter(Boolean),
    ),
  )

  const googleMapsUrl =
    input.googleMapsUrl?.trim() ||
    input.openingInfo?.googleMapsUrl?.trim() ||
    null
  const coverImage =
    input.coverImage?.trim() ||
    input.openingInfo?.coverImage?.trim() ||
    null
  const logo = input.logo?.trim() || null
  const schedule = input.openingInfo?.schedule

  const description = input.description?.trim() || null

  const passwordHash =
    input.password && input.password.length >= 8
      ? await hashSecret(input.password)
      : null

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
    capacityMin:
      capacityMin != null && String(capacityMin).trim()
        ? String(capacityMin).trim()
        : undefined,
    capacityMax:
      capacityMax != null && String(capacityMax).trim()
        ? String(capacityMax).trim()
        : undefined,
    capacity:
      capacitySingle != null && String(capacitySingle).trim()
        ? String(capacitySingle).trim()
        : undefined,
    serviceRange: serviceRange || undefined,
    offerOn: offerOn.length > 0 ? offerOn : undefined,
    category: categoryLabel || undefined,
    googleMapsUrl: googleMapsUrl || undefined,
    coverImage: coverImage || undefined,
    schedule: schedule?.length ? schedule : undefined,
  }

  const images =
    input.images && input.images.length > 0
      ? input.images.map((img) => {
          if (typeof img === 'string') return img
          return {
            name: img.name,
            type: img.type,
            size: img.size,
            dataUrl: img.dataUrl,
          }
        })
      : undefined

  return prisma.outletApplication.create({
    data: {
      businessName: input.businessName.trim(),
      ownerName: input.ownerName.trim(),
      mobile,
      email,
      passwordHash,
      categoryId,
      city: input.city.trim(),
      address: input.address.trim(),
      state: input.state?.trim() || null,
      pincode: input.pincode?.trim() || null,
      description,
      logo,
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

async function allocateOutletPublicId(
  tx: Prisma.TransactionClient,
  businessName: string,
): Promise<string> {
  const { outletCodePrefix } = await import('@/lib/offer-rules')
  const prefix = (outletCodePrefix(businessName) || 'OUT').slice(0, 3)
  for (let n = 1; n <= 999; n++) {
    const code = `LJ-${prefix}${String(n).padStart(3, '0')}`
    const exists = await tx.outlet.findFirst({
      where: { codePrefix: code },
      select: { id: true },
    })
    if (!exists) return code
  }
  return `LJ-${prefix}${Date.now().toString(36).toUpperCase().slice(-4)}`
}

function extractCoverFromApplication(app: {
  images: unknown
  openingInfo: unknown
  logo: string | null
}): string | null {
  const oi = (app.openingInfo ?? {}) as Record<string, unknown>
  if (typeof oi.coverImage === 'string' && oi.coverImage.trim()) {
    return oi.coverImage.trim()
  }
  if (Array.isArray(app.images)) {
    for (const item of app.images) {
      if (typeof item === 'string' && item.startsWith('data:')) return item
      if (
        item &&
        typeof item === 'object' &&
        'dataUrl' in item &&
        typeof (item as { dataUrl?: string }).dataUrl === 'string'
      ) {
        return (item as { dataUrl: string }).dataUrl
      }
    }
  }
  return null
}

export async function approveOutletApplication(adminId: string, applicationId: string) {
  const {
    generateOutletPassword,
    sendOutletLoginCredentials,
  } = await import('../integrations/email/client')

  const plainPassword = generateOutletPassword()
  const passwordHash = await hashSecret(plainPassword)

  const result = await prisma.$transaction(async (tx) => {
    const app = await tx.outletApplication.findUnique({
      where: { id: applicationId },
    })
    if (!app) throw new AppError('Application not found', 404, ErrorCodes.NOT_FOUND)
    if (app.status !== 'PENDING') {
      throw new AppError('Application already reviewed', 409, ErrorCodes.CONFLICT)
    }

    const mobile = normalizeMobile(app.mobile)
    const loginEmail = (
      app.email?.trim() ||
      `outlet${mobile.slice(-10)}@loji.app`
    ).toLowerCase()
    const usedFallbackEmail = !app.email?.trim()

    const publicOutletId = await allocateOutletPublicId(tx, app.businessName)
    const coverImage = extractCoverFromApplication(app)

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
        coverImage,
        codePrefix: publicOutletId,
        loginPassword: plainPassword,
        openingInfo: (app.openingInfo as Prisma.InputJsonValue) ?? undefined,
        status: 'ACTIVE',
      },
    })

    let adminUser = await tx.user.findFirst({
      where: {
        OR: [{ email: loginEmail }, { mobile }],
      },
    })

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
      })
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
      })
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
    })

    await linkOutletToYearlyMembership(tx, outlet.id)

    const updated = await tx.outletApplication.update({
      where: { id: applicationId },
      data: {
        status: 'APPROVED',
        reviewedById: adminId,
        reviewedAt: new Date(),
        email: loginEmail,
        passwordHash: null,
      },
    })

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
          publicOutletId,
          outletAdminUserId: adminUser.id,
          loginEmail,
          usedFallbackEmail,
          credentialsGenerated: true,
        },
      },
    })

    return {
      application: updated,
      outlet,
      publicOutletId,
      outletAdminUserId: adminUser.id,
      loginEmail,
      usedFallbackEmail,
      businessName: app.businessName,
    }
  })

  const loginUrl = env.outletLoginUrl

  // Receiver = application email; sender via Brevo (BREVO_SENDER_EMAIL)
  const mail = await sendOutletLoginCredentials({
    to: result.loginEmail,
    businessName: result.businessName,
    email: result.loginEmail,
    password: plainPassword,
    loginUrl,
    outletId: result.publicOutletId,
  })

  return {
    application: result.application,
    outlet: result.outlet,
    outletId: result.publicOutletId,
    outletAdminUserId: result.outletAdminUserId,
    login: {
      outletId: result.publicOutletId,
      email: result.loginEmail,
      temporaryPassword: plainPassword,
      note: mail.emailed
        ? `Outlet ID & password emailed to ${result.loginEmail} via Brevo.`
        : `Credentials generated but email NOT sent to ${result.loginEmail}. ${mail.error || 'Set BREVO_API_KEY in .env, then restart the server.'}`,
      emailed: mail.emailed,
      emailProvider: mail.provider,
      emailError: mail.error,
    },
  }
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
    'MSG91_WIDGET_ID',
    'MSG91_WIDGET_TOKEN_AUTH',
    'AISENSY_API_KEY',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
    'JWT_SECRET',
    'DATABASE_URL',
    'MONGODB_URI',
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

  // Keep Coupon.isWelcomeCoupon in sync when admin sets welcome_coupon_id
  if (
    typeof updates.welcome_coupon_id === 'string' &&
    updates.welcome_coupon_id.trim()
  ) {
    const { linkAsWelcomeOffer } = await import('./coupon.service')
    await linkAsWelcomeOffer(String(updates.welcome_coupon_id).trim())
  }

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
      select: {
        id: true,
        businessName: true,
        status: true,
        city: true,
        codePrefix: true,
      },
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
