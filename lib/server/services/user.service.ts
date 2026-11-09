import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { parsePagination } from '../utils/crypto';
import { Prisma } from '@prisma/client';

export async function updateProfile(
  userId: string,
  data: { fullName?: string; email?: string | null; profileImage?: string | null },
) {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data: {
        fullName: data.fullName,
        email: data.email === undefined ? undefined : data.email?.toLowerCase() ?? null,
        profileImage: data.profileImage,
      },
      select: {
        id: true,
        fullName: true,
        mobile: true,
        email: true,
        role: true,
        status: true,
        profileImage: true,
        isMobileVerified: true,
        isEmailVerified: true,
        createdAt: true,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError('Email already in use', 409, ErrorCodes.CONFLICT);
    }
    throw err;
  }
}

export async function getActivity(userId: string) {
  const { ensureLojiYearlyLinksAllActiveOutlets } = await import(
    './membership.service'
  );
  const { LOJI_MEMBERSHIP_SLUG } = await import('@/lib/membership-pricing');
  const { parseOfferRules, summarizeOfferRules } = await import(
    '@/lib/offer-rules'
  );
  await ensureLojiYearlyLinksAllActiveOutlets();

  const now = new Date();

  const outletCouponSelect = {
    id: true,
    title: true,
    shortDescription: true,
    discountValue: true,
    couponType: true,
    validUntil: true,
    membershipRequired: true,
    isWelcomeCoupon: true,
    perUserLimit: true,
    offerRules: true,
  } as const;

  const outletSelect = {
    id: true,
    businessName: true,
    city: true,
    state: true,
    address: true,
    pincode: true,
    logo: true,
    status: true,
    codePrefix: true,
    openingInfo: true,
    category: { select: { name: true } },
    coupons: {
      where: {
        status: 'ACTIVE' as const,
        validFrom: { lte: now },
        validUntil: { gte: now },
        membershipRequired: true,
        isWelcomeCoupon: false,
      },
      select: outletCouponSelect,
      orderBy: { createdAt: 'desc' as const },
      take: 40,
    },
  };

  const [claims, redemptions, membership, myClaims, yearlyPlan] =
    await Promise.all([
      prisma.couponClaim.count({ where: { userId } }),
      prisma.redemption.count({ where: { userId, status: 'SUCCESSFUL' } }),
      prisma.userMembership.findFirst({
        where: {
          userId,
          status: 'ACTIVE',
          OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
        },
        include: {
          payment: {
            select: { amount: true, metadata: true, status: true },
          },
          plan: {
            select: {
              id: true,
              name: true,
              price: true,
              currency: true,
              durationValue: true,
              durationUnit: true,
              benefits: true,
            },
          },
        },
      }),
      prisma.couponClaim.findMany({
        where: {
          userId,
          status: { in: ['ACTIVE', 'REDEEMED'] },
        },
        select: {
          id: true,
          couponId: true,
          status: true,
          uniqueCustomerCouponCode: true,
          qrToken: true,
          expiresAt: true,
        },
        orderBy: { claimedAt: 'desc' },
      }),
      prisma.membershipPlan.findUnique({
        where: { slug: LOJI_MEMBERSHIP_SLUG },
        include: {
          planOutlets: {
            where: { outlet: { status: 'ACTIVE' } },
            include: { outlet: { select: outletSelect } },
          },
        },
      }),
    ]);

  const claimsByCouponId = new Map<string, (typeof myClaims)[number][]>();
  for (const c of myClaims) {
    const list = claimsByCouponId.get(c.couponId) ?? [];
    list.push(c);
    claimsByCouponId.set(c.couponId, list);
  }

  const hasMembership = Boolean(membership);

  const outlets =
    yearlyPlan?.planOutlets
      .map((po) => po.outlet)
      .filter((o) => o.status === 'ACTIVE')
      .map((o) => ({
        id: o.id,
        businessName: o.businessName,
        city: o.city,
        state: o.state,
        address: o.address,
        pincode: o.pincode,
        logo: o.logo,
        codePrefix: o.codePrefix,
        openingInfo: o.openingInfo,
        category: o.category,
        coupons: o.coupons.map((coupon) => {
          const claimRows = claimsByCouponId.get(coupon.id) ?? [];
          const existing =
            claimRows.find((c) => c.status === 'ACTIVE') ??
            claimRows[0] ??
            null;
          const rules = parseOfferRules(coupon.offerRules);
          const quotaRaw =
            rules.perUserQuota !== undefined
              ? rules.perUserQuota
              : coupon.perUserLimit;
          const unlimited = quotaRaw == null || Number(quotaRaw) >= 900;
          const quota = unlimited ? null : Number(quotaRaw);
          const used = claimRows.filter((c) => c.status === 'REDEEMED').length;
          const activeHeld = claimRows.filter(
            (c) => c.status === 'ACTIVE',
          ).length;
          const remaining = unlimited
            ? null
            : Math.max(0, Number(quota) - used - activeHeld);
          const ruleSummary = summarizeOfferRules(rules);
          let brochureLabel: string;
          if (unlimited) {
            brochureLabel =
              activeHeld > 0
                ? `Unlimited · ready to show`
                : used > 0
                  ? `Unlimited · ${used} redeemed`
                  : 'Unlimited uses';
          } else if (activeHeld > 0) {
            // Don't say "all used" while an unused QR is still held
            brochureLabel =
              remaining != null && remaining > 0
                ? `${used} of ${quota} used · ready to show · ${remaining} left`
                : `${used} of ${quota} used · ready to show`;
          } else if (used > 0 && (remaining ?? 0) > 0) {
            brochureLabel = `${used} of ${quota} used · ${remaining} left`;
          } else if (used > 0 && remaining === 0) {
            brochureLabel = `All ${quota} uses redeemed`;
          } else {
            brochureLabel = `${quota} uses`;
          }
          return {
            id: coupon.id,
            title: coupon.title,
            shortDescription: coupon.shortDescription,
            discountValue: coupon.discountValue,
            couponType: coupon.couponType,
            validUntil: coupon.validUntil,
            membershipRequired: coupon.membershipRequired,
            isWelcomeCoupon: coupon.isWelcomeCoupon,
            offerRules: rules,
            ruleSummary,
            perUserLimit: coupon.perUserLimit,
            remaining,
            totalQuota: quota,
            used,
            activeHeld,
            brochureLabel,
            claim: existing
              ? {
                  id: existing.id,
                  status: existing.status,
                  uniqueCustomerCouponCode: existing.uniqueCustomerCouponCode,
                  qrToken: existing.qrToken,
                  expiresAt: existing.expiresAt,
                }
              : null,
          };
        }),
      })) ?? [];

  const { computeMembershipGst, parsePlanGst } = await import('@/lib/membership-pricing');
  const payment = membership?.payment;
  const gst = payment?.status === 'SUCCESS'
    ? parsePlanGst(payment.metadata) ?? computeMembershipGst(payment.amount, undefined, 'inclusive')
    : null;

  return {
    totalClaims: claims,
    totalRedemptions: redemptions,
    hasMembership,
    outlets,
    membership: membership
      ? {
          status: membership.status,
          plan: membership.plan.name,
          planId: membership.plan.id,
          startDate: membership.startDate,
          expiryDate: membership.expiryDate,
          price: membership.plan.price,
          currency: membership.plan.currency,
          durationValue: membership.plan.durationValue,
          durationUnit: membership.plan.durationUnit,
          gst,
          benefits: membership.plan.benefits,
          outlets,
        }
      : null,
  };
}

export async function listFavorites(userId: string) {
  const [coupons, outlets] = await Promise.all([
    prisma.favoriteCoupon.findMany({
      where: { userId },
      include: {
        coupon: {
          select: {
            id: true,
            title: true,
            slug: true,
            discountValue: true,
            image: true,
            status: true,
            validUntil: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.favoriteOutlet.findMany({
      where: { userId },
      include: {
        outlet: {
          select: {
            id: true,
            businessName: true,
            city: true,
            logo: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return { coupons, outlets };
}

export async function addFavoriteCoupon(userId: string, couponId: string) {
  const coupon = await prisma.coupon.findUnique({ where: { id: couponId } });
  if (!coupon) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND);

  return prisma.favoriteCoupon.upsert({
    where: { userId_couponId: { userId, couponId } },
    create: { userId, couponId },
    update: {},
  });
}

export async function removeFavoriteCoupon(userId: string, couponId: string) {
  await prisma.favoriteCoupon.deleteMany({ where: { userId, couponId } });
  return { removed: true };
}

export async function addFavoriteOutlet(userId: string, outletId: string) {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  if (!outlet) throw new AppError('Outlet not found', 404, ErrorCodes.OUTLET_NOT_FOUND);

  return prisma.favoriteOutlet.upsert({
    where: { userId_outletId: { userId, outletId } },
    create: { userId, outletId },
    update: {},
  });
}

export async function removeFavoriteOutlet(userId: string, outletId: string) {
  await prisma.favoriteOutlet.deleteMany({ where: { userId, outletId } });
  return { removed: true };
}

export async function listOutlets(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const city = typeof query.city === 'string' ? query.city : undefined;

  const where: Prisma.OutletWhereInput = {
    status: 'ACTIVE',
    ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}),
    ...(search
      ? {
          OR: [
            { businessName: { contains: search, mode: 'insensitive' } },
            { city: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.outlet.findMany({
      where,
      select: {
        id: true,
        businessName: true,
        logo: true,
        coverImage: true,
        description: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        openingInfo: true,
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true, logo: true } },
        coupons: {
          where: { status: 'ACTIVE', validUntil: { gte: new Date() } },
          select: {
            id: true,
            title: true,
            discountValue: true,
            couponType: true,
            validFrom: true,
            validUntil: true,
            membershipRequired: true,
          },
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { businessName: 'asc' },
      skip,
      take: limit,
    }),
    prisma.outlet.count({ where }),
  ]);

  return { items, page, limit, total };
}

export async function getOutlet(id: string) {
  const outlet = await prisma.outlet.findFirst({
    where: { id, status: 'ACTIVE' },
    include: {
      category: true,
      brand: true,
    },
  });
  if (!outlet) throw new AppError('Outlet not found', 404, ErrorCodes.OUTLET_NOT_FOUND);
  return outlet;
}

export async function getOutletCoupons(outletId: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const where: Prisma.CouponWhereInput = {
    outletId,
    status: 'ACTIVE',
    validUntil: { gte: new Date() },
  };

  const [items, total] = await Promise.all([
    prisma.coupon.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        shortDescription: true,
        discountValue: true,
        couponType: true,
        image: true,
        validUntil: true,
      },
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.coupon.count({ where }),
  ]);

  return { items, page, limit, total };
}

export async function listCategories() {
  return prisma.category.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { name: 'asc' },
  });
}

export async function getCategoryBySlug(slug: string) {
  const category = await prisma.category.findUnique({ where: { slug } });
  if (!category) throw new AppError('Category not found', 404, ErrorCodes.NOT_FOUND);
  return category;
}
