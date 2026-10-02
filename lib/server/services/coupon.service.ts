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
  usageLimit: true,
  perUserLimit: true,
  outletId: true,
  membershipRequired: true,
  termsConditions: true,
  status: true,
  isWelcomeCoupon: true,
  offerRules: true,
  brand: { select: { id: true, name: true, slug: true, logo: true } },
  category: { select: { id: true, name: true, slug: true } },
  outlet: {
    select: {
      id: true,
      businessName: true,
      city: true,
      logo: true,
      coverImage: true,
      status: true,
      codePrefix: true,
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

export async function claimCoupon(
  userId: string,
  couponId: string,
  opts?: { allowMultipleActive?: boolean },
) {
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

    // One free-welcome claim per account across all partner outlets
    if (coupon.isWelcomeCoupon) {
      const priorWelcome = await tx.couponClaim.findFirst({
        where: {
          userId,
          coupon: { isWelcomeCoupon: true },
          NOT: { couponId },
        },
        include: { coupon: { select: publicCouponSelect } },
        orderBy: { claimedAt: 'asc' },
      })
      if (priorWelcome) {
        if (priorWelcome.status === 'ACTIVE') {
          return { claim: priorWelcome, created: false as const }
        }
        throw new AppError(
          'You already used your free welcome offer',
          409,
          ErrorCodes.COUPON_LIMIT_REACHED,
        )
      }
    }

    const { parseOfferRules } = await import('@/lib/offer-rules');
    const rules = parseOfferRules(coupon.offerRules);
    const quotaRaw =
      rules.perUserQuota !== undefined && rules.perUserQuota !== null
        ? rules.perUserQuota
        : coupon.perUserLimit;
    const unlimited = quotaRaw == null || Number(quotaRaw) >= 900;
    const perUserCap = unlimited ? null : Number(quotaRaw);

    // Manual claim: one unused QR at a time. Brochure pack may pre-issue many.
    // Return existing ACTIVE so "Claim offer" opens Show QR instead of 409.
    if (!opts?.allowMultipleActive) {
      const existingActive = await tx.couponClaim.findFirst({
        where: { couponId, userId, status: 'ACTIVE' },
        include: { coupon: { select: publicCouponSelect } },
        orderBy: { claimedAt: 'desc' },
      });
      if (existingActive) {
        return { claim: existingActive, created: false as const };
      }
    }

    const userClaims = await tx.couponClaim.count({
      where: { couponId, userId, status: { in: ['ACTIVE', 'REDEEMED'] } },
    });
    if (perUserCap != null && userClaims >= perUserCap) {
      throw new AppError('Coupon claim limit reached', 409, ErrorCodes.COUPON_LIMIT_REACHED);
    }

    // Prefer pre-generated inventory units (AVAILABLE → CLAIMED) — atomic
    const unitCount = await tx.couponUnit.count({ where: { couponId } });
    let unit: {
      id: string
      code: string
      qrToken: string
      expiresAt: Date | null
    } | null = null

    if (unitCount > 0) {
      const locked = await tx.$queryRaw<
        Array<{
          id: string
          code: string
          qr_token: string
          expires_at: Date | null
        }>
      >`
        SELECT id, code, qr_token, expires_at
        FROM coupon_units
        WHERE coupon_id = ${couponId}::uuid
          AND status = 'AVAILABLE'
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      `
      let row = locked[0]

      // Recover stock left CLAIMED/REDEEMED without a live claim (e.g. after user wipe)
      if (!row) {
        const orphan = await tx.couponUnit.findFirst({
          where: {
            couponId,
            status: { in: ['CLAIMED', 'REDEEMED'] },
            claim: null,
          },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        })
        if (orphan) {
          await tx.couponUnit.update({
            where: { id: orphan.id },
            data: {
              status: 'AVAILABLE',
              claimedByUserId: null,
              claimedAt: null,
              redeemedAt: null,
            },
          })
          const again = await tx.$queryRaw<
            Array<{
              id: string
              code: string
              qr_token: string
              expires_at: Date | null
            }>
          >`
            SELECT id, code, qr_token, expires_at
            FROM coupon_units
            WHERE id = ${orphan.id}::uuid
              AND status = 'AVAILABLE'
            FOR UPDATE SKIP LOCKED
            LIMIT 1
          `
          row = again[0]
        }
      }

      if (!row) {
        // Last resort: if usageLimit still has room, mint claim without unit
        if (coupon.usageLimit != null) {
          const totalClaims = await tx.couponClaim.count({
            where: { couponId, status: { in: ['ACTIVE', 'REDEEMED'] } },
          })
          if (totalClaims >= coupon.usageLimit) {
            throw new AppError(
              'Coupon usage limit reached',
              409,
              ErrorCodes.COUPON_LIMIT_REACHED,
            )
          }
        } else {
          throw new AppError(
            'No coupons left to claim right now',
            409,
            ErrorCodes.COUPON_LIMIT_REACHED,
          )
        }
      } else {
        unit = await tx.couponUnit.update({
          where: { id: row.id },
          data: {
            status: 'CLAIMED',
            claimedByUserId: userId,
            claimedAt: now,
          },
          select: {
            id: true,
            code: true,
            qrToken: true,
            expiresAt: true,
          },
        })
      }
    } else if (coupon.usageLimit != null) {
      const totalClaims = await tx.couponClaim.count({
        where: { couponId, status: { in: ['ACTIVE', 'REDEEMED'] } },
      });
      if (totalClaims >= coupon.usageLimit) {
        throw new AppError('Coupon usage limit reached', 409, ErrorCodes.COUPON_LIMIT_REACHED);
      }
    }

    let prefix = 'LOJI'
    if (coupon.outletId) {
      const outlet = await tx.outlet.findUnique({
        where: { id: coupon.outletId },
        select: { codePrefix: true, businessName: true },
      })
      if (outlet) {
        const { outletCodePrefix } = await import('@/lib/offer-rules')
        prefix = outlet.codePrefix || outletCodePrefix(outlet.businessName)
      }
    }

    const claim = await tx.couponClaim.create({
      data: {
        couponId,
        userId,
        couponUnitId: unit?.id ?? null,
        uniqueCustomerCouponCode: unit?.code ?? generateCustomerCouponCode(prefix),
        qrToken: unit?.qrToken ?? generateQrToken(),
        expiresAt: unit?.expiresAt ?? coupon.validUntil,
        status: 'ACTIVE',
      },
      include: {
        coupon: { select: publicCouponSelect },
      },
    });

    return { claim, created: true as const };
  }).then(async ({ claim, created }) => {
    if (!created) {
      return sanitizeClaim(claim);
    }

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

const welcomeCouponSelect = {
  id: true,
  title: true,
  shortDescription: true,
  description: true,
  couponType: true,
  discountValue: true,
  image: true,
  bannerImage: true,
  validFrom: true,
  validUntil: true,
  termsConditions: true,
  offerRules: true,
  isWelcomeCoupon: true,
  membershipRequired: true,
  outlet: {
    select: {
      id: true,
      businessName: true,
      city: true,
      address: true,
      logo: true,
      coverImage: true,
    },
  },
} as const

type WelcomeCouponRow = {
  id: string
  title: string
  shortDescription: string | null
  description: string | null
  couponType: string
  discountValue: unknown
  image: string | null
  bannerImage: string | null
  validFrom: Date
  validUntil: Date
  termsConditions: string | null
  offerRules: unknown
  isWelcomeCoupon: boolean
  membershipRequired: boolean
  outlet: {
    id: string
    businessName: string
    city: string | null
    address: string | null
    logo: string | null
    coverImage: string | null
  } | null
}

async function formatWelcomeOffer(coupon: WelcomeCouponRow) {
  const { parseOfferRules } = await import('@/lib/offer-rules')
  const rules = parseOfferRules(coupon.offerRules)

  // Free page: show dishes/services with " / " — never "10 coupons" / "1 coupon"
  const dishParts: string[] = []
  if (rules.pickOneOptions?.length) {
    for (const o of rules.pickOneOptions) {
      if (o.label?.trim()) dishParts.push(o.label.trim())
    }
  } else if (rules.applicableItems?.length) {
    dishParts.push(...rules.applicableItems.map((s) => String(s).trim()).filter(Boolean))
  } else if (rules.applicableServices?.length) {
    dishParts.push(
      ...rules.applicableServices.map((s) => String(s).trim()).filter(Boolean),
    )
  }

  let whatYouGet =
    dishParts.length > 0
      ? dishParts.join(' / ')
      : typeof rules.complimentaryLabel === 'string'
        ? rules.complimentaryLabel
            .replace(/\bten\s*\(?\s*10\s*\)?\s*/gi, '')
            .replace(/\b\d+\s*(coupons?|certificates?|uses?|times?)\b/gi, '')
            .replace(/\bfree\b/gi, '')
            .replace(/\s*\+\s*/g, ' / ')
            .replace(/\s{2,}/g, ' ')
            .replace(/^[\s—\-–]+|[\s—\-–]+$/g, '')
            .trim()
        : null

  if (!whatYouGet) {
    whatYouGet =
      coupon.shortDescription
        ?.replace(/\bten\s*\(?\s*10\s*\)?\s*/gi, '')
        .replace(/\b\d+\s*(coupons?|certificates?)\b/gi, '')
        .replace(/\s*\+\s*/g, ' / ')
        .trim() || coupon.title
  }

  const benefit = whatYouGet

  return {
    id: coupon.id,
    title: coupon.title,
    shortDescription: coupon.shortDescription,
    description: coupon.description,
    couponType: coupon.couponType,
    discountValue: coupon.discountValue,
    benefit,
    whatYouGet,
    image:
      coupon.image ||
      coupon.bannerImage ||
      coupon.outlet?.coverImage ||
      coupon.outlet?.logo ||
      null,
    validFrom: coupon.validFrom,
    validUntil: coupon.validUntil,
    termsConditions: coupon.termsConditions,
    // Keep free cards clean — skip stack/quota rule noise
    ruleSummary: [] as string[],
    outlet: coupon.outlet,
    isWelcomeCoupon: coupon.isWelcomeCoupon,
  }
}

export async function resolveWelcomeCouponId(): Promise<string | null> {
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

  return welcomeCouponId;
}

/** All active free-welcome offers across partner outlets */
export async function listWelcomeOffers() {
  const coupons = await prisma.coupon.findMany({
    where: {
      isWelcomeCoupon: true,
      status: 'ACTIVE',
      membershipRequired: false,
      OR: [
        { outletId: null },
        { outlet: { status: 'ACTIVE' } },
      ],
    },
    select: welcomeCouponSelect,
    orderBy: [{ outlet: { businessName: 'asc' } }, { title: 'asc' }],
  })
  return Promise.all(coupons.map((c) => formatWelcomeOffer(c)))
}

/** Public preview — first welcome offer (legacy) + full list */
export async function getWelcomeOfferPreview() {
  const items = await listWelcomeOffers()
  if (!items.length) return null
  return { ...items[0], items }
}

async function findExistingWelcomeClaim(userId: string) {
  return prisma.couponClaim.findFirst({
    where: {
      userId,
      coupon: { isWelcomeCoupon: true },
    },
    include: { coupon: { select: publicCouponSelect } },
    orderBy: { claimedAt: 'asc' },
  })
}

/**
 * Signup helper — do NOT auto-pick an outlet free offer.
 * User must choose one free welcome on /claim (one per account ever).
 */
export async function claimWelcomeCoupon(_userId: string) {
  return null
}

/** Explicit welcome claim — user picks one outlet free offer */
export async function claimWelcomeCouponOrThrow(
  userId: string,
  couponId?: string | null,
) {
  const alreadyHadWelcome = await findExistingWelcomeClaim(userId)

  if (alreadyHadWelcome) {
    if (alreadyHadWelcome.status === 'ACTIVE') {
      return sanitizeClaim(alreadyHadWelcome)
    }
    throw new AppError(
      'You already used your free welcome offer',
      409,
      ErrorCodes.COUPON_LIMIT_REACHED,
    )
  }

  const targetId = couponId?.trim() || (await resolveWelcomeCouponId())
  if (!targetId) {
    throw new AppError(
      'No free welcome offer is configured right now',
      404,
      ErrorCodes.COUPON_NOT_FOUND,
    )
  }

  const coupon = await prisma.coupon.findFirst({
    where: {
      id: targetId,
      isWelcomeCoupon: true,
      status: 'ACTIVE',
      membershipRequired: false,
    },
    select: { id: true },
  })
  if (!coupon) {
    throw new AppError(
      'That free welcome offer is not available',
      404,
      ErrorCodes.COUPON_NOT_FOUND,
    )
  }

  return claimCoupon(userId, coupon.id)
}

/** Admin: add this offer to the free-welcome pool (multiple outlets allowed) */
export async function linkAsWelcomeOffer(couponId: string) {
  const coupon = await prisma.coupon.findUnique({ where: { id: couponId } })
  if (!coupon) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND)

  await prisma.$transaction([
    prisma.coupon.update({
      where: { id: couponId },
      data: {
        isWelcomeCoupon: true,
        membershipRequired: false,
        status: coupon.status === 'DISABLED' ? 'ACTIVE' : coupon.status,
      },
    }),
    prisma.systemSetting.upsert({
      where: { key: 'welcome_coupon_id' },
      create: { key: 'welcome_coupon_id', value: couponId },
      update: { value: couponId },
    }),
  ])

  if (coupon.usageLimit != null && coupon.usageLimit > 0) {
    await ensureCouponUnits(couponId, coupon.usageLimit)
  }

  return adminGetOffer(couponId)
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
  data: Prisma.CouponUncheckedCreateInput & {
    offerRules?: Prisma.InputJsonValue | null
  },
  createdById: string,
) {
  const slugBase = slugify(String(data.title));
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  let couponCode = data.couponCode as string | undefined;
  if (!couponCode) {
    if (data.outletId) {
      const outlet = await prisma.outlet.findUnique({
        where: { id: String(data.outletId) },
        select: { codePrefix: true, businessName: true },
      });
      const { outletCodePrefix } = await import('@/lib/offer-rules');
      const prefix =
        outlet?.codePrefix ||
        outletCodePrefix(outlet?.businessName ?? 'OUT');
      couponCode = generateCouponCode(prefix.slice(0, 6));
    } else {
      couponCode = generateCouponCode('LOJI');
    }
  }

  const coupon = await prisma.coupon.create({
    data: {
      ...data,
      slug,
      couponCode,
      createdById,
      offerRules: data.offerRules ?? undefined,
    },
    select: publicCouponSelect,
  });

  const qty = Number(data.usageLimit)
  if (
    coupon.status === 'ACTIVE' &&
    Number.isFinite(qty) &&
    qty > 0
  ) {
    await ensureCouponUnits(coupon.id, qty)
  }

  const type = String(data.couponType || coupon.couponType)
  const autoWelcome =
    data.isWelcomeCoupon === true ||
    type === 'FREE_ITEM' ||
    type === 'COMPLIMENTARY_VALUE' ||
    type === 'PICK_ONE_FREE'

  if (autoWelcome) {
    await linkAsWelcomeOffer(coupon.id)
    return adminGetOffer(coupon.id)
  }

  await prisma.coupon.update({
    where: { id: coupon.id },
    data: { isWelcomeCoupon: false, membershipRequired: true },
  })
  return adminGetOffer(coupon.id)
}

/** Create/top-up individual AVAILABLE voucher units for an offer */
export async function ensureCouponUnits(couponId: string, targetTotal: number) {
  const coupon = await prisma.coupon.findUnique({
    where: { id: couponId },
    select: {
      id: true,
      outletId: true,
      validUntil: true,
      outlet: { select: { codePrefix: true, businessName: true } },
    },
  })
  if (!coupon) return { created: 0 }

  const existing = await prisma.couponUnit.count({ where: { couponId } })
  const need = Math.max(0, Math.floor(targetTotal) - existing)
  if (need === 0) return { created: 0 }

  const { outletCodePrefix } = await import('@/lib/offer-rules')
  const prefix =
    coupon.outlet?.codePrefix ||
    outletCodePrefix(coupon.outlet?.businessName ?? 'LOJI')

  const rows = Array.from({ length: need }, () => ({
    couponId,
    outletId: coupon.outletId,
    code: generateCustomerCouponCode(prefix.slice(0, 6) || 'LOJI'),
    qrToken: generateQrToken(),
    status: 'AVAILABLE' as const,
    expiresAt: coupon.validUntil,
  }))

  // createMany may collide on rare unique conflicts — insert in batches with retry
  let created = 0
  for (const row of rows) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await prisma.couponUnit.create({
          data: {
            ...row,
            code:
              attempt === 0
                ? row.code
                : generateCustomerCouponCode(prefix.slice(0, 6) || 'LOJI'),
            qrToken: attempt === 0 ? row.qrToken : generateQrToken(),
          },
        })
        created += 1
        break
      } catch {
        /* unique collision — retry */
      }
    }
  }
  return { created }
}

export async function adminUpdateCoupon(
  id: string,
  data: Prisma.CouponUncheckedUpdateInput & {
    offerRules?: Prisma.InputJsonValue | null
  },
) {
  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND);

  const coupon = await prisma.coupon.update({
    where: { id },
    data: {
      ...data,
      offerRules:
        data.offerRules === undefined ? undefined : data.offerRules ?? Prisma.JsonNull,
    },
    select: publicCouponSelect,
  });

  const nextStatus = String(coupon.status)
  const qty = coupon.usageLimit != null ? Number(coupon.usageLimit) : null

  if (nextStatus === 'ACTIVE' && qty != null && qty > 0) {
    await ensureCouponUnits(id, qty)
  }

  if (nextStatus === 'DISABLED' || nextStatus === 'EXPIRED') {
    await prisma.couponUnit.updateMany({
      where: { couponId: id, status: 'AVAILABLE' },
      data: { status: nextStatus === 'EXPIRED' ? 'EXPIRED' : 'DISABLED' },
    })
  }

  if (data.isWelcomeCoupon === true) {
    await linkAsWelcomeOffer(id)
    return adminGetOffer(id)
  }

  const type = String(coupon.couponType)
  if (
    type === 'FREE_ITEM' ||
    type === 'COMPLIMENTARY_VALUE' ||
    type === 'PICK_ONE_FREE'
  ) {
    await linkAsWelcomeOffer(id)
    return adminGetOffer(id)
  }

  if (data.isWelcomeCoupon === false || data.membershipRequired === true) {
    await prisma.coupon.update({
      where: { id },
      data: { isWelcomeCoupon: false, membershipRequired: true },
    })
  }

  return adminGetOffer(id)
}

export async function adminSetOfferStatus(
  id: string,
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'DISABLED',
) {
  const existing = await prisma.coupon.findUnique({ where: { id } })
  if (!existing) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND)

  await prisma.coupon.update({ where: { id }, data: { status } })

  if (status === 'ACTIVE' && existing.usageLimit != null && existing.usageLimit > 0) {
    await ensureCouponUnits(id, existing.usageLimit)
  }
  if (status === 'DISABLED' || status === 'EXPIRED') {
    await prisma.couponUnit.updateMany({
      where: { couponId: id, status: 'AVAILABLE' },
      data: { status: status === 'EXPIRED' ? 'EXPIRED' : 'DISABLED' },
    })
  }

  return adminGetOffer(id)
}

export async function adminDuplicateOffer(id: string, createdById: string) {
  const src = await prisma.coupon.findUnique({ where: { id } })
  if (!src) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND)

  return adminCreateCoupon(
    {
      title: `${src.title} (Copy)`,
      shortDescription: src.shortDescription,
      description: src.description,
      couponType: src.couponType,
      discountValue: src.discountValue,
      brandId: src.brandId,
      outletId: src.outletId,
      categoryId: src.categoryId,
      image: src.image,
      bannerImage: src.bannerImage,
      validFrom: src.validFrom,
      validUntil: src.validUntil,
      usageLimit: src.usageLimit,
      perUserLimit: src.perUserLimit,
      membershipRequired: src.membershipRequired,
      termsConditions: src.termsConditions,
      offerRules: (src.offerRules as Prisma.InputJsonValue) ?? undefined,
      status: 'DRAFT',
      isWelcomeCoupon: false,
    },
    createdById,
  )
}

async function unitInventoryStats(couponIds: string[]) {
  if (couponIds.length === 0) {
    return new Map<
      string,
      {
        total: number
        available: number
        claimed: number
        redeemed: number
        expired: number
        disabled: number
      }
    >()
  }

  const grouped = await prisma.couponUnit.groupBy({
    by: ['couponId', 'status'],
    where: { couponId: { in: couponIds } },
    _count: { _all: true },
  })

  const map = new Map<
    string,
    {
      total: number
      available: number
      claimed: number
      redeemed: number
      expired: number
      disabled: number
    }
  >()

  for (const id of couponIds) {
    map.set(id, {
      total: 0,
      available: 0,
      claimed: 0,
      redeemed: 0,
      expired: 0,
      disabled: 0,
    })
  }

  for (const row of grouped) {
    const cur = map.get(row.couponId)
    if (!cur) continue
    const n = row._count._all
    cur.total += n
    if (row.status === 'AVAILABLE') cur.available += n
    else if (row.status === 'CLAIMED') cur.claimed += n
    else if (row.status === 'REDEEMED') cur.redeemed += n
    else if (row.status === 'EXPIRED') cur.expired += n
    else if (row.status === 'DISABLED') cur.disabled += n
  }

  return map
}

export async function adminListOffers(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query)
  const status = typeof query.status === 'string' ? query.status.trim() : ''
  const search = typeof query.search === 'string' ? query.search.trim() : ''
  const outletId =
    typeof query.outletId === 'string' ? query.outletId.trim() : ''
  const couponType =
    typeof query.couponType === 'string' ? query.couponType.trim() : ''
  const validity =
    typeof query.validity === 'string' ? query.validity.trim() : ''

  const now = new Date()
  const where: Prisma.CouponWhereInput = {
    ...(status ? { status: status as Prisma.EnumCouponStatusFilter } : {}),
    ...(outletId ? { outletId } : {}),
    ...(couponType
      ? { couponType: couponType as Prisma.EnumCouponTypeFilter }
      : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { couponCode: { contains: search, mode: 'insensitive' } },
            {
              outlet: {
                businessName: { contains: search, mode: 'insensitive' },
              },
            },
          ],
        }
      : {}),
    ...(validity === 'active'
      ? { validFrom: { lte: now }, validUntil: { gte: now } }
      : validity === 'expired'
        ? { validUntil: { lt: now } }
        : {}),
  }

  const [items, total] = await Promise.all([
    prisma.coupon.findMany({
      where,
      select: {
        ...publicCouponSelect,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.coupon.count({ where }),
  ])

  const stats = await unitInventoryStats(items.map((c) => c.id))

  return {
    items: items.map((c) => {
      const inv = stats.get(c.id) ?? {
        total: c.usageLimit ?? 0,
        available: c.usageLimit ?? 0,
        claimed: 0,
        redeemed: 0,
        expired: 0,
        disabled: 0,
      }
      // If units not yet generated, surface usageLimit as planned total
      const totalCoupons = inv.total > 0 ? inv.total : (c.usageLimit ?? 0)
      return {
        ...c,
        inventory: {
          total: totalCoupons,
          available: inv.total > 0 ? inv.available : totalCoupons,
          claimed: inv.claimed,
          redeemed: inv.redeemed,
          expired: inv.expired,
          disabled: inv.disabled,
        },
      }
    }),
    page,
    limit,
    total,
  }
}

export async function adminGetOffer(id: string) {
  const coupon = await prisma.coupon.findUnique({
    where: { id },
    select: {
      ...publicCouponSelect,
      createdAt: true,
      updatedAt: true,
      createdBy: { select: { id: true, fullName: true, email: true } },
    },
  })
  if (!coupon) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND)

  const statsMap = await unitInventoryStats([id])
  const inv = statsMap.get(id)!
  const totalCoupons = inv.total > 0 ? inv.total : (coupon.usageLimit ?? 0)

  const units = await prisma.couponUnit.findMany({
    where: { couponId: id },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: {
      id: true,
      code: true,
      status: true,
      claimedAt: true,
      redeemedAt: true,
      expiresAt: true,
      createdAt: true,
      qrToken: true,
      claimedBy: {
        select: { id: true, fullName: true, mobile: true, email: true },
      },
    },
  })

  return {
    ...coupon,
    inventory: {
      total: totalCoupons,
      available: inv.total > 0 ? inv.available : totalCoupons,
      claimed: inv.claimed,
      redeemed: inv.redeemed,
      expired: inv.expired,
      disabled: inv.disabled,
    },
    units: units.map((u) => ({
      id: u.id,
      code: u.code,
      status: u.status,
      claimedAt: u.claimedAt,
      redeemedAt: u.redeemedAt,
      expiresAt: u.expiresAt,
      createdAt: u.createdAt,
      // QR reference only — never expose full user PII in QR payloads
      qrRef: u.qrToken.slice(0, 12) + '…',
      user: u.claimedBy
        ? {
            id: u.claimedBy.id,
            name: u.claimedBy.fullName,
            mobile: u.claimedBy.mobile
              ? `${u.claimedBy.mobile.slice(0, 2)}******${u.claimedBy.mobile.slice(-2)}`
              : null,
          }
        : null,
    })),
  }
}

/** After membership buy — issue brochure packs (1 claim = 1 brochure) for finite quotas */
export async function grantMembershipBrochurePacks(userId: string, planId: string) {
  const plan = await prisma.membershipPlan.findUnique({
    where: { id: planId },
    include: {
      planOutlets: {
        include: {
          outlet: {
            select: {
              id: true,
              codePrefix: true,
              businessName: true,
              coupons: {
                where: {
                  status: 'ACTIVE',
                  membershipRequired: true,
                  isWelcomeCoupon: false,
                },
                select: {
                  id: true,
                  title: true,
                  perUserLimit: true,
                  validUntil: true,
                  offerRules: true,
                  outletId: true,
                },
              },
            },
          },
        },
      },
    },
  });
  if (!plan) return { issued: 0 };

  const { parseOfferRules } = await import('@/lib/offer-rules');
  let issued = 0;

  for (const po of plan.planOutlets) {
    const outlet = po.outlet;
    for (const coupon of outlet.coupons) {
      const rules = parseOfferRules(coupon.offerRules);
      const quota =
        rules.perUserQuota != null
          ? rules.perUserQuota
          : coupon.perUserLimit;
      if (quota == null || quota >= 900) continue;
      const count = Math.min(Math.max(1, Number(quota)), 40);

      const existing = await prisma.couponClaim.count({
        where: {
          userId,
          couponId: coupon.id,
          status: { in: ['ACTIVE', 'REDEEMED'] },
        },
      });
      const toCreate = Math.max(0, count - existing);
      if (toCreate === 0) continue;

      for (let i = 0; i < toCreate; i++) {
        try {
          await claimCoupon(userId, coupon.id, { allowMultipleActive: true })
          issued += 1
        } catch {
          break
        }
      }
    }
  }

  return { issued };
}

/** Offers assigned to this outlet — codes + stats for partner dashboard */
export async function listOutletOffers(outletId: string) {
  const outlet = await prisma.outlet.findUnique({
    where: { id: outletId },
    select: { id: true, businessName: true, codePrefix: true },
  })
  if (!outlet) throw new AppError('Outlet not found', 404, ErrorCodes.NOT_FOUND)

  const items = await prisma.coupon.findMany({
    where: { outletId },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      title: true,
      shortDescription: true,
      description: true,
      couponType: true,
      discountValue: true,
      couponCode: true,
      status: true,
      validFrom: true,
      validUntil: true,
      perUserLimit: true,
      usageLimit: true,
      membershipRequired: true,
      offerRules: true,
      termsConditions: true,
      _count: {
        select: {
          claims: true,
          redemptions: true,
        },
      },
    },
  })

  const activeClaims = await prisma.couponClaim.groupBy({
    by: ['couponId'],
    where: {
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
      coupon: { outletId },
    },
    _count: { _all: true },
  })
  const readyByCoupon = new Map(
    activeClaims.map((r) => [r.couponId, r._count._all]),
  )

  return {
    outlet,
    items: items.map((c) => ({
      id: c.id,
      title: c.title,
      shortDescription: c.shortDescription,
      description: c.description,
      couponType: c.couponType,
      discountValue: c.discountValue,
      couponCode: c.couponCode,
      status: c.status,
      validFrom: c.validFrom,
      validUntil: c.validUntil,
      perUserLimit: c.perUserLimit,
      usageLimit: c.usageLimit,
      membershipRequired: c.membershipRequired,
      offerRules: c.offerRules,
      termsConditions: c.termsConditions,
      claimsTotal: c._count.claims,
      redemptionsTotal: c._count.redemptions,
      readyToRedeem: readyByCoupon.get(c.id) ?? 0,
    })),
  }
}

/** Active member claims at this outlet — staff can match code / scan QR */
export async function listOutletReadyClaims(outletId: string, limit = 40) {
  const { maskMobile } = await import('../utils/crypto')
  const items = await prisma.couponClaim.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
      coupon: { outletId, status: 'ACTIVE' },
    },
    orderBy: { claimedAt: 'desc' },
    take: Math.min(100, Math.max(1, limit)),
    select: {
      id: true,
      uniqueCustomerCouponCode: true,
      qrToken: true,
      claimedAt: true,
      expiresAt: true,
      coupon: {
        select: {
          id: true,
          title: true,
          couponCode: true,
          couponType: true,
          discountValue: true,
        },
      },
      user: { select: { fullName: true, mobile: true } },
    },
  })

  return {
    items: items.map((c) => ({
      id: c.id,
      uniqueCustomerCouponCode: c.uniqueCustomerCouponCode,
      qrToken: c.qrToken,
      claimedAt: c.claimedAt,
      expiresAt: c.expiresAt,
      coupon: c.coupon,
      customer: {
        fullName: c.user.fullName,
        mobile: maskMobile(c.user.mobile),
      },
    })),
  }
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
