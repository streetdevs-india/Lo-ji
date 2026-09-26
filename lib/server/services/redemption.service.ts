import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { createInAppNotification } from './notification.service';
import { sendWhatsAppMessage } from '../integrations/whatsapp/client';
import { Prisma } from '@prisma/client';

export type ValidationStatus =
  | 'VALID'
  | 'EXPIRED'
  | 'ALREADY_REDEEMED'
  | 'DISABLED'
  | 'INVALID'
  | 'NOT_AVAILABLE_AT_THIS_OUTLET'
  | 'LIMIT_REACHED'
  | 'MEMBERSHIP_REQUIRED';

export async function validateCouponForOutlet(input: {
  outletId: string;
  qrToken?: string;
  couponCode?: string;
}) {
  const claim = await findClaim(input.qrToken, input.couponCode);

  if (!claim) {
    return {
      validationStatus: 'INVALID' as ValidationStatus,
      message: 'Coupon not found',
    };
  }

  const result = await evaluateClaim(claim, input.outletId);

  return {
    validationStatus: result.status,
    message: result.message,
    data:
      result.status === 'VALID'
        ? {
            couponClaimId: claim.id,
            coupon: {
              id: claim.coupon.id,
              title: claim.coupon.title,
              couponType: claim.coupon.couponType,
              discountValue: claim.coupon.discountValue,
              termsConditions: claim.coupon.termsConditions,
              validUntil: claim.coupon.validUntil,
              status: claim.coupon.status,
            },
            customer: {
              id: claim.user.id,
              fullName: claim.user.fullName,
              mobile: maskMobilePublic(claim.user.mobile),
            },
            outlet: {
              id: claim.coupon.outlet?.id ?? null,
              businessName: claim.coupon.outlet?.businessName ?? null,
            },
            discount: claim.coupon.discountValue,
            expiry: claim.expiresAt,
            status: claim.status,
            eligibility: true,
            uniqueCustomerCouponCode: claim.uniqueCustomerCouponCode,
          }
        : {
            couponClaimId: claim.id,
            status: claim.status,
            expiry: claim.expiresAt,
            eligibility: false,
          },
  };
}

export async function redeemCouponForOutlet(input: {
  outletId: string;
  outletAdminId?: string;
  couponClaimId?: string;
  qrToken?: string;
  deviceInfo?: Record<string, unknown>;
}) {
  const redemption = await prisma.$transaction(
    async (tx) => {
      let claimId = input.couponClaimId;

      if (!claimId && input.qrToken) {
        const found = await tx.couponClaim.findUnique({
          where: { qrToken: input.qrToken },
          select: { id: true },
        });
        if (!found) {
          throw new AppError('Invalid QR token', 404, ErrorCodes.COUPON_NOT_FOUND);
        }
        claimId = found.id;
      }

      if (!claimId) {
        throw new AppError('couponClaimId or qrToken required', 400, ErrorCodes.INVALID_REQUEST);
      }

      // Row lock to prevent concurrent double-redemption
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          expires_at: Date;
          coupon_id: string;
          user_id: string;
        }>
      >`
        SELECT id, status, expires_at, coupon_id, user_id
        FROM coupon_claims
        WHERE id = ${claimId}::uuid
        FOR UPDATE
      `;

      const claimRow = locked[0];
      if (!claimRow) {
        throw new AppError('Coupon claim not found', 404, ErrorCodes.COUPON_NOT_FOUND);
      }

      if (claimRow.status === 'REDEEMED') {
        throw new AppError(
          'Coupon has already been redeemed',
          409,
          ErrorCodes.COUPON_ALREADY_REDEEMED,
        );
      }

      if (claimRow.status === 'DISABLED') {
        throw new AppError('Coupon is disabled', 400, ErrorCodes.COUPON_DISABLED);
      }

      if (claimRow.status === 'EXPIRED' || new Date(claimRow.expires_at) < new Date()) {
        await tx.couponClaim.update({
          where: { id: claimRow.id },
          data: { status: 'EXPIRED' },
        });
        throw new AppError('Coupon has expired', 400, ErrorCodes.COUPON_EXPIRED);
      }

      const coupon = await tx.coupon.findUnique({ where: { id: claimRow.coupon_id } });
      if (!coupon || coupon.status !== 'ACTIVE') {
        throw new AppError('Coupon is not active', 400, ErrorCodes.COUPON_DISABLED);
      }

      if (coupon.validUntil < new Date()) {
        throw new AppError('Coupon has expired', 400, ErrorCodes.COUPON_EXPIRED);
      }

      if (coupon.outletId && coupon.outletId !== input.outletId) {
        throw new AppError(
          'Coupon is not available at this outlet',
          403,
          ErrorCodes.COUPON_NOT_AVAILABLE_AT_OUTLET,
        );
      }

      if (coupon.membershipRequired) {
        const membership = await tx.userMembership.findFirst({
          where: {
            userId: claimRow.user_id,
            status: 'ACTIVE',
            expiryDate: { gt: new Date() },
          },
        });
        if (!membership) {
          throw new AppError('Membership required', 403, ErrorCodes.MEMBERSHIP_REQUIRED);
        }
      }

      if (coupon.usageLimit != null) {
        const redemptionCount = await tx.redemption.count({
          where: { couponId: coupon.id, status: 'SUCCESSFUL' },
        });
        if (redemptionCount >= coupon.usageLimit) {
          throw new AppError('Coupon usage limit reached', 409, ErrorCodes.COUPON_LIMIT_REACHED);
        }
      }

      const existingRedemption = await tx.redemption.findUnique({
        where: { couponClaimId: claimRow.id },
      });
      if (existingRedemption) {
        throw new AppError(
          'Coupon has already been redeemed',
          409,
          ErrorCodes.COUPON_ALREADY_REDEEMED,
        );
      }

      const created = await tx.redemption.create({
        data: {
          couponClaimId: claimRow.id,
          couponId: coupon.id,
          userId: claimRow.user_id,
          outletId: input.outletId,
          outletAdminId: input.outletAdminId,
          discountValue: coupon.discountValue,
          status: 'SUCCESSFUL',
          deviceInfo: (input.deviceInfo as Prisma.InputJsonValue) ?? undefined,
        },
        include: {
          coupon: {
            select: {
              id: true,
              title: true,
              couponType: true,
              discountValue: true,
            },
          },
          user: { select: { id: true, fullName: true, mobile: true } },
          outlet: { select: { id: true, businessName: true } },
        },
      });

      await tx.couponClaim.update({
        where: { id: claimRow.id },
        data: { status: 'REDEEMED' },
      });

      return created;
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  await createInAppNotification({
    userId: redemption.userId,
    type: 'COUPON_REDEEMED',
    title: 'Coupon redeemed',
    body: `${redemption.coupon.title} was redeemed at ${redemption.outlet.businessName}.`,
    data: { redemptionId: redemption.id },
  });

  void sendWhatsAppMessage({
    mobile: redemption.user.mobile,
    userId: redemption.userId,
    messageType: 'COUPON_REDEEMED',
    payload: {
      name: redemption.user.fullName ?? 'Customer',
      coupon: redemption.coupon.title,
      outlet: redemption.outlet.businessName,
    },
  });

  return {
    id: redemption.id,
    status: redemption.status,
    redeemedAt: redemption.redeemedAt,
    discountValue: redemption.discountValue,
    coupon: redemption.coupon,
    customer: {
      id: redemption.user.id,
      fullName: redemption.user.fullName,
      mobile: maskMobilePublic(redemption.user.mobile),
    },
    outlet: redemption.outlet,
  };
}

async function findClaim(qrToken?: string, couponCode?: string) {
  if (qrToken) {
    return prisma.couponClaim.findUnique({
      where: { qrToken },
      include: claimInclude,
    });
  }

  if (couponCode) {
    return prisma.couponClaim.findFirst({
      where: {
        OR: [
          { uniqueCustomerCouponCode: couponCode },
          { coupon: { couponCode } },
        ],
      },
      include: claimInclude,
      orderBy: { claimedAt: 'desc' },
    });
  }

  return null;
}

const claimInclude = {
  coupon: {
    include: {
      outlet: { select: { id: true, businessName: true, status: true } },
    },
  },
  user: { select: { id: true, fullName: true, mobile: true, status: true } },
} as const;

async function evaluateClaim(
  claim: NonNullable<Awaited<ReturnType<typeof findClaim>>>,
  outletId: string,
): Promise<{ status: ValidationStatus; message: string }> {
  if (claim.status === 'REDEEMED') {
    return { status: 'ALREADY_REDEEMED', message: 'Coupon has already been redeemed' };
  }
  if (claim.status === 'DISABLED' || claim.coupon.status === 'DISABLED') {
    return { status: 'DISABLED', message: 'Coupon is disabled' };
  }
  if (
    claim.status === 'EXPIRED' ||
    claim.expiresAt < new Date() ||
    claim.coupon.validUntil < new Date()
  ) {
    return { status: 'EXPIRED', message: 'Coupon has expired' };
  }
  if (claim.coupon.status !== 'ACTIVE') {
    return { status: 'DISABLED', message: 'Coupon is not active' };
  }
  if (claim.coupon.outletId && claim.coupon.outletId !== outletId) {
    return {
      status: 'NOT_AVAILABLE_AT_THIS_OUTLET',
      message: 'Coupon is not available at this outlet',
    };
  }
  if (claim.user.status !== 'ACTIVE') {
    return { status: 'INVALID', message: 'Customer account is not active' };
  }

  if (claim.coupon.membershipRequired) {
    const membership = await prisma.userMembership.findFirst({
      where: {
        userId: claim.userId,
        status: 'ACTIVE',
        expiryDate: { gt: new Date() },
      },
    });
    if (!membership) {
      return { status: 'MEMBERSHIP_REQUIRED', message: 'Active membership required' };
    }
  }

  if (claim.coupon.usageLimit != null) {
    const count = await prisma.redemption.count({
      where: { couponId: claim.couponId, status: 'SUCCESSFUL' },
    });
    if (count >= claim.coupon.usageLimit) {
      return { status: 'LIMIT_REACHED', message: 'Coupon usage limit reached' };
    }
  }

  return { status: 'VALID', message: 'Coupon is valid' };
}

function maskMobilePublic(mobile: string) {
  const d = mobile.replace(/\D/g, '');
  if (d.length < 4) return '****';
  return `${d.slice(0, 2)}${'X'.repeat(d.length - 4)}${d.slice(-2)}`;
}

export async function listOutletRedemptions(
  outletId: string,
  query: Record<string, unknown>,
) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const where = { outletId };
  const [items, total] = await Promise.all([
    prisma.redemption.findMany({
      where,
      include: {
        coupon: { select: { id: true, title: true, discountValue: true } },
        user: { select: { id: true, fullName: true, mobile: true } },
      },
      orderBy: { redeemedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.redemption.count({ where }),
  ]);

  return {
    items: items.map((r) => ({
      ...r,
      user: { ...r.user, mobile: maskMobilePublic(r.user.mobile) },
    })),
    page,
    limit,
    total,
  };
}
