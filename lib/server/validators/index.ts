import { z } from 'zod';

export const mobileSchema = z
  .string()
  .min(10)
  .max(15)
  .regex(/^[+0-9\s-]+$/, 'Invalid mobile number');

export const requestOtpSchema = z.object({
  mobile: mobileSchema,
  purpose: z.enum(['SIGNUP', 'LOGIN', 'CHANGE_MOBILE']).default('LOGIN'),
  fullName: z.string().min(2).max(120).optional(),
});

export const verifyOtpSchema = z.object({
  mobile: mobileSchema,
  otp: z.string().length(6),
  purpose: z.enum(['SIGNUP', 'LOGIN', 'CHANGE_MOBILE']).default('LOGIN'),
  fullName: z.string().min(2).max(120).optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().email().optional(),
  mobile: mobileSchema.optional(),
  password: z.string().min(8).max(128),
}).refine((d) => d.email || d.mobile, { message: 'Email or mobile is required' });

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().nullable(),
  profileImage: z.string().url().optional().nullable(),
});

export const claimCouponSchema = z.object({}).optional();

export const validateCouponSchema = z
  .object({
    qrToken: z.string().min(16).optional(),
    couponCode: z.string().min(4).optional(),
  })
  .refine((d) => d.qrToken || d.couponCode, {
    message: 'qrToken or couponCode is required',
  });

export const redeemCouponSchema = z
  .object({
    couponClaimId: z.string().uuid().optional(),
    qrToken: z.string().min(16).optional(),
    deviceInfo: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((d) => d.couponClaimId || d.qrToken, {
    message: 'couponClaimId or qrToken is required',
  });

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().optional(),
  sort: z.string().optional(),
  status: z.string().optional(),
  category: z.string().optional(),
  outletId: z.string().uuid().optional(),
});

export const createCouponSchema = z.object({
  title: z.string().min(2).max(200),
  shortDescription: z.string().max(300).optional(),
  description: z.string().optional(),
  couponType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'SPECIAL_OFFER']),
  discountValue: z.number().nonnegative(),
  brandId: z.string().uuid().optional().nullable(),
  outletId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  couponCode: z.string().min(3).max(40).optional(),
  image: z.string().url().optional().nullable(),
  bannerImage: z.string().url().optional().nullable(),
  validFrom: z.coerce.date(),
  validUntil: z.coerce.date(),
  usageLimit: z.number().int().positive().optional().nullable(),
  perUserLimit: z.number().int().positive().default(1),
  membershipRequired: z.boolean().default(false),
  termsConditions: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'EXPIRED', 'DISABLED']).default('DRAFT'),
  isWelcomeCoupon: z.boolean().optional(),
});

export const updateCouponSchema = createCouponSchema.partial();

export const membershipSubscribeSchema = z.object({
  planId: z.string().uuid(),
});

export const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string(),
  paymentId: z.string().uuid(),
});

export const rejectApplicationSchema = z.object({
  rejectionReason: z.string().min(3).max(500),
});

export const createOutletApplicationSchema = z.object({
  businessName: z.string().min(2).max(160),
  ownerName: z.string().min(2).max(120),
  mobile: z.string().min(10).max(20),
  email: z.string().email(),
  password: z.string().min(8).max(72),
  city: z.string().min(2).max(80),
  address: z.string().min(5).max(400),
  description: z.string().max(2000).optional().nullable(),
  discount: z.union([z.string(), z.number()]).optional().nullable(),
  specialDiscount: z.union([z.string(), z.number()]).optional().nullable(),
  specialDiscountUntil: z.string().max(40).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  pincode: z.string().max(12).optional().nullable(),
  images: z
    .array(
      z.object({
        name: z.string().max(200),
        type: z.string().max(80).optional(),
        size: z.number().optional(),
      }),
    )
    .max(8)
    .optional()
    .nullable(),
  openingInfo: z
    .object({
      days: z.string().max(80).optional(),
      open: z.string().max(40).optional(),
      close: z.string().max(40).optional(),
      note: z.string().max(200).optional(),
      discountPercent: z.union([z.string(), z.number()]).optional(),
      specialDiscount: z.union([z.string(), z.number()]).optional(),
      specialDiscountUntil: z.string().max(40).optional(),
    })
    .optional()
    .nullable(),
});

export const updateOutletProfileSchema = z.object({
  businessName: z.string().min(2).max(160).optional(),
  ownerName: z.string().min(2).max(120).optional(),
  mobile: z.string().min(10).max(20).optional(),
  email: z.string().email().optional(),
  description: z.string().max(2000).optional().nullable(),
  address: z.string().min(5).max(400).optional().nullable(),
  city: z.string().min(2).max(80).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  pincode: z.string().max(12).optional().nullable(),
  logo: z.string().url().optional().nullable(),
  coverImage: z.string().url().optional().nullable(),
  openingInfo: z
    .object({
      days: z.string().max(80).optional().nullable(),
      open: z.string().max(40).optional().nullable(),
      close: z.string().max(40).optional().nullable(),
      note: z.string().max(200).optional().nullable(),
    })
    .optional()
    .nullable(),
});

export const updateStatusSchema = z.object({
  status: z.string().min(2),
});

export const createMembershipPlanSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().optional(),
  price: z.number().nonnegative(),
  currency: z.string().default('INR'),
  durationValue: z.number().int().positive(),
  durationUnit: z.enum(['DAY', 'MONTH', 'YEAR']),
  benefits: z.unknown().optional(),
  discountPercentage: z.number().min(0).max(100).optional(),
  exclusiveCouponAccess: z.boolean().default(false),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']).default('DRAFT'),
  outletIds: z.array(z.string().uuid()).optional().default([]),
});

export const updateMembershipPlanSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().nullable().optional(),
  price: z.number().nonnegative().optional(),
  durationValue: z.number().int().positive().optional(),
  durationUnit: z.enum(['DAY', 'MONTH', 'YEAR']).optional(),
  discountPercentage: z.number().min(0).max(100).nullable().optional(),
  exclusiveCouponAccess: z.boolean().optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']).optional(),
  outletIds: z.array(z.string().uuid()).optional(),
});

export const createCampaignSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().optional(),
  couponId: z.string().uuid().optional().nullable(),
  targetType: z.enum(['ALL_USERS', 'NEW_USERS', 'MEMBERS', 'CATEGORY', 'OUTLET', 'CUSTOM']),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  status: z.enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED']).default('DRAFT'),
  targets: z.array(z.object({ targetRef: z.string().optional(), metadata: z.unknown().optional() })).optional(),
});

export const updateSettingsSchema = z.record(z.string(), z.unknown());

export const createAdminSchema = z.object({
  fullName: z.string().min(2),
  email: z.string().email(),
  mobile: mobileSchema,
  password: z.string().min(8),
  role: z.enum(['ADMIN', 'MANAGER']),
  permissions: z.array(z.string()).optional(),
});
