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
  email: z.string().email().optional(),
});

export const verifyOtpSchema = z
  .object({
    mobile: mobileSchema,
    otp: z.string().min(4).max(8).optional(),
    msg91AccessToken: z.string().min(20).max(4096).optional(),
    purpose: z.enum(['SIGNUP', 'LOGIN', 'CHANGE_MOBILE']).default('LOGIN'),
    fullName: z.string().min(2).max(120).optional(),
    email: z.string().email().optional(),
  })
  .refine((d) => Boolean(d.otp || d.msg91AccessToken), {
    message: 'OTP or MSG91 access token is required',
  })
  .refine((d) => !(d.otp && d.msg91AccessToken), {
    message: 'Send either OTP or MSG91 access token, not both',
  });

export const customerEmailRegisterSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: mobileSchema,
  password: z.string().min(8).max(72),
  otp: z.string().length(6),
});

export const customerEmailSignupOtpSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  mobile: mobileSchema,
  password: z.string().min(8).max(72),
});

export const customerEmailLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const adminLoginSchema = z.object({
  email: z.string().email().optional(),
  mobile: mobileSchema.optional(),
  password: z.string().min(8).max(128),
}).refine((d) => d.email || d.mobile, { message: 'Email or mobile is required' });

/** Outlet login: email, mobile, or public Outlet ID (e.g. LJ-PDD001) */
export const outletLoginSchema = z
  .object({
    email: z.string().min(2).max(160).optional(),
    outletId: z.string().min(2).max(40).optional(),
    mobile: mobileSchema.optional(),
    password: z.string().min(8).max(128),
  })
  .refine((d) => d.email || d.outletId || d.mobile, {
    message: 'Outlet ID, email, or mobile is required',
  });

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
    billAmount: z.number().nonnegative().optional(),
    vouchersToUse: z.number().int().positive().optional(),
    selectedItem: z.string().max(120).optional(),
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
  couponType: z.enum([
    'PERCENTAGE',
    'FIXED_AMOUNT',
    'SPECIAL_OFFER',
    'BOGO',
    'FREE_ITEM',
    'COMPLIMENTARY_VALUE',
    'GIFT_CERTIFICATE',
    'PACKAGE',
    'PICK_ONE_FREE',
    'CUSTOM',
  ]),
  discountValue: z.number().nonnegative(),
  brandId: z.string().uuid().optional().nullable(),
  outletId: z.string().uuid().optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  couponCode: z.string().min(3).max(40).optional(),
  image: z.string().max(800_000).optional().nullable(),
  bannerImage: z.string().max(800_000).optional().nullable(),
  validFrom: z.coerce.date(),
  validUntil: z.coerce.date(),
  usageLimit: z.number().int().positive().optional().nullable(),
  perUserLimit: z.number().int().positive().default(1),
  membershipRequired: z.boolean().default(false),
  termsConditions: z.string().optional().nullable(),
  offerRules: z.record(z.string(), z.unknown()).optional().nullable(),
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
  password: z.string().min(8).max(72).optional().nullable(),
  category: z.string().min(2).max(80).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  city: z.string().min(2).max(80),
  address: z.string().min(5).max(400),
  description: z.string().max(2000).optional().nullable(),
  discount: z.union([z.string(), z.number()]).optional().nullable(),
  specialDiscount: z.union([z.string(), z.number()]).optional().nullable(),
  specialDiscountUntil: z.string().max(40).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  pincode: z.string().max(12).optional().nullable(),
  capacityMin: z.union([z.string(), z.number()]).optional().nullable(),
  capacityMax: z.union([z.string(), z.number()]).optional().nullable(),
  capacity: z.union([z.string(), z.number()]).optional().nullable(),
  serviceRange: z.string().max(200).optional().nullable(),
  offerOn: z.array(z.string().max(80)).max(24).optional().nullable(),
  logo: z.string().max(800_000).optional().nullable(),
  coverImage: z.string().max(800_000).optional().nullable(),
  googleMapsUrl: z.string().max(2000).optional().nullable(),
  images: z
    .array(
      z.union([
        z.string().max(800_000),
        z.object({
          name: z.string().max(200),
          type: z.string().max(80).optional(),
          size: z.number().optional(),
          dataUrl: z.string().max(800_000).optional(),
        }),
      ]),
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
      capacityMin: z.union([z.string(), z.number()]).optional(),
      capacityMax: z.union([z.string(), z.number()]).optional(),
      capacity: z.union([z.string(), z.number()]).optional(),
      serviceRange: z.string().max(200).optional(),
      offerOn: z.array(z.string().max(80)).max(24).optional(),
      category: z.string().max(80).optional(),
      googleMapsUrl: z.string().max(2000).optional(),
      coverImage: z.string().max(800_000).optional(),
      schedule: z
        .array(
          z.object({
            day: z.string().max(20),
            open: z.string().max(20).optional(),
            close: z.string().max(20).optional(),
            closed: z.boolean().optional(),
          }),
        )
        .max(7)
        .optional(),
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

/** Admin PATCH /admin/outlets/:id — whitelist only (no password / status / relations). */
export const adminUpdateOutletSchema = z
  .object({
    businessName: z.string().min(2).max(160).optional(),
    ownerName: z.string().min(2).max(120).optional(),
    mobile: z.string().min(10).max(20).optional(),
    email: z.string().email().optional().nullable(),
    description: z.string().max(2000).optional().nullable(),
    address: z.string().min(5).max(400).optional().nullable(),
    city: z.string().min(2).max(80).optional().nullable(),
    state: z.string().max(80).optional().nullable(),
    pincode: z.string().max(12).optional().nullable(),
    logo: z.string().url().optional().nullable(),
    coverImage: z.string().url().optional().nullable(),
    categoryId: z.string().uuid().optional().nullable(),
    brandId: z.string().uuid().optional().nullable(),
    latitude: z.number().optional().nullable(),
    longitude: z.number().optional().nullable(),
    openingInfo: z
      .object({
        days: z.string().max(80).optional().nullable(),
        open: z.string().max(40).optional().nullable(),
        close: z.string().max(40).optional().nullable(),
        note: z.string().max(200).optional().nullable(),
      })
      .optional()
      .nullable(),
  })
  .strict();

/** Admin PATCH /admin/campaigns/:id — whitelist only. */
export const updateCampaignSchema = z
  .object({
    name: z.string().min(2).max(160).optional(),
    description: z.string().max(2000).optional().nullable(),
    couponId: z.string().uuid().optional().nullable(),
    targetType: z
      .enum(['ALL_USERS', 'NEW_USERS', 'MEMBERS', 'CATEGORY', 'OUTLET', 'CUSTOM'])
      .optional(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    status: z
      .enum(['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED'])
      .optional(),
  })
  .strict();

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
