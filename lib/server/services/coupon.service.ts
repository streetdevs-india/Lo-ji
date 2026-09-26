import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import {
  generateCustomerCouponCode,
  generateQrToken,
  parsePagination,
  slugify,
  generateCouponCode,
} from '../utils/crypto';
import { createInAppNotification } from './notification.service';
import { sendWhatsAppMessage } from '../integrations/whatsapp/client';
import { Prisma } from '@prisma/client';

const publicCouponSelect = {
  id: true,
  title: true,
  slug: true,
  shortDescription: true,
  description: true,
  couponType: true,
  discountValue: true,
  couponCode: true,
  image: true,
  bannerImage: true,
  validFrom: true,
  validUntil: true,
  membershipRequired: true,
  termsConditions: true,
  status: true,
  isWelcomeCoupon: true,
  brand: { select: { id: true, name: true, slug: true, logo: true } },
  category: { select: { id: true, name: true, slug: true } },
  outlet: {
    select: {
      id: true,
      businessName: true,
      city: true,
      logo: true,
      status: true,
    },
  },
} satisfies Prisma.CouponSelect;

export async function listCoupons(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const category = typeof query.category === 'string' ? query.category : undefined;
  const sort = typeof query.sort === 'string' ? query.sort : 'newest';

  const where: Prisma.CouponWhereInput = {
    status: 'ACTIVE',
    validFrom: { lte: new Date() },
    validUntil: { gte: new Date() },
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { shortDescription: { contains: search, mode: 'insensitive' } },
            { couponCode: { contains: search, mode: 'insensitive' } },
            { brand: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(category
      ? {
          category: {
            OR: [{ slug: category }, { name: { equals: category, mode: 'insensitive' } }],
          },
        }
      : {}),
  };

  const orderBy: Prisma.CouponOrderByWithRelationInput =
    sort === 'expiring'
      ? { validUntil: 'asc' }
      : sort === 'popular'
        ? { createdAt: 'desc' }
        : { createdAt: 'desc' };

  const [items, total] = await Promise.all([
    prisma.coupon.findMany({
      where,
      select: publicCouponSelect,
      orderBy,
      skip,
      take: limit,
    }),
    prisma.coupon.count({ where }),
  ]);

  return { items, page, limit, total };
}

export async function getCouponById(id: string) {
  const coupon = await prisma.coupon.findFirst({
    where: { id, status: { in: ['ACTIVE', 'PAUSED'] } },
    select: publicCouponSelect,
  });
  if (!coupon) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND);
  return coupon;
}

export async function claimCoupon(userId: string, couponId: string) {
  return prisma.$transaction(async (tx) => {
    const coupon = await tx.coupon.findUnique({ where: { id: couponId } });
    if (!coupon || coupon.status !== 'ACTIVE') {
      throw new AppError('Coupon not found or inactive', 404, ErrorCodes.COUPON_NOT_FOUND);
    }

    const now = new Date();
    if (coupon.validFrom > now || coupon.validUntil < now) {
      throw new AppError('Coupon is expired or not yet valid', 400, ErrorCodes.COUPON_EXPIRED);
    }

    if (coupon.membershipRequired) {
      const activeMembership = await tx.userMembership.findFirst({
        where: {
          userId,
          status: 'ACTIVE',
          expiryDate: { gt: now },
        },
      });
      if (!activeMembership) {
        throw new AppError('Membership required', 403, ErrorCodes.MEMBERSHIP_REQUIRED);
      }
    }

    const userClaims = await tx.couponClaim.count({
      where: { couponId, userId, status: { in: ['ACTIVE', 'REDEEMED'] } },
    });
    if (userClaims >= coupon.perUserLimit) {
      throw new AppError('Coupon claim limit reached', 409, ErrorCodes.COUPON_LIMIT_REACHED);
    }

    if (coupon.usageLimit != null) {
      const totalClaims = await tx.couponClaim.count({
        where: { couponId, status: { in: ['ACTIVE', 'REDEEMED'] } },
      });
      if (totalClaims >= coupon.usageLimit) {
        throw new AppError('Coupon usage limit reached', 409, ErrorCodes.COUPON_LIMIT_REACHED);
      }
    }

    const claim = await tx.couponClaim.create({
      data: {
        couponId,
        userId,
        uniqueCustomerCouponCode: generateCustomerCouponCode('RD'),
        qrToken: generateQrToken(),
        expiresAt: coupon.validUntil,
        status: 'ACTIVE',
      },
      include: {
        coupon: { select: publicCouponSelect },
      },
    });

    return claim;
  }).then(async (claim) => {
    await createInAppNotification({
      userId,
      type: 'COUPON_CLAIMED',
      title: 'Coupon claimed',
      body: `${claim.coupon.title} is ready to use.`,
      data: { claimId: claim.id, couponId: claim.couponId },
    });

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user) {
      void sendWhatsAppMessage({
        mobile: user.mobile,
        userId,
        messageType: 'COUPON_CLAIMED',
        payload: {
          name: user.fullName ?? 'Customer',
          coupon: claim.coupon.title,
          code: claim.uniqueCustomerCouponCode,
        },
      });
    }

    return sanitizeClaim(claim);
  });
}

export async function claimWelcomeCoupon(userId: string) {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: 'welcome_coupon_id' },
  });

  let welcomeCouponId =
    setting && typeof setting.value === 'string'
      ? setting.value
      : setting &&
          typeof setting.value === 'object' &&
          setting.value !== null &&
          'id' in (setting.value as object)
        ? String((setting.value as { id: string }).id)
        : null;

  if (!welcomeCouponId) {
    const welcome = await prisma.coupon.findFirst({
      where: { isWelcomeCoupon: true, status: 'ACTIVE' },
    });
    welcomeCouponId = welcome?.id ?? null;
  }

  if (!welcomeCouponId) return null;

  // One free welcome per user — ever (active, redeemed, or expired)
  const alreadyHadWelcome = await prisma.couponClaim.findFirst({
    where: {
      userId,
      OR: [
        { couponId: welcomeCouponId },
        { coupon: { isWelcomeCoupon: true } },
      ],
    },
    include: { coupon: { select: publicCouponSelect } },
    orderBy: { claimedAt: 'asc' },
  });

  if (alreadyHadWelcome) {
    // Still show active unredeemed claim; never issue a second free coupon
    if (alreadyHadWelcome.status === 'ACTIVE') {
      return sanitizeClaim(alreadyHadWelcome);
    }
    return null;
  }

  try {
    return await claimCoupon(userId, welcomeCouponId);
  } catch {
    return null;
  }
}

export async function listMyCoupons(userId: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const status = typeof query.status === 'string' ? query.status : undefined;

  const where: Prisma.CouponClaimWhereInput = {
    userId,
    ...(status ? { status: status as Prisma.EnumClaimStatusFilter } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.couponClaim.findMany({
      where,
      include: { coupon: { select: publicCouponSelect } },
      orderBy: { claimedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.couponClaim.count({ where }),
  ]);

  return { items: items.map(sanitizeClaim), page, limit, total };
}

export async function getMyCoupon(userId: string, claimId: string) {
  const claim = await prisma.couponClaim.findFirst({
    where: { id: claimId, userId },
    include: { coupon: { select: publicCouponSelect } },
  });
  if (!claim) throw new AppError('Coupon claim not found', 404, ErrorCodes.COUPON_NOT_FOUND);
  return sanitizeClaim(claim);
}

export async function adminCreateCoupon(
  data: Prisma.CouponUncheckedCreateInput,
  createdById: string,
) {
  const slugBase = slugify(data.title);
  const slug = `${slugBase}-${Date.now().toString(36)}`;
  return prisma.coupon.create({
    data: {
      ...data,
      slug,
      couponCode: data.couponCode ?? generateCouponCode('OFFER'),
      createdById,
    },
    select: publicCouponSelect,
  });
}

export async function adminUpdateCoupon(id: string, data: Prisma.CouponUncheckedUpdateInput) {
  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND);
  return prisma.coupon.update({
    where: { id },
    data,
    select: publicCouponSelect,
  });
}

export function sanitizeClaim(claim: {
  id: string;
  couponId: string;
  userId: string;
  uniqueCustomerCouponCode: string;
  qrToken: string;
  claimedAt: Date;
  expiresAt: Date;
  status: string;
  coupon?: unknown;
}) {
  return {
    id: claim.id,
    couponId: claim.couponId,
    uniqueCustomerCouponCode: claim.uniqueCustomerCouponCode,
    qrToken: claim.qrToken,
    claimedAt: claim.claimedAt,
    expiresAt: claim.expiresAt,
    status: claim.status,
    coupon: claim.coupon ?? undefined,
  };
}
