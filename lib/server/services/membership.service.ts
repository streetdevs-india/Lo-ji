import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { addDuration, parsePagination, slugify } from '../utils/crypto';
import {
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../integrations/razorpay/client';
import { createInAppNotification } from './notification.service';
import { sendWhatsAppMessage } from '../integrations/whatsapp/client';
import { Prisma, WebhookProvider } from '@prisma/client';
import { env } from '../config/env';

export async function ensureLojiYearlyLinksAllActiveOutlets() {
  const { LOJI_MEMBERSHIP_SLUG } = await import('@/lib/membership-pricing');
  const yearly = await prisma.membershipPlan.findUnique({
    where: { slug: LOJI_MEMBERSHIP_SLUG },
    select: { id: true },
  });
  if (!yearly) return;
  const activeOutlets = await prisma.outlet.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true },
  });
  if (activeOutlets.length === 0) return;
  await prisma.membershipPlanOutlet.createMany({
    data: activeOutlets.map((o) => ({
      planId: yearly.id,
      outletId: o.id,
    })),
    skipDuplicates: true,
  });
}

/** First free-welcome claim time for this user (starts the 24h intro window). */
export async function getWelcomeClaimedAt(
  userId: string,
): Promise<Date | null> {
  const claim = await prisma.couponClaim.findFirst({
    where: {
      userId,
      coupon: { isWelcomeCoupon: true },
    },
    select: { claimedAt: true },
    orderBy: { claimedAt: 'asc' },
  });
  return claim?.claimedAt ?? null;
}

export async function resolveUserMembershipOffer(userId?: string | null) {
  const { buildMembershipPriceOffer } = await import('@/lib/membership-pricing');
  const welcomeClaimedAt = userId ? await getWelcomeClaimedAt(userId) : null;
  return buildMembershipPriceOffer({ welcomeClaimedAt });
}

export async function listMembershipPlans(userId?: string | null) {
  const now = new Date();
  await ensureLojiYearlyLinksAllActiveOutlets();

  const {
    LOJI_MEMBERSHIP_SLUG,
    LOJI_MEMBERSHIP_INTRO_BASE,
    LOJI_MEMBERSHIP_REGULAR_BASE,
    computeMembershipGst,
  } = await import('@/lib/membership-pricing');

  // Catalogue: store regular price; personalize per-user below (intro ₹999 / 24h).
  const regularGst = computeMembershipGst(LOJI_MEMBERSHIP_REGULAR_BASE);
  const introGst = computeMembershipGst(LOJI_MEMBERSHIP_INTRO_BASE);
  await prisma.membershipPlan.updateMany({
    where: { slug: LOJI_MEMBERSHIP_SLUG },
    data: {
      name: 'Lo-ji Membership',
      price: regularGst.totalPayable,
      status: 'ACTIVE',
      benefits: {
        ...regularGst,
        introBase: LOJI_MEMBERSHIP_INTRO_BASE,
        regularBase: LOJI_MEMBERSHIP_REGULAR_BASE,
        introTotalPayable: introGst.totalPayable,
        highlights: [
          `Intro ₹${LOJI_MEMBERSHIP_INTRO_BASE} + GST (24h after free claim)`,
          `Regular ₹${LOJI_MEMBERSHIP_REGULAR_BASE} + GST`,
          '1 year partner outlet access',
          'Outlet-wise coupons & vouchers',
        ],
      },
    },
  });
  await prisma.membershipPlan.updateMany({
    where: {
      status: 'ACTIVE',
      NOT: { slug: LOJI_MEMBERSHIP_SLUG },
    },
    data: { status: 'INACTIVE' },
  });

  const plans = await prisma.membershipPlan.findMany({
    where: { status: 'ACTIVE', slug: LOJI_MEMBERSHIP_SLUG },
    include: {
      benefitItems: { where: { status: 'ACTIVE' } },
      planOutlets: {
        where: { outlet: { status: 'ACTIVE' } },
        include: {
          outlet: {
            include: {
              category: { select: { name: true, slug: true } },
              brand: { select: { name: true } },
              coupons: {
                where: {
                  status: 'ACTIVE',
                  validFrom: { lte: now },
                  validUntil: { gte: now },
                  // Member brochure only — never free-welcome offers here
                  membershipRequired: true,
                  isWelcomeCoupon: false,
                },
                select: {
                  id: true,
                  title: true,
                  shortDescription: true,
                  description: true,
                  discountValue: true,
                  couponType: true,
                  validFrom: true,
                  validUntil: true,
                  membershipRequired: true,
                  isWelcomeCoupon: true,
                  perUserLimit: true,
                  usageLimit: true,
                  termsConditions: true,
                  offerRules: true,
                  image: true,
                },
                orderBy: { createdAt: 'desc' },
              },
            },
          },
        },
      },
    },
    orderBy: { price: 'asc' },
  });

  const offer = await resolveUserMembershipOffer(userId);
  const { parseOfferRules, summarizeOfferRules } = await import(
    '@/lib/offer-rules'
  );
  return plans.map((plan) => {
    const gst = {
      basePrice: offer.basePrice,
      gstPercent: offer.gstPercent,
      gstAmount: offer.gstAmount,
      totalPayable: offer.totalPayable,
      validityLabel: offer.validityLabel,
      currency: offer.currency,
    };
    return {
      ...plan,
      outlets: plan.planOutlets.map((po) => ({
        ...po.outlet,
        coupons: (po.outlet.coupons ?? []).map((c) => {
          const rules = parseOfferRules(c.offerRules);
          const unlimited =
            rules.perUserQuota == null && (c.perUserLimit ?? 0) >= 900;
          const brochureCount = unlimited
            ? null
            : Number(rules.perUserQuota ?? c.perUserLimit ?? c.usageLimit ?? 0) ||
              null;
          const pack = unlimited
            ? 'Unlimited uses'
            : `${brochureCount ?? c.perUserLimit} uses per member`;
          const day =
            rules.perDayLimit != null ? ` · max ${rules.perDayLimit}/day` : '';
          const ruleSummary = summarizeOfferRules(rules);
          return {
            ...c,
            brochureCount,
            brochurePack: pack + day,
            offerRules: rules,
            ruleSummary,
            redemptionRules:
              typeof rules.redemptionRules === 'string'
                ? rules.redemptionRules
                : null,
            notes: typeof rules.notes === 'string' ? rules.notes : null,
          };
        }),
      })),
      gst,
      pricing: offer,
      basePrice: gst.basePrice,
      gstPercent: gst.gstPercent,
      gstAmount: gst.gstAmount,
      totalPayable: gst.totalPayable,
      price: gst.totalPayable,
    };
  });
}

const planOutletInclude = {
  planOutlets: {
    include: {
      outlet: {
        select: {
          id: true,
          businessName: true,
          city: true,
          state: true,
          address: true,
          status: true,
          category: { select: { name: true } },
        },
      },
    },
  },
} as const;

export async function adminListPlans() {
  return prisma.membershipPlan.findMany({
    include: {
      ...planOutletInclude,
      _count: { select: { planOutlets: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function adminGetPlan(id: string) {
  const plan = await prisma.membershipPlan.findUnique({
    where: { id },
    include: {
      benefitItems: true,
      ...planOutletInclude,
    },
  });
  if (!plan) throw new AppError('Plan not found', 404, ErrorCodes.NOT_FOUND);
  return plan;
}

async function syncPlanOutlets(
  planId: string,
  outletIds: string[],
  tx: Prisma.TransactionClient = prisma,
) {
  const unique = [...new Set(outletIds)];
  if (unique.length > 0) {
    const found = await tx.outlet.findMany({
      where: { id: { in: unique } },
      select: { id: true },
    });
    if (found.length !== unique.length) {
      throw new AppError('One or more outlets not found', 400, ErrorCodes.INVALID_REQUEST);
    }
  }
  await tx.membershipPlanOutlet.deleteMany({ where: { planId } });
  if (unique.length === 0) return;
  await tx.membershipPlanOutlet.createMany({
    data: unique.map((outletId) => ({ planId, outletId })),
  });
}

export async function adminCreatePlan(data: {
  name: string;
  description?: string;
  price: number;
  currency?: string;
  durationValue: number;
  durationUnit: 'DAY' | 'MONTH' | 'YEAR';
  benefits?: unknown;
  discountPercentage?: number;
  exclusiveCouponAccess?: boolean;
  status?: 'DRAFT' | 'ACTIVE' | 'INACTIVE';
  outletIds?: string[];
}) {
  const outletIds = data.outletIds ?? [];
  return prisma.$transaction(async (tx) => {
    const plan = await tx.membershipPlan.create({
      data: {
        name: data.name,
        slug: `${slugify(data.name)}-${Date.now().toString(36)}`,
        description: data.description,
        price: data.price,
        currency: data.currency ?? 'INR',
        durationValue: data.durationValue,
        durationUnit: data.durationUnit,
        benefits: data.benefits as Prisma.InputJsonValue,
        discountPercentage: data.discountPercentage,
        exclusiveCouponAccess: data.exclusiveCouponAccess ?? false,
        status: data.status ?? 'DRAFT',
      },
    });
    await syncPlanOutlets(plan.id, outletIds, tx);
    return tx.membershipPlan.findUniqueOrThrow({
      where: { id: plan.id },
      include: planOutletInclude,
    });
  });
}

export async function adminUpdatePlan(
  id: string,
  data: {
    name?: string;
    description?: string | null;
    price?: number;
    durationValue?: number;
    durationUnit?: 'DAY' | 'MONTH' | 'YEAR';
    discountPercentage?: number | null;
    exclusiveCouponAccess?: boolean;
    status?: 'DRAFT' | 'ACTIVE' | 'INACTIVE';
    outletIds?: string[];
  },
) {
  const existing = await prisma.membershipPlan.findUnique({ where: { id } });
  if (!existing) throw new AppError('Plan not found', 404, ErrorCodes.NOT_FOUND);

  return prisma.$transaction(async (tx) => {
    await tx.membershipPlan.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.durationValue !== undefined ? { durationValue: data.durationValue } : {}),
        ...(data.durationUnit !== undefined ? { durationUnit: data.durationUnit } : {}),
        ...(data.discountPercentage !== undefined
          ? { discountPercentage: data.discountPercentage }
          : {}),
        ...(data.exclusiveCouponAccess !== undefined
          ? { exclusiveCouponAccess: data.exclusiveCouponAccess }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });
    if (data.outletIds !== undefined) {
      await syncPlanOutlets(id, data.outletIds, tx);
    }
    return tx.membershipPlan.findUniqueOrThrow({
      where: { id },
      include: planOutletInclude,
    });
  });
}

export async function getMyMembership(userId: string) {
  return prisma.userMembership.findFirst({
    where: { userId, status: { in: ['ACTIVE', 'PENDING'] } },
    include: { plan: true },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createMembershipOrder(userId: string, planId: string) {
  const plan = await prisma.membershipPlan.findFirst({
    where: { id: planId, status: 'ACTIVE' },
  });
  if (!plan) throw new AppError('Membership plan not found', 404, ErrorCodes.NOT_FOUND);

  const existing = await prisma.userMembership.findFirst({
    where: { userId, status: 'ACTIVE', expiryDate: { gt: new Date() } },
  });
  if (existing) {
    throw new AppError('You already have an active membership', 409, ErrorCodes.CONFLICT);
  }

  // Charge personalised price: ₹999 intro (24h after free claim) or ₹3999 regular.
  const offer = await resolveUserMembershipOffer(userId);
  const chargeAmount = offer.totalPayable;
  const amountPaise = Math.round(chargeAmount * 100);

  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        userId,
        amount: chargeAmount,
        currency: plan.currency,
        gateway: 'RAZORPAY',
        status: 'CREATED',
        metadata: {
          basePrice: offer.basePrice,
          gstPercent: offer.gstPercent,
          gstAmount: offer.gstAmount,
          totalPayable: chargeAmount,
          pricingTier: offer.tier,
          introExpiresAt: offer.introExpiresAt,
          welcomeClaimedAt: offer.welcomeClaimedAt,
          planId: plan.id,
          planSlug: plan.slug,
        },
      },
    });

    const membership = await tx.userMembership.create({
      data: {
        userId,
        planId: plan.id,
        status: 'PENDING',
        paymentId: payment.id,
      },
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: { membershipId: membership.id },
    });

    let order;
    try {
      order = await createRazorpayOrder({
        amountPaise,
        currency: plan.currency,
        receipt: `mem_${membership.id.slice(0, 8)}`,
        notes: {
          userId,
          planId: plan.id,
          paymentId: payment.id,
          membershipId: membership.id,
          pricingTier: offer.tier,
          basePrice: String(offer.basePrice),
        },
      });
    } catch {
      throw new AppError('Failed to create payment order', 502, ErrorCodes.PAYMENT_FAILED);
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        razorpayOrderId: order.id,
        status: 'PENDING',
      },
    });

    return {
      paymentId: payment.id,
      membershipId: membership.id,
      razorpayOrderId: order.id,
      amount: chargeAmount,
      currency: plan.currency,
      keyId: env.razorpay.keyId,
      pricing: offer,
      plan: {
        id: plan.id,
        name: plan.name,
        price: chargeAmount,
        basePrice: offer.basePrice,
        pricingTier: offer.tier,
      },
    };
  });
}

export async function verifyMembershipPayment(input: {
  userId: string;
  paymentId: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  const payment = await prisma.payment.findFirst({
    where: { id: input.paymentId, userId: input.userId },
  });
  if (!payment) throw new AppError('Payment not found', 404, ErrorCodes.NOT_FOUND);

  if (payment.status === 'SUCCESS') {
    const membership = await prisma.userMembership.findFirst({
      where: { paymentId: payment.id },
      include: { plan: true },
    });
    return { payment, membership, alreadyProcessed: true };
  }

  // Bind client order id to the payment row — prevents paying a cheap order
  // then verifying against a more expensive pending payment.
  if (
    !payment.razorpayOrderId ||
    payment.razorpayOrderId !== input.razorpay_order_id
  ) {
    throw new AppError(
      'Payment order mismatch',
      400,
      ErrorCodes.PAYMENT_VERIFICATION_FAILED,
    );
  }

  const valid = verifyPaymentSignature({
    orderId: input.razorpay_order_id,
    paymentId: input.razorpay_payment_id,
    signature: input.razorpay_signature,
  });

  if (!valid) {
    throw new AppError(
      'Payment verification failed',
      400,
      ErrorCodes.PAYMENT_VERIFICATION_FAILED,
    );
  }

  return activateMembershipFromPayment({
    paymentId: payment.id,
    razorpayOrderId: input.razorpay_order_id,
    razorpayPaymentId: input.razorpay_payment_id,
    razorpaySignature: input.razorpay_signature,
  });
}

export async function activateMembershipFromPayment(input: {
  paymentId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({ where: { id: input.paymentId } });
    if (!payment) throw new AppError('Payment not found', 404, ErrorCodes.NOT_FOUND);

    if (payment.status === 'SUCCESS') {
      const membership = await tx.userMembership.findFirst({
        where: { paymentId: payment.id },
        include: { plan: true },
      });
      return { payment, membership, alreadyProcessed: true };
    }

    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'SUCCESS',
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId: input.razorpayPaymentId,
        razorpaySignature: input.razorpaySignature,
        paidAt: new Date(),
      },
    });

    const membership = await tx.userMembership.findFirst({
      where: { paymentId: payment.id },
      include: { plan: true },
    });

    if (!membership) {
      throw new AppError('Membership record missing', 500, ErrorCodes.INTERNAL_SERVER_ERROR);
    }

    const start = new Date();
    const expiry = addDuration(
      start,
      membership.plan.durationValue,
      membership.plan.durationUnit,
    );

    const activated = await tx.userMembership.update({
      where: { id: membership.id },
      data: {
        status: 'ACTIVE',
        startDate: start,
        expiryDate: expiry,
      },
      include: { plan: true },
    });

    return { payment: updatedPayment, membership: activated, alreadyProcessed: false };
  });

  if (!result.alreadyProcessed && result.membership) {
    await createInAppNotification({
      userId: result.payment.userId,
      type: 'MEMBERSHIP_ACTIVATED',
      title: 'Membership activated',
      body: `${result.membership.plan.name} is now active.`,
      data: { membershipId: result.membership.id },
    });

    try {
      const { grantMembershipBrochurePacks } = await import('./coupon.service');
      const grant = await grantMembershipBrochurePacks(
        result.payment.userId,
        result.membership.planId,
      );
      await prisma.payment.update({
        where: { id: result.payment.id },
        data: {
          metadata: {
            ...(((result.payment.metadata as Record<string, unknown> | null) ??
              {}) as Record<string, unknown>),
            brochureGrant: {
              issued: grant.issued,
              at: new Date().toISOString(),
              ok: true,
            },
          } as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Brochure grant failed';
      console.error('[membership] brochure grant failed', {
        paymentId: result.payment.id,
        userId: result.payment.userId,
        membershipId: result.membership.id,
        planId: result.membership.planId,
        error: message,
      });
      try {
        await prisma.payment.update({
          where: { id: result.payment.id },
          data: {
            metadata: {
              ...(((result.payment.metadata as Record<string, unknown> | null) ??
                {}) as Record<string, unknown>),
              brochureGrant: {
                issued: 0,
                at: new Date().toISOString(),
                ok: false,
                error: message,
              },
            } as Prisma.InputJsonValue,
          },
        });
        await createInAppNotification({
          userId: result.payment.userId,
          type: 'SYSTEM',
          title: 'Offers pending',
          body: 'Membership is active. Brochure packs could not be issued automatically — contact support if offers are missing.',
          data: {
            membershipId: result.membership.id,
            paymentId: result.payment.id,
            brochureGrantError: message,
          },
        });
      } catch (persistErr) {
        console.error('[membership] failed to persist brochure grant error', persistErr);
      }
    }

    const user = await prisma.user.findUnique({ where: { id: result.payment.userId } });
    if (user) {
      void sendWhatsAppMessage({
        mobile: user.mobile,
        userId: user.id,
        messageType: 'MEMBERSHIP_ACTIVATED',
        payload: {
          name: user.fullName ?? 'Customer',
          plan: result.membership.plan.name,
          expiry: result.membership.expiryDate?.toISOString() ?? '',
        },
      });
    }
  }

  return result;
}

export async function cancelMembership(userId: string) {
  const membership = await prisma.userMembership.findFirst({
    where: { userId, status: 'ACTIVE' },
  });
  if (!membership) {
    throw new AppError('No active membership', 404, ErrorCodes.NOT_FOUND);
  }

  // Refund rules are client-approved separately — cancellation only, no auto-refund.
  return prisma.userMembership.update({
    where: { id: membership.id },
    data: { status: 'CANCELLED', autoRenew: false },
  });
}

export async function handleRazorpayWebhook(rawBody: string, signature: string) {
  if (!verifyWebhookSignature(rawBody, signature)) {
    throw new AppError(
      'Invalid webhook signature',
      400,
      ErrorCodes.PAYMENT_VERIFICATION_FAILED,
    );
  }

  const payload = JSON.parse(rawBody) as {
    event: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          status?: string;
        };
      };
    };
  };

  const eventId =
    payload.payload?.payment?.entity?.id && payload.event
      ? `${payload.event}:${payload.payload.payment.entity.id}`
      : `${payload.event}:${Date.now()}`;

  try {
    await prisma.webhookEvent.create({
      data: {
        provider: WebhookProvider.RAZORPAY,
        eventId,
        eventType: payload.event,
        payload: payload as unknown as Prisma.InputJsonValue,
        processed: false,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return { duplicate: true };
    }
    throw err;
  }

  if (
    payload.event === 'payment.captured' &&
    payload.payload?.payment?.entity?.order_id &&
    payload.payload.payment.entity.id
  ) {
    const payment = await prisma.payment.findFirst({
      where: { razorpayOrderId: payload.payload.payment.entity.order_id },
    });

    if (payment && payment.status !== 'SUCCESS') {
      await activateMembershipFromPayment({
        paymentId: payment.id,
        razorpayOrderId: payload.payload.payment.entity.order_id,
        razorpayPaymentId: payload.payload.payment.entity.id,
      });
    }
  }

  await prisma.webhookEvent.update({
    where: {
      provider_eventId: {
        provider: WebhookProvider.RAZORPAY,
        eventId,
      },
    },
    data: { processed: true, processedAt: new Date() },
  });

  return { duplicate: false, processed: true };
}

export async function listMembers(query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query);
  const where: Prisma.UserMembershipWhereInput = {
    ...(query.status ? { status: String(query.status) as never } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.userMembership.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, mobile: true, email: true } },
        plan: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.userMembership.count({ where }),
  ]);
  return { items, page, limit, total };
}
