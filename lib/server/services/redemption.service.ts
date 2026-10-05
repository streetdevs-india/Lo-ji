import { prisma } from '../models/prisma';
import { AppError, ErrorCodes } from '../utils/errors';
import { createInAppNotification } from './notification.service';
import { sendWhatsAppMessage } from '../integrations/whatsapp/client';
import { extractQrToken, isOutletOfferQr } from '../utils/crypto';
import {
  isBlackoutToday,
  billStackStep,
  maxStackAllowed,
  parseOfferRules,
  perUserQuotaCap,
  summarizeOfferRules,
} from '@/lib/offer-rules';
import { Prisma } from '@prisma/client';
import { generateCustomerCouponCode, generateQrToken } from '../utils/crypto';

export type ValidationStatus =
  | 'VALID'
  | 'EXPIRED'
  | 'ALREADY_REDEEMED'
  | 'DISABLED'
  | 'INVALID'
  | 'NOT_AVAILABLE_AT_THIS_OUTLET'
  | 'LIMIT_REACHED'
  | 'MEMBERSHIP_REQUIRED'
  | 'BLACKOUT'
  | 'MIN_BILL_NOT_MET';

export async function validateCouponForOutlet(input: {
  outletId: string;
  qrToken?: string;
  couponCode?: string;
}) {
  if (input.qrToken && isOutletOfferQr(input.qrToken)) {
    return {
      validationStatus: 'INVALID' as ValidationStatus,
      message:
        'This is an offer poster QR — not redeemable. Ask the customer to claim the offer and show their personal QR.',
    };
  }

  const claim = await findClaim(input.qrToken, input.couponCode);

  if (!claim) {
    return {
      validationStatus: 'INVALID' as ValidationStatus,
      message: 'Coupon not found',
    };
  }

  const result = await evaluateClaim(claim, input.outletId);
  const rules = parseOfferRules(claim.coupon.offerRules);

  let availableVouchers = 1;
  let stackStep: number | null = null;
  if (result.status === 'VALID') {
    // Free welcome = always 1 coupon per user. Multi-stack only for membership offers.
    if (claim.coupon.isWelcomeCoupon || !claim.coupon.membershipRequired) {
      availableVouchers = 1;
      stackStep = null;
    } else {
      const redeemed = await prisma.couponClaim.count({
        where: {
          userId: claim.userId,
          couponId: claim.couponId,
          status: 'REDEEMED',
        },
      });
      const cap = perUserQuotaCap(rules, claim.coupon.perUserLimit);
      const softCap =
        rules.maxStackPerBill != null && rules.maxStackPerBill > 0
          ? rules.maxStackPerBill
          : rules.perTransactionLimit != null && rules.perTransactionLimit > 1
            ? rules.perTransactionLimit
            : 10;
      const remaining =
        cap == null ? softCap : Math.max(0, cap - redeemed);
      // Remaining uses customer still has (bill amount caps how many this redeem)
      availableVouchers = Math.max(0, remaining);
      stackStep = billStackStep(rules);
    }
  }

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
              shortDescription: claim.coupon.shortDescription,
              couponType: claim.coupon.couponType,
              discountValue: claim.coupon.discountValue,
              termsConditions: claim.coupon.termsConditions,
              validFrom: claim.coupon.validFrom,
              validUntil: claim.coupon.validUntil,
              status: claim.coupon.status,
              isWelcomeCoupon: claim.coupon.isWelcomeCoupon,
              membershipRequired: claim.coupon.membershipRequired,
              offerRules: rules,
              ruleSummary: summarizeOfferRules(rules),
              benefit:
                claim.coupon.couponType === 'PERCENTAGE'
                  ? `${claim.coupon.discountValue}% OFF`
                  : claim.coupon.couponType === 'BOGO'
                    ? 'Buy 1 Get 1'
                    : claim.coupon.couponType === 'FIXED_AMOUNT' ||
                        claim.coupon.couponType === 'COMPLIMENTARY_VALUE'
                      ? `₹${claim.coupon.discountValue}`
                      : claim.coupon.shortDescription || claim.coupon.title,
              redemptionRules:
                typeof rules.redemptionRules === 'string'
                  ? rules.redemptionRules
                  : null,
              notes: typeof rules.notes === 'string' ? rules.notes : null,
            },
            customer: {
              id: claim.user.id,
              fullName: claim.user.fullName,
              mobile: maskMobilePublic(claim.user.mobile),
            },
            outlet: {
              id: claim.coupon.outlet?.id ?? null,
              businessName: claim.coupon.outlet?.businessName ?? null,
              expectedOutletId: claim.coupon.outletId,
            },
            discount: claim.coupon.discountValue,
            availableVouchers,
            billStackStep: stackStep,
            unitDiscount: claim.coupon.discountValue,
            expiry: claim.expiresAt,
            claimedAt: claim.claimedAt,
            status: claim.status,
            eligibility: true,
            uniqueCustomerCouponCode: claim.uniqueCustomerCouponCode,
            scanningOutletId: input.outletId,
          }
        : {
            couponClaimId: claim.id,
            status: claim.status,
            expiry: claim.expiresAt,
            eligibility: false,
            availableVouchers: 0,
            coupon: {
              title: claim.coupon.title,
              couponType: claim.coupon.couponType,
            },
            outlet: {
              id: claim.coupon.outlet?.id ?? null,
              businessName: claim.coupon.outlet?.businessName ?? null,
              codePrefix: claim.coupon.outlet?.codePrefix ?? null,
              expectedOutletId: claim.coupon.outletId,
            },
            uniqueCustomerCouponCode: claim.uniqueCustomerCouponCode,
            scanningOutletId: input.outletId,
          },
  };
}

export async function redeemCouponForOutlet(input: {
  outletId: string;
  outletAdminId?: string;
  couponClaimId?: string;
  qrToken?: string;
  billAmount?: number;
  vouchersToUse?: number;
  selectedItem?: string;
  deviceInfo?: Record<string, unknown>;
}) {
  const result = await prisma.$transaction(
    async (tx) => {
      let claimId = input.couponClaimId;

      if (!claimId && input.qrToken) {
        const token = extractQrToken(input.qrToken);
        const found = await tx.couponClaim.findUnique({
          where: { qrToken: token },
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
          coupon_unit_id: string | null;
        }>
      >`
        SELECT id, status, expires_at, coupon_id, user_id, coupon_unit_id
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
        if (claimRow.coupon_unit_id) {
          await tx.couponUnit.update({
            where: { id: claimRow.coupon_unit_id },
            data: { status: 'EXPIRED' },
          })
        }
        throw new AppError('Coupon has expired', 400, ErrorCodes.COUPON_EXPIRED);
      }

      const coupon = await tx.coupon.findUnique({ where: { id: claimRow.coupon_id } });
      if (!coupon || coupon.status !== 'ACTIVE') {
        throw new AppError('Coupon is not active', 400, ErrorCodes.COUPON_DISABLED);
      }

      if (coupon.validUntil < new Date()) {
        throw new AppError('Coupon has expired', 400, ErrorCodes.COUPON_EXPIRED);
      }

      if (!coupon.outletId) {
        throw new AppError(
          'Coupon is not bound to an outlet',
          403,
          ErrorCodes.COUPON_NOT_AVAILABLE_AT_OUTLET,
        );
      }
      if (coupon.outletId !== input.outletId) {
        console.warn('[redeem] cross-outlet blocked', {
          claimId: claimRow.id,
          couponOutletId: coupon.outletId,
          scanningOutletId: input.outletId,
        });
        throw new AppError(
          'Coupon is not available at this outlet',
          403,
          ErrorCodes.COUPON_NOT_AVAILABLE_AT_OUTLET,
        );
      }

      const rules = parseOfferRules(coupon.offerRules);
      if (isBlackoutToday(rules)) {
        throw new AppError(
          'Offer not valid today (blackout date)',
          400,
          ErrorCodes.INVALID_REQUEST,
        );
      }
      const wantRaw = Math.max(1, Math.floor(Number(input.vouchersToUse) || 1));

      const needsBill =
        rules.minBill != null ||
        rules.billStepAmount != null ||
        (rules.maxStackPerBill != null && rules.maxStackPerBill > 1) ||
        (wantRaw > 1 &&
          coupon.membershipRequired &&
          !coupon.isWelcomeCoupon &&
          billStackStep(rules) != null);
      if (needsBill && (input.billAmount == null || Number.isNaN(input.billAmount))) {
        throw new AppError(
          rules.minBill != null
            ? `Enter bill amount (min ₹${rules.minBill})`
            : 'Enter bill amount to redeem this offer',
          400,
          ErrorCodes.INVALID_REQUEST,
        );
      }
      if (rules.minBill != null && input.billAmount != null) {
        if (input.billAmount < rules.minBill) {
          throw new AppError(
            `Minimum bill ₹${rules.minBill} required`,
            400,
            ErrorCodes.INVALID_REQUEST,
          );
        }
      }

      const redeemedCount = await tx.couponClaim.count({
        where: {
          userId: claimRow.user_id,
          couponId: coupon.id,
          status: 'REDEEMED',
        },
      });
      const cap = perUserQuotaCap(rules, coupon.perUserLimit);
      const softCap =
        rules.maxStackPerBill != null && rules.maxStackPerBill > 0
          ? rules.maxStackPerBill
          : rules.perTransactionLimit != null && rules.perTransactionLimit > 1
            ? rules.perTransactionLimit
            : 10;
      // Free welcome / non-member offers: exactly 1 voucher. Multi only for membership.
      const remainingUses =
        coupon.isWelcomeCoupon || !coupon.membershipRequired
          ? 1
          : cap == null
            ? softCap
            : Math.max(0, cap - redeemedCount);
      const maxAllowed = maxStackAllowed(rules, {
        available: remainingUses,
        billAmount: input.billAmount,
      });
      if (maxAllowed < 1) {
        const step = billStackStep(rules);
        throw new AppError(
          step != null && input.billAmount != null
            ? `Bill too low — need at least ₹${step} for 1 voucher`
            : 'No voucher uses left for this offer',
          409,
          ErrorCodes.COUPON_LIMIT_REACHED,
        );
      }
      if (wantRaw > maxAllowed) {
        const step = billStackStep(rules);
        throw new AppError(
          coupon.isWelcomeCoupon || !coupon.membershipRequired
            ? 'Free welcome coupon — only 1 voucher per redeem'
            : step != null && input.billAmount != null
              ? `Bill ₹${input.billAmount} allows max ${maxAllowed} voucher(s) (₹${step} per voucher)`
              : `This bill / offer allows max ${maxAllowed} voucher(s)`,
          400,
          ErrorCodes.INVALID_REQUEST,
        );
      }
      const want = wantRaw;

      // Multi-voucher requires bill — ₹step (minBill / billStep) decides how many
      if (want > 1) {
        const step = billStackStep(rules);
        if (!step) {
          throw new AppError(
            'This offer allows only 1 voucher per redeem',
            400,
            ErrorCodes.INVALID_REQUEST,
          );
        }
        if (input.billAmount == null || Number.isNaN(input.billAmount)) {
          throw new AppError(
            `Enter bill amount (₹${step} bill = 1 voucher)`,
            400,
            ErrorCodes.INVALID_REQUEST,
          );
        }
      }

      if (rules.perDayLimit != null) {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const todayCount = await tx.redemption.count({
          where: {
            userId: claimRow.user_id,
            couponId: coupon.id,
            status: 'SUCCESSFUL',
            redeemedAt: { gte: start },
          },
        });
        if (todayCount + want > rules.perDayLimit) {
          const left = Math.max(0, rules.perDayLimit - todayCount);
          throw new AppError(
            left === 0
              ? 'Daily limit reached for this offer'
              : `Daily limit: only ${left} voucher(s) left today`,
            409,
            ErrorCodes.COUPON_LIMIT_REACHED,
          );
        }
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
        if (redemptionCount + want > coupon.usageLimit) {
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

      // Extra ACTIVE claims for same user + offer (multi-voucher on one bill)
      type ExtraClaimRow = {
        id: string;
        coupon_unit_id: string | null;
      };
      let extraClaims: ExtraClaimRow[] = [];
      if (want > 1) {
        extraClaims = await tx.$queryRaw<ExtraClaimRow[]>`
          SELECT id, coupon_unit_id
          FROM coupon_claims
          WHERE user_id = ${claimRow.user_id}::uuid
            AND coupon_id = ${claimRow.coupon_id}::uuid
            AND status = 'ACTIVE'
            AND id <> ${claimRow.id}::uuid
            AND expires_at > NOW()
          ORDER BY claimed_at ASC
          LIMIT ${want - 1}
          FOR UPDATE
        `;
      }

      // Auto-mint remaining vouchers from unused quota (claim-on-demand)
      const stillNeed = want - 1 - extraClaims.length;
      if (stillNeed > 0) {
        let prefix = 'LOJI';
        if (coupon.outletId) {
          const outlet = await tx.outlet.findUnique({
            where: { id: coupon.outletId },
            select: { codePrefix: true, businessName: true },
          });
          if (outlet) {
            const { outletCodePrefix } = await import('@/lib/offer-rules');
            prefix = outlet.codePrefix || outletCodePrefix(outlet.businessName);
          }
        }
        for (let i = 0; i < stillNeed; i++) {
          const minted = await tx.couponClaim.create({
            data: {
              couponId: coupon.id,
              userId: claimRow.user_id,
              uniqueCustomerCouponCode: generateCustomerCouponCode(prefix),
              qrToken: generateQrToken(),
              expiresAt: coupon.validUntil,
              status: 'ACTIVE',
            },
            select: { id: true, couponUnitId: true },
          });
          extraClaims.push({
            id: minted.id,
            coupon_unit_id: minted.couponUnitId,
          });
        }
      }

      if (1 + extraClaims.length < want) {
        throw new AppError(
          `Customer only has ${1 + extraClaims.length} voucher(s) for this offer`,
          409,
          ErrorCodes.COUPON_LIMIT_REACHED,
        );
      }

      const allClaimRows: Array<{ id: string; coupon_unit_id: string | null }> = [
        { id: claimRow.id, coupon_unit_id: claimRow.coupon_unit_id },
        ...extraClaims,
      ];

      const unitDiscount = coupon.discountValue;
      let primary:
        | Awaited<ReturnType<typeof tx.redemption.create>>
        | null = null;

      for (let i = 0; i < allClaimRows.length; i++) {
        const row = allClaimRows[i]!;
        const created = await tx.redemption.create({
          data: {
            couponClaimId: row.id,
            couponId: coupon.id,
            userId: claimRow.user_id,
            outletId: input.outletId,
            outletAdminId: input.outletAdminId,
            discountValue: unitDiscount,
            status: 'SUCCESSFUL',
            deviceInfo: {
              ...(input.deviceInfo ?? {}),
              billAmount: input.billAmount ?? null,
              vouchersToUse: want,
              voucherIndex: i + 1,
              selectedItem: input.selectedItem ?? null,
            } as Prisma.InputJsonValue,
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
        if (i === 0) primary = created;

        await tx.couponClaim.update({
          where: { id: row.id },
          data: { status: 'REDEEMED' },
        });

        if (row.coupon_unit_id) {
          await tx.couponUnit.update({
            where: { id: row.coupon_unit_id },
            data: { status: 'REDEEMED', redeemedAt: new Date() },
          });
        }
      }

      if (!primary) {
        throw new AppError('Redemption failed', 500, ErrorCodes.INTERNAL_SERVER_ERROR);
      }

      return { redemption: primary, vouchersUsed: want, unitDiscount };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );

  const { redemption, vouchersUsed, unitDiscount } = result as {
    redemption: Awaited<ReturnType<typeof prisma.redemption.create>> & {
      coupon: { id: string; title: string; couponType: string; discountValue: unknown };
      user: { id: string; fullName: string | null; mobile: string };
      outlet: { id: string; businessName: string };
    };
    vouchersUsed: number;
    unitDiscount: unknown;
  };

  await createInAppNotification({
    userId: redemption.userId,
    type: 'COUPON_REDEEMED',
    title: 'Coupon redeemed',
    body:
      vouchersUsed > 1
        ? `${redemption.coupon.title} ×${vouchersUsed} redeemed at ${redemption.outlet.businessName}.`
        : `${redemption.coupon.title} was redeemed at ${redemption.outlet.businessName}.`,
    data: { redemptionId: redemption.id, vouchersUsed },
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

  const unit = Number(unitDiscount);
  const isPercentOrBogo =
    redemption.coupon.couponType === 'PERCENTAGE' ||
    redemption.coupon.couponType === 'BOGO';
  const totalDiscount =
    !isPercentOrBogo && Number.isFinite(unit) && vouchersUsed > 1
      ? unit * vouchersUsed
      : unitDiscount;

  return {
    id: redemption.id,
    status: redemption.status,
    redeemedAt: redemption.redeemedAt,
    discountValue: redemption.discountValue,
    vouchersUsed,
    totalDiscount,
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
    const token = extractQrToken(qrToken);
    return prisma.couponClaim.findUnique({
      where: { qrToken: token },
      include: claimInclude,
    });
  }

  if (couponCode) {
    // Only the per-customer code — never the shared marketing coupon.couponCode
    // (that would resolve another customer's latest claim).
    return prisma.couponClaim.findFirst({
      where: {
        uniqueCustomerCouponCode: {
          equals: couponCode.trim(),
          mode: 'insensitive',
        },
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
      outlet: { select: { id: true, businessName: true, status: true, codePrefix: true } },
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
  if (!claim.coupon.outletId) {
    return {
      status: 'NOT_AVAILABLE_AT_THIS_OUTLET',
      message: 'Coupon is not bound to an outlet',
    };
  }
  if (claim.coupon.outletId !== outletId) {
    const name = claim.coupon.outlet?.businessName ?? 'another outlet';
    const prefix = claim.coupon.outlet?.codePrefix;
    const scanning = await prisma.outlet.findUnique({
      where: { id: outletId },
      select: { businessName: true, codePrefix: true },
    });
    const youAre = scanning
      ? `${scanning.businessName}${
          scanning.codePrefix ? ` (${scanning.codePrefix})` : ''
        }`
      : 'a different outlet';
    return {
      status: 'NOT_AVAILABLE_AT_THIS_OUTLET',
      message: prefix
        ? `Wrong outlet login. Coupon is for ${name} (${prefix}). You are logged in as ${youAre}. Log out and login with Outlet ID ${prefix}.`
        : `Wrong outlet login. Coupon is for ${name}. You are logged in as ${youAre}.`,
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

  const rules = parseOfferRules(claim.coupon.offerRules);
  if (isBlackoutToday(rules)) {
    return { status: 'BLACKOUT', message: 'Offer not valid today (blackout date)' };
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
