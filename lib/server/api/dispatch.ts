import { NextRequest } from 'next/server';
import { UserRole } from '@prisma/client';
import * as authService from '../services/auth.service';
import * as couponService from '../services/coupon.service';
import * as userService from '../services/user.service';
import * as membershipService from '../services/membership.service';
import * as notificationService from '../services/notification.service';
import * as redemptionService from '../services/redemption.service';
import * as adminService from '../services/admin.service';
import { prisma } from '../models/prisma';
import { parsePagination } from '../utils/crypto';
import { AppError, ErrorCodes } from '../utils/errors';
import { env } from '../config/env';
import { sendWhatsAppMessage } from '../integrations/whatsapp/client';
import {
  clearAuthCookie,
  optionalCustomer,
  requireAdmin,
  requireCustomer,
  requireOutlet,
  requirePermission,
  setAuthCookie,
} from '../http/auth';
import { handleRouteError, jsonError, jsonOk, jsonPaginated } from '../http/response';
import { clientIp, parseOrThrow, queryObject, rateLimit, readJson } from '../http/request';
import {
  adminLoginSchema,
  createAdminSchema,
  createCampaignSchema,
  createCouponSchema,
  createMembershipPlanSchema,
  createOutletApplicationSchema,
  membershipSubscribeSchema,
  outletLoginSchema,
  razorpayVerifySchema,
  redeemCouponSchema,
  rejectApplicationSchema,
  customerEmailLoginSchema,
  customerEmailRegisterSchema,
  customerEmailSignupOtpSchema,
  requestOtpSchema,
  updateCouponSchema,
  updateMembershipPlanSchema,
  updateProfileSchema,
  updateSettingsSchema,
  updateStatusSchema,
  updateOutletProfileSchema,
  adminUpdateOutletSchema,
  updateCampaignSchema,
  validateCouponSchema,
  verifyOtpSchema,
} from '../validators';
import { ensureJobsStarted } from '../jobs';

type Ctx = { params: string[] };

function match(parts: string[], pattern: string): Record<string, string> | null {
  const expected = pattern.split('/').filter(Boolean);
  if (expected.length !== parts.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < expected.length; i++) {
    const e = expected[i]!;
    const p = parts[i]!;
    if (e.startsWith(':')) out[e.slice(1)] = p;
    else if (e !== p) return null;
  }
  return out;
}

export async function dispatchApi(req: NextRequest, ctx: Ctx) {
  ensureJobsStarted();
  const method = req.method.toUpperCase();
  const parts = ctx.params;

  try {
    // Health
    if (method === 'GET' && parts.length === 1 && parts[0] === 'health') {
      return jsonOk({ service: 'redeem-next', ts: new Date().toISOString() }, 'REDEEM API is healthy');
    }

    // ── Auth (customer) ──
    if (method === 'POST' && match(parts, 'auth/request-otp')) {
      rateLimit(`otp:${clientIp(req)}`, 10, 15 * 60_000);
      const body = parseOrThrow<typeof requestOtpSchema._type>(requestOtpSchema, await readJson(req));
      rateLimit(`otp-mobile:${body.mobile}`, 3, 15 * 60_000);
      const data = await authService.customerRequestOtp({
        mobile: body.mobile,
        purpose: body.purpose,
        ipAddress: clientIp(req),
        email: body.email,
        fullName: body.fullName,
      });
      return jsonOk(data, 'OTP sent successfully');
    }

    if (method === 'GET' && match(parts, 'auth/msg91-widget-config')) {
      return jsonOk(authService.getMsg91WidgetPublicConfig(), 'MSG91 widget config');
    }

    if (method === 'POST' && match(parts, 'auth/verify-otp')) {
      rateLimit(`otp-verify:${clientIp(req)}`, 30, 15 * 60_000);
      const body = parseOrThrow<typeof verifyOtpSchema._type>(verifyOtpSchema, await readJson(req));
      const data = body.msg91AccessToken
        ? await authService.customerVerifyMsg91Widget({
            mobile: body.mobile,
            msg91AccessToken: body.msg91AccessToken,
            purpose: body.purpose,
            fullName: body.fullName,
            email: body.email,
          })
        : await authService.customerVerifyOtp({
            mobile: body.mobile,
            otp: body.otp!,
            purpose: body.purpose,
            fullName: body.fullName,
            email: body.email,
          });
      await setAuthCookie('customer', data.token);
      return jsonOk(
        {
          user: data.user,
          isNewUser: data.isNewUser,
          welcomeCoupon: data.welcomeCoupon,
          whatsapp: data.whatsapp,
        },
        'Authenticated successfully',
      );
    }

    if (method === 'POST' && match(parts, 'auth/resend-otp')) {
      rateLimit(`otp:${clientIp(req)}`, 10, 15 * 60_000);
      const body = parseOrThrow<typeof requestOtpSchema._type>(requestOtpSchema, await readJson(req));
      const data = await authService.customerRequestOtp({
        mobile: body.mobile,
        purpose: body.purpose,
        ipAddress: clientIp(req),
        email: body.email,
        fullName: body.fullName,
      });
      return jsonOk(data, 'OTP resent successfully');
    }

    if (method === 'POST' && match(parts, 'auth/register-email/request-otp')) {
      rateLimit(`email-reg-otp:${clientIp(req)}`, 10, 15 * 60_000);
      const body = parseOrThrow(
        customerEmailSignupOtpSchema,
        await readJson(req),
      );
      rateLimit(`email-reg-otp-addr:${body.email.toLowerCase()}`, 3, 15 * 60_000);
      const data = await authService.customerRequestEmailSignupOtp({
        fullName: body.fullName,
        email: body.email,
        mobile: body.mobile,
        ipAddress: clientIp(req),
      });
      return jsonOk(data, 'OTP sent to email');
    }

    if (method === 'POST' && match(parts, 'auth/register-email')) {
      rateLimit(`email-reg:${clientIp(req)}`, 10, 15 * 60_000);
      const body = parseOrThrow<{
        fullName: string;
        email: string;
        mobile: string;
        password: string;
        otp: string;
      }>(customerEmailRegisterSchema, await readJson(req));
      const data = await authService.customerRegisterWithEmail(body);
      await setAuthCookie('customer', data.token);
      return jsonOk(
        {
          user: data.user,
          isNewUser: data.isNewUser,
          welcomeCoupon: data.welcomeCoupon,
          whatsapp: data.whatsapp,
        },
        'Account created successfully',
        201,
      );
    }

    if (method === 'POST' && match(parts, 'auth/login-email')) {
      rateLimit(`email-login:${clientIp(req)}`, 20, 15 * 60_000);
      const body = parseOrThrow<{ email: string; password: string }>(
        customerEmailLoginSchema,
        await readJson(req),
      );
      const data = await authService.customerLoginWithEmail(body);
      await setAuthCookie('customer', data.token);
      return jsonOk(
        {
          user: data.user,
          isNewUser: data.isNewUser,
          welcomeCoupon: data.welcomeCoupon,
          whatsapp: data.whatsapp,
        },
        'Authenticated successfully',
      );
    }

    if (method === 'POST' && match(parts, 'auth/logout')) {
      await clearAuthCookie('customer');
      return jsonOk(null, 'Logged out');
    }

    if (method === 'GET' && match(parts, 'auth/me')) {
      const user = await optionalCustomer(req);
      if (!user) {
        // 200 + null = logged out (avoids noisy 401 in browser console)
        return jsonOk(null, 'Not authenticated');
      }
      return jsonOk(await authService.getMe(user.id));
    }

    // ── Customer profile / favorites / coupons ──
    if (method === 'GET' && match(parts, 'users/me')) {
      const user = await requireCustomer(req);
      const profile = await prisma.user.findUnique({
        where: { id: user.id },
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
          lastLoginAt: true,
        },
      });
      return jsonOk(profile);
    }

    if (method === 'PATCH' && match(parts, 'users/me')) {
      const user = await requireCustomer(req);
      const body = parseOrThrow(updateProfileSchema, await readJson(req));
      return jsonOk(await userService.updateProfile(user.id, body), 'Profile updated');
    }

    if (method === 'GET' && match(parts, 'users/me/activity')) {
      const user = await requireCustomer(req);
      return jsonOk(await userService.getActivity(user.id));
    }

    if (method === 'GET' && match(parts, 'coupons')) {
      const result = await couponService.listCoupons(queryObject(req));
      return jsonPaginated(result.items, result);
    }

    if (method === 'GET' && match(parts, 'coupons/welcome')) {
      const items = await couponService.listWelcomeOffers();
      return jsonOk({ items });
    }

    if (method === 'POST' && match(parts, 'coupons/welcome/claim')) {
      const user = await requireCustomer(req);
      const body = (await readJson(req)) as { couponId?: string };
      const claim = await couponService.claimWelcomeCouponOrThrow(
        user.id,
        body.couponId,
      );
      return jsonOk(claim, 'Welcome coupon claimed', 201);
    }

    {
      const m = match(parts, 'coupons/:id');
      if (m && method === 'GET') {
        return jsonOk(await couponService.getCouponById(m.id));
      }
      if (m && method === 'POST' && parts[2] === 'claim') {
        // handled below
      }
    }

    {
      const m = match(parts, 'coupons/:id/claim');
      if (m && method === 'POST') {
        const user = await requireCustomer(req);
        const claim = await couponService.claimCoupon(user.id, m.id);
        return jsonOk(claim, 'Coupon claimed successfully', 201);
      }
    }

    if (method === 'GET' && match(parts, 'users/me/coupons')) {
      const user = await requireCustomer(req);
      const result = await couponService.listMyCoupons(user.id, queryObject(req));
      return jsonPaginated(result.items, result);
    }

    {
      const m = match(parts, 'users/me/coupons/:id');
      if (m && method === 'GET') {
        const user = await requireCustomer(req);
        return jsonOk(await couponService.getMyCoupon(user.id, m.id));
      }
    }

    if (method === 'GET' && match(parts, 'users/me/favorites')) {
      const user = await requireCustomer(req);
      return jsonOk(await userService.listFavorites(user.id));
    }

    {
      const m = match(parts, 'users/me/favorites/coupons/:couponId');
      if (m && method === 'POST') {
        const user = await requireCustomer(req);
        return jsonOk(await userService.addFavoriteCoupon(user.id, m.couponId), 'Added to favorites', 201);
      }
      if (m && method === 'DELETE') {
        const user = await requireCustomer(req);
        return jsonOk(await userService.removeFavoriteCoupon(user.id, m.couponId), 'Removed from favorites');
      }
    }

    {
      const m = match(parts, 'users/me/favorites/outlets/:outletId');
      if (m && method === 'POST') {
        const user = await requireCustomer(req);
        return jsonOk(await userService.addFavoriteOutlet(user.id, m.outletId), 'Added to favorites', 201);
      }
      if (m && method === 'DELETE') {
        const user = await requireCustomer(req);
        return jsonOk(await userService.removeFavoriteOutlet(user.id, m.outletId), 'Removed from favorites');
      }
    }

    if (method === 'GET' && match(parts, 'outlets')) {
      const result = await userService.listOutlets(queryObject(req));
      return jsonPaginated(result.items, result);
    }

    {
      const m = match(parts, 'outlets/:id');
      if (m && method === 'GET') return jsonOk(await userService.getOutlet(m.id));
    }

    {
      const m = match(parts, 'outlets/:id/coupons');
      if (m && method === 'GET') {
        const result = await userService.getOutletCoupons(m.id, queryObject(req));
        return jsonPaginated(result.items, result);
      }
    }

    if (method === 'GET' && match(parts, 'categories')) {
      return jsonOk(await userService.listCategories());
    }

    {
      const m = match(parts, 'categories/:slug');
      if (m && method === 'GET') return jsonOk(await userService.getCategoryBySlug(m.slug));
    }

    if (
      method === 'POST' &&
      (match(parts, 'outlet-applications') ||
        match(parts, 'outlets/applications'))
    ) {
      const body = parseOrThrow<Parameters<typeof adminService.createOutletApplication>[0]>(
        createOutletApplicationSchema,
        await readJson(req),
      );
      const app = await adminService.createOutletApplication(body);
      return jsonOk(app, 'Application submitted successfully', 201);
    }

    if (method === 'GET' && match(parts, 'membership-plans')) {
      const user = await optionalCustomer(req);
      return jsonOk(await membershipService.listMembershipPlans(user?.id ?? null));
    }

    if (method === 'GET' && match(parts, 'users/me/membership')) {
      const user = await requireCustomer(req);
      return jsonOk(await membershipService.getMyMembership(user.id));
    }

    if (method === 'POST' && match(parts, 'memberships/subscribe')) {
      const user = await requireCustomer(req);
      const body = parseOrThrow(membershipSubscribeSchema, await readJson(req));
      return jsonOk(await membershipService.createMembershipOrder(user.id, body.planId), 'Payment order created', 201);
    }

    if (method === 'POST' && match(parts, 'memberships/cancel')) {
      const user = await requireCustomer(req);
      return jsonOk(await membershipService.cancelMembership(user.id), 'Membership cancelled');
    }

    if (method === 'POST' && match(parts, 'payments/razorpay/order')) {
      const user = await requireCustomer(req);
      const body = parseOrThrow(membershipSubscribeSchema, await readJson(req));
      return jsonOk(await membershipService.createMembershipOrder(user.id, body.planId), 'Razorpay order created', 201);
    }

    if (method === 'POST' && match(parts, 'payments/razorpay/verify')) {
      const user = await requireCustomer(req);
      const body = parseOrThrow(razorpayVerifySchema, await readJson(req));
      const result = await membershipService.verifyMembershipPayment({
        userId: user.id,
        paymentId: body.paymentId,
        razorpay_order_id: body.razorpay_order_id,
        razorpay_payment_id: body.razorpay_payment_id,
        razorpay_signature: body.razorpay_signature,
      });
      return jsonOk(result, 'Payment verified');
    }

    if (method === 'POST' && match(parts, 'payments/razorpay/webhook')) {
      const raw = await req.text();
      const signature = req.headers.get('x-razorpay-signature') ?? '';
      const result = await membershipService.handleRazorpayWebhook(raw, signature);
      return jsonOk(result);
    }

    if (method === 'GET' && match(parts, 'users/me/redemptions')) {
      const user = await requireCustomer(req);
      const q = queryObject(req);
      const { page, limit, skip } = parsePagination(q);
      const where = { userId: user.id };
      const [items, total] = await Promise.all([
        prisma.redemption.findMany({
          where,
          include: {
            coupon: { select: { id: true, title: true, discountValue: true } },
            outlet: { select: { id: true, businessName: true, city: true } },
          },
          orderBy: { redeemedAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.redemption.count({ where }),
      ]);
      return jsonPaginated(items, { page, limit, total });
    }

    if (method === 'GET' && match(parts, 'users/me/notifications')) {
      const user = await requireCustomer(req);
      const result = await notificationService.listNotifications(user.id, queryObject(req));
      return jsonPaginated(result.items, result);
    }

    if (method === 'PATCH' && match(parts, 'users/me/notifications/read-all')) {
      const user = await requireCustomer(req);
      return jsonOk(await notificationService.markAllNotificationsRead(user.id));
    }

    {
      const m = match(parts, 'users/me/notifications/:id/read');
      if (m && method === 'PATCH') {
        const user = await requireCustomer(req);
        return jsonOk(await notificationService.markNotificationRead(user.id, m.id));
      }
    }

    // ── Outlet admin ──
    if (method === 'POST' && match(parts, 'outlet/auth/login')) {
      rateLimit(`login:${clientIp(req)}`, 20, 15 * 60_000);
      const body = parseOrThrow<{
        email?: string;
        outletId?: string;
        mobile?: string;
        password: string;
      }>(outletLoginSchema, await readJson(req));
      const data = await authService.outletLogin(body);
      await setAuthCookie('outlet', data.token);
      return jsonOk({ user: data.user, outlet: data.outlet }, 'Outlet logged in');
    }

    if (method === 'POST' && match(parts, 'outlet/auth/logout')) {
      await clearAuthCookie('outlet');
      return jsonOk(null, 'Logged out');
    }

    if (method === 'GET' && match(parts, 'outlet/auth/me')) {
      const user = await requireOutlet(req);
      const outlet = user.outletId
        ? await prisma.outlet.findUnique({
            where: { id: user.outletId },
            select: {
              id: true,
              businessName: true,
              codePrefix: true,
              status: true,
            },
          })
        : null;
      return jsonOk({
        user: await authService.getMe(user.id),
        outletId: user.outletId,
        outletAdminId: user.outletAdminId,
        outlet,
      });
    }

    if (method === 'GET' && match(parts, 'outlet/dashboard')) {
      const user = await requireOutlet(req);
      if (!user.outletId) throw new AppError('Outlet context missing', 403, ErrorCodes.FORBIDDEN);
      return jsonOk(await adminService.getOutletDashboard(user.outletId));
    }

    if (method === 'GET' && match(parts, 'outlet/coupons')) {
      const user = await requireOutlet(req);
      if (!user.outletId) throw new AppError('Outlet context missing', 403, ErrorCodes.FORBIDDEN);
      return jsonOk(await couponService.listOutletOffers(user.outletId));
    }

    if (method === 'GET' && match(parts, 'outlet/claims/ready')) {
      const user = await requireOutlet(req);
      if (!user.outletId) throw new AppError('Outlet context missing', 403, ErrorCodes.FORBIDDEN);
      const q = queryObject(req);
      const limit = typeof q.limit === 'string' ? Number(q.limit) : 40;
      return jsonOk(await couponService.listOutletReadyClaims(user.outletId, limit));
    }

    if (method === 'POST' && match(parts, 'outlet/coupons/validate')) {
      const user = await requireOutlet(req);
      rateLimit(`validate:${user.outletId}`, 60, 60_000);
      const body = parseOrThrow(validateCouponSchema, await readJson(req));
      const result = await redemptionService.validateCouponForOutlet({
        outletId: user.outletId!,
        qrToken: body.qrToken,
        couponCode: body.couponCode,
      });
      return jsonOk(result, result.message);
    }

    if (method === 'POST' && match(parts, 'outlet/coupons/redeem')) {
      const user = await requireOutlet(req);
      rateLimit(`redeem:${user.outletId}`, 30, 60_000);
      const body = parseOrThrow(redeemCouponSchema, await readJson(req));
      const result = await redemptionService.redeemCouponForOutlet({
        outletId: user.outletId!,
        outletAdminId: user.outletAdminId,
        couponClaimId: body.couponClaimId,
        qrToken: body.qrToken,
        billAmount: body.billAmount,
        vouchersToUse: body.vouchersToUse,
        selectedItem: body.selectedItem,
        deviceInfo: body.deviceInfo as Record<string, unknown> | undefined,
      });
      return jsonOk(result, 'Coupon redeemed successfully');
    }

    if (method === 'GET' && match(parts, 'outlet/redemptions')) {
      const user = await requireOutlet(req);
      const result = await redemptionService.listOutletRedemptions(user.outletId!, queryObject(req));
      return jsonPaginated(result.items, result);
    }

    {
      const m = match(parts, 'outlet/redemptions/:id');
      if (m && method === 'GET') {
        const user = await requireOutlet(req);
        const item = await prisma.redemption.findFirst({
          where: { id: m.id, outletId: user.outletId },
          include: {
            coupon: true,
            user: { select: { id: true, fullName: true, mobile: true } },
          },
        });
        if (!item) throw new AppError('Redemption not found', 404, ErrorCodes.NOT_FOUND);
        return jsonOk(item);
      }
    }

    if (method === 'GET' && match(parts, 'outlet/profile')) {
      const user = await requireOutlet(req);
      return jsonOk(await prisma.outlet.findUnique({ where: { id: user.outletId } }));
    }

    if (method === 'PATCH' && match(parts, 'outlet/profile')) {
      const user = await requireOutlet(req);
      const body = parseOrThrow(updateOutletProfileSchema, await readJson(req));
      const data: Record<string, unknown> = {};
      const allowed = [
        'businessName',
        'ownerName',
        'mobile',
        'email',
        'description',
        'address',
        'city',
        'state',
        'pincode',
        'logo',
        'coverImage',
        'openingInfo',
      ] as const;
      for (const key of allowed) {
        if (body[key] !== undefined) data[key] = body[key];
      }
      if (typeof data.email === 'string') data.email = data.email.toLowerCase();
      if (typeof data.mobile === 'string') {
        data.mobile = String(data.mobile).replace(/\D/g, '');
      }
      return jsonOk(
        await prisma.outlet.update({ where: { id: user.outletId }, data: data as never }),
        'Outlet profile updated',
      );
    }

    // ── Super admin ──
    if (method === 'POST' && match(parts, 'admin/auth/login')) {
      rateLimit(`admin-login:${clientIp(req)}`, 8, 15 * 60_000);
      const body = parseOrThrow(adminLoginSchema, await readJson(req));
      const data = await authService.adminLogin(body);
      await setAuthCookie('admin', data.token);
      await adminService.writeAuditLog({
        adminId: data.user.id,
        action: 'ADMIN_LOGIN',
        module: 'AUTH',
        ipAddress: clientIp(req),
        userAgent: req.headers.get('user-agent') ?? undefined,
      });
      return jsonOk({ user: data.user }, 'Admin logged in');
    }

    if (method === 'POST' && match(parts, 'admin/auth/logout')) {
      await clearAuthCookie('admin');
      return jsonOk(null, 'Logged out');
    }

    if (method === 'GET' && match(parts, 'admin/auth/me')) {
      const user = await requireAdmin(req);
      return jsonOk(await authService.getMe(user.id));
    }

    // All remaining admin routes require auth
    if (parts[0] === 'admin') {
      const admin = await requireAdmin(req);
      rateLimit(`admin-api:${admin.id}`, 500, 15 * 60_000);

      if (method === 'GET' && match(parts, 'admin/dashboard')) {
        return jsonOk(await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS')));
      }
      if (method === 'GET' && match(parts, 'admin/analytics')) {
        return jsonOk(await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS')));
      }

      const analyticsMap: Record<string, () => Promise<unknown>> = {
        'admin/analytics/users': async () => {
          const d = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
          return { totalUsers: d.totalUsers, activeUsers: d.activeUsers, newUsers: d.newUsers, todayNewUsers: d.todayNewUsers };
        },
        'admin/analytics/coupons': async () => {
          const d = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
          return { totalCoupons: d.totalCoupons, activeCoupons: d.activeCoupons, claims: d.couponClaims, todayClaims: d.todayClaims };
        },
        'admin/analytics/redemptions': async () => {
          const d = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
          return { redemptions: d.couponRedemptions, redemptionRate: d.redemptionRate, todayRedemptions: d.todayRedemptions };
        },
        'admin/analytics/memberships': async () => {
          const d = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
          return { activeMemberships: d.activeMemberships, revenue: d.membershipRevenue };
        },
        'admin/analytics/outlets': async () => {
          const d = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
          return { totalOutlets: d.totalOutlets, activeOutlets: d.activeOutlets, pendingApplications: d.pendingApplications };
        },
      };
      const analyticsKey = parts.join('/');
      if (method === 'GET' && analyticsMap[analyticsKey]) {
        return jsonOk(await analyticsMap[analyticsKey]!());
      }

      if (method === 'GET' && match(parts, 'admin/users')) {
        await requirePermission(admin, 'users');
        const result = await adminService.listUsers(queryObject(req));
        return jsonPaginated(result.items, result);
      }

      {
        const m = match(parts, 'admin/users/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'users');
          const user = await prisma.user.findUnique({
            where: { id: m.id },
            select: {
              id: true, fullName: true, mobile: true, email: true, status: true, role: true,
              createdAt: true, lastLoginAt: true, isMobileVerified: true, isEmailVerified: true,
              profileImage: true,
            },
          });
          if (!user) throw new AppError('User not found', 404, ErrorCodes.USER_NOT_FOUND);
          const [claimsCount, redemptionsCount, membership] = await Promise.all([
            prisma.couponClaim.count({ where: { userId: m.id } }),
            prisma.redemption.count({ where: { userId: m.id } }),
            prisma.userMembership.findFirst({
              where: { userId: m.id, status: { in: ['ACTIVE', 'PENDING'] } },
              include: { plan: { select: { id: true, name: true, price: true } } },
              orderBy: { createdAt: 'desc' },
            }),
          ]);
          const { isCustomerAccountVerified } = await import('@/lib/account-verified');
          return jsonOk({
            ...user,
            isAccountVerified: isCustomerAccountVerified(user),
            counts: { claims: claimsCount, redemptions: redemptionsCount },
            membership,
          });
        }
      }

      {
        const m = match(parts, 'admin/users/:id/status');
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'users');
          const body = parseOrThrow(updateStatusSchema, await readJson(req));
          return jsonOk(await adminService.updateUserStatus(admin.id, m.id, body.status), 'User status updated');
        }
      }

      {
        const m = match(parts, 'admin/users/:id/coupons');
        if (m && method === 'GET') {
          await requirePermission(admin, 'users');
          const result = await couponService.listMyCoupons(m.id, queryObject(req));
          return jsonPaginated(result.items, result);
        }
      }

      {
        const m = match(parts, 'admin/users/:id/redemptions');
        if (m && method === 'GET') {
          await requirePermission(admin, 'users');
          const { page, limit, skip } = parsePagination(queryObject(req));
          const where = { userId: m.id };
          const [items, total] = await Promise.all([
            prisma.redemption.findMany({
              where,
              include: { coupon: true, outlet: true },
              skip,
              take: limit,
              orderBy: { redeemedAt: 'desc' },
            }),
            prisma.redemption.count({ where }),
          ]);
          return jsonPaginated(items, { page, limit, total });
        }
      }

      {
        const m = match(parts, 'admin/users/:id/membership');
        if (m && method === 'GET') {
          await requirePermission(admin, 'users');
          return jsonOk(await membershipService.getMyMembership(m.id));
        }
      }

      if (method === 'GET' && match(parts, 'admin/outlets')) {
        await requirePermission(admin, 'outlets');
        const result = await adminService.listOutletsAdmin(queryObject(req));
        return jsonPaginated(result.items, result);
      }

      {
        const m = match(parts, 'admin/outlets/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'outlets');
          const outlet = await prisma.outlet.findUnique({
            where: { id: m.id },
            include: { category: true, brand: true, admins: true },
          });
          if (!outlet) throw new AppError('Outlet not found', 404, ErrorCodes.OUTLET_NOT_FOUND);
          return jsonOk(outlet);
        }
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'outlets');
          const body = parseOrThrow(adminUpdateOutletSchema, await readJson(req));
          const updated = await prisma.outlet.update({
            where: { id: m.id },
            data: body as never,
          });
          return jsonOk(updated, 'Outlet updated');
        }
      }

      {
        const m = match(parts, 'admin/outlets/:id/status');
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'outlets');
          const body = parseOrThrow(updateStatusSchema, await readJson(req));
          return jsonOk(await adminService.updateOutletStatus(admin.id, m.id, body.status as never), 'Outlet status updated');
        }
      }

      {
        const m = match(parts, 'admin/outlets/:id/reset-password');
        if (m && method === 'POST') {
          await requirePermission(admin, 'outlets');
          return jsonOk(
            await adminService.resetOutletPassword(admin.id, m.id),
            'Outlet password reset',
          );
        }
      }

      if (method === 'GET' && match(parts, 'admin/outlet-applications')) {
        await requirePermission(admin, 'outlets');
        const q = queryObject(req);
        const { page, limit, skip } = parsePagination(q);
        const where = { ...(q.status ? { status: String(q.status) as never } : {}) };
        const [items, total] = await Promise.all([
          prisma.outletApplication.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
            select: {
              id: true,
              businessName: true,
              ownerName: true,
              mobile: true,
              email: true,
              categoryId: true,
              address: true,
              city: true,
              state: true,
              pincode: true,
              description: true,
              documents: true,
              images: true,
              logo: true,
              openingInfo: true,
              status: true,
              rejectionReason: true,
              reviewedById: true,
              reviewedAt: true,
              createdAt: true,
              updatedAt: true,
              category: { select: { id: true, name: true, slug: true } },
            },
          }),
          prisma.outletApplication.count({ where }),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      {
        const m = match(parts, 'admin/outlet-applications/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'outlets');
          const app = await prisma.outletApplication.findUnique({ where: { id: m.id } });
          if (!app) throw new AppError('Application not found', 404, ErrorCodes.NOT_FOUND);
          return jsonOk(app);
        }
      }

      {
        const m = match(parts, 'admin/outlet-applications/:id/approve');
        if (m && method === 'POST') {
          await requirePermission(admin, 'outlets');
          return jsonOk(await adminService.approveOutletApplication(admin.id, m.id), 'Outlet application approved');
        }
      }

      {
        const m = match(parts, 'admin/outlet-applications/:id/reject');
        if (m && method === 'POST') {
          await requirePermission(admin, 'outlets');
          const body = parseOrThrow(rejectApplicationSchema, await readJson(req));
          return jsonOk(
            await adminService.rejectOutletApplication(admin.id, m.id, body.rejectionReason),
            'Outlet application rejected',
          );
        }
      }

      if (method === 'GET' && match(parts, 'admin/coupons')) {
        await requirePermission(admin, 'coupons');
        const q = queryObject(req);
        const { page, limit, skip } = parsePagination(q);
        const where = {
          ...(q.status ? { status: String(q.status) as never } : {}),
          ...(q.search ? { title: { contains: String(q.search), mode: 'insensitive' as const } } : {}),
        };
        const [items, total] = await Promise.all([
          prisma.coupon.findMany({
            where,
            include: { brand: true, outlet: true, category: true },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
          prisma.coupon.count({ where }),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      if (method === 'POST' && match(parts, 'admin/coupons')) {
        await requirePermission(admin, 'coupons');
        const body = parseOrThrow(createCouponSchema, await readJson(req));
        const coupon = await couponService.adminCreateCoupon(body as never, admin.id);
        await adminService.writeAuditLog({
          adminId: admin.id,
          action: 'COUPON_CREATED',
          module: 'COUPONS',
          entityType: 'Coupon',
          entityId: coupon.id,
          description: `Created coupon ${coupon.title}`,
        });
        return jsonOk(coupon, 'Coupon created', 201);
      }

      {
        const m = match(parts, 'admin/coupons/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'coupons');
          const coupon = await prisma.coupon.findUnique({
            where: { id: m.id },
            include: { brand: true, outlet: true, category: true },
          });
          if (!coupon) throw new AppError('Coupon not found', 404, ErrorCodes.COUPON_NOT_FOUND);
          return jsonOk(coupon);
        }
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'coupons');
          const body = parseOrThrow(updateCouponSchema, await readJson(req));
          const coupon = await couponService.adminUpdateCoupon(m.id, body as never);
          await adminService.writeAuditLog({
            adminId: admin.id,
            action: 'COUPON_UPDATED',
            module: 'COUPONS',
            entityType: 'Coupon',
            entityId: coupon.id,
          });
          return jsonOk(coupon, 'Coupon updated');
        }
        if (m && method === 'DELETE') {
          await requirePermission(admin, 'coupons');
          await prisma.coupon.update({ where: { id: m.id }, data: { status: 'DISABLED' } });
          await adminService.writeAuditLog({
            adminId: admin.id,
            action: 'COUPON_DISABLED',
            module: 'COUPONS',
            entityType: 'Coupon',
            entityId: m.id,
          });
          return jsonOk(null, 'Coupon disabled');
        }
      }

      {
        const m = match(parts, 'admin/coupons/:id/status');
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'coupons');
          const body = parseOrThrow(updateStatusSchema, await readJson(req));
          const coupon = await couponService.adminSetOfferStatus(
            m.id,
            body.status as 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'DISABLED',
          );
          return jsonOk(coupon);
        }
      }

      {
        const m = match(parts, 'admin/coupons/:id/welcome');
        if (m && method === 'POST') {
          await requirePermission(admin, 'coupons');
          const coupon = await couponService.linkAsWelcomeOffer(m.id);
          await adminService.writeAuditLog({
            adminId: admin.id,
            action: 'WELCOME_COUPON_LINKED',
            module: 'COUPONS',
            entityType: 'Coupon',
            entityId: m.id,
            description: `Linked free welcome offer ${coupon.title}`,
          });
          return jsonOk(coupon, 'Free welcome offer linked');
        }
      }

      if (method === 'GET' && match(parts, 'admin/memberships/plans')) {
        await requirePermission(admin, 'memberships');
        return jsonOk(await membershipService.adminListPlans());
      }

      if (method === 'POST' && match(parts, 'admin/memberships/plans')) {
        await requirePermission(admin, 'memberships');
        const body = parseOrThrow(createMembershipPlanSchema, await readJson(req));
        return jsonOk(await membershipService.adminCreatePlan(body), 'Plan created', 201);
      }

      {
        const m = match(parts, 'admin/memberships/plans/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'memberships');
          return jsonOk(await membershipService.adminGetPlan(m.id));
        }
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'memberships');
          const body = parseOrThrow(updateMembershipPlanSchema, await readJson(req));
          return jsonOk(await membershipService.adminUpdatePlan(m.id, body), 'Plan updated');
        }
        if (m && method === 'DELETE') {
          await requirePermission(admin, 'memberships');
          await prisma.membershipPlan.update({ where: { id: m.id }, data: { status: 'INACTIVE' } });
          return jsonOk(null, 'Plan deactivated');
        }
      }

      if (method === 'GET' && match(parts, 'admin/memberships/members')) {
        await requirePermission(admin, 'memberships');
        const result = await membershipService.listMembers(queryObject(req));
        return jsonPaginated(result.items, result);
      }

      if (method === 'GET' && match(parts, 'admin/memberships/expiring')) {
        await requirePermission(admin, 'memberships');
        const inDays = Number(queryObject(req).days) || 7;
        const until = new Date(Date.now() + inDays * 86400000);
        const items = await prisma.userMembership.findMany({
          where: { status: 'ACTIVE', expiryDate: { lte: until, gte: new Date() } },
          include: {
            user: { select: { id: true, fullName: true, mobile: true } },
            plan: true,
          },
        });
        return jsonOk(items);
      }

      if (method === 'GET' && match(parts, 'admin/memberships/revenue')) {
        await requirePermission(admin, 'memberships');
        const dash = await adminService.getAdminDashboard(String(queryObject(req).range ?? '30_DAYS'));
        return jsonOk({ revenue: dash.membershipRevenue, activeMemberships: dash.activeMemberships });
      }

      if (method === 'GET' && match(parts, 'admin/redemptions')) {
        await requirePermission(admin, 'redemptions');
        const { page, limit, skip } = parsePagination(queryObject(req));
        const [items, total] = await Promise.all([
          prisma.redemption.findMany({
            include: {
              coupon: { select: { id: true, title: true } },
              user: { select: { id: true, fullName: true, mobile: true } },
              outlet: { select: { id: true, businessName: true } },
            },
            orderBy: { redeemedAt: 'desc' },
            skip,
            take: limit,
          }),
          prisma.redemption.count(),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      {
        const m = match(parts, 'admin/redemptions/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'redemptions');
          const item = await prisma.redemption.findUnique({
            where: { id: m.id },
            include: { coupon: true, user: true, outlet: true },
          });
          if (!item) throw new AppError('Redemption not found', 404, ErrorCodes.NOT_FOUND);
          return jsonOk(item);
        }
      }

      if (method === 'GET' && match(parts, 'admin/payments')) {
        await requirePermission(admin, 'payments');
        const { page, limit, skip } = parsePagination(queryObject(req));
        const [items, total] = await Promise.all([
          prisma.payment.findMany({
            include: { user: { select: { id: true, fullName: true, mobile: true } } },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
          prisma.payment.count(),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      {
        const m = match(parts, 'admin/payments/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'payments');
          const payment = await prisma.payment.findUnique({ where: { id: m.id } });
          if (!payment) throw new AppError('Payment not found', 404, ErrorCodes.NOT_FOUND);
          return jsonOk(payment);
        }
      }

      if (method === 'GET' && match(parts, 'admin/campaigns')) {
        await requirePermission(admin, 'campaigns');
        const { page, limit, skip } = parsePagination(queryObject(req));
        const [items, total] = await Promise.all([
          prisma.campaign.findMany({
            include: { targets: true, coupon: { select: { id: true, title: true } } },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
          prisma.campaign.count(),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      if (method === 'POST' && match(parts, 'admin/campaigns')) {
        await requirePermission(admin, 'campaigns');
        const body = parseOrThrow(createCampaignSchema, await readJson(req));
        return jsonOk(await adminService.createCampaign(admin.id, body), 'Campaign created', 201);
      }

      {
        const m = match(parts, 'admin/campaigns/:id');
        if (m && method === 'GET') {
          await requirePermission(admin, 'campaigns');
          const campaign = await prisma.campaign.findUnique({
            where: { id: m.id },
            include: { targets: true, events: true },
          });
          if (!campaign) throw new AppError('Campaign not found', 404, ErrorCodes.NOT_FOUND);
          return jsonOk(campaign);
        }
        if (m && method === 'PATCH') {
          await requirePermission(admin, 'campaigns');
          const body = parseOrThrow(updateCampaignSchema, await readJson(req));
          return jsonOk(
            await prisma.campaign.update({ where: { id: m.id }, data: body as never }),
          );
        }
        if (m && method === 'DELETE') {
          await requirePermission(admin, 'campaigns');
          await prisma.campaign.update({ where: { id: m.id }, data: { status: 'CANCELLED' } });
          return jsonOk(null, 'Campaign cancelled');
        }
      }

      if (method === 'GET' && match(parts, 'admin/whatsapp/status')) {
        await requirePermission(admin, 'whatsapp');
        return jsonOk({
          enabled: env.whatsapp.enabled,
          configured: Boolean(env.whatsapp.apiKey && env.whatsapp.campaignUrl),
          businessNumber: env.whatsapp.businessNumber,
          provider: 'AISENSY',
        });
      }

      if (method === 'GET' && match(parts, 'admin/whatsapp/templates')) {
        await requirePermission(admin, 'whatsapp');
        return jsonOk(await prisma.whatsAppTemplate.findMany({ orderBy: { createdAt: 'desc' } }));
      }

      if (method === 'GET' && match(parts, 'admin/whatsapp/messages')) {
        await requirePermission(admin, 'whatsapp');
        const { page, limit, skip } = parsePagination(queryObject(req));
        const [items, total] = await Promise.all([
          prisma.whatsAppMessage.findMany({
            include: {
              user: { select: { id: true, fullName: true, mobile: true } },
              template: true,
            },
            orderBy: { createdAt: 'desc' },
            skip,
            take: limit,
          }),
          prisma.whatsAppMessage.count(),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      if (method === 'POST' && match(parts, 'admin/whatsapp/test-message')) {
        await requirePermission(admin, 'whatsapp');
        const body = await readJson<{ mobile: string; messageType?: string; payload?: Record<string, unknown> }>(req);
        const result = await sendWhatsAppMessage({
          mobile: body.mobile,
          messageType: (body.messageType as never) ?? 'CAMPAIGN',
          payload: body.payload ?? { test: true },
        });
        return jsonOk(result, 'Test message queued');
      }

      if (method === 'GET' && match(parts, 'admin/admins')) {
        const allowed: UserRole[] = [UserRole.SUPER_ADMIN, UserRole.ADMIN];
        if (!allowed.includes(admin.role)) {
          throw new AppError('Insufficient permissions', 403, ErrorCodes.FORBIDDEN);
        }
        const { page, limit, skip } = parsePagination(queryObject(req));
        const where = { role: { in: ['ADMIN', 'MANAGER', 'SUPER_ADMIN'] as never[] } };
        const [items, total] = await Promise.all([
          prisma.user.findMany({
            where,
            select: {
              id: true, fullName: true, email: true, mobile: true, role: true, status: true,
              permissions: true, createdAt: true,
            },
            skip,
            take: limit,
            orderBy: { createdAt: 'desc' },
          }),
          prisma.user.count({ where }),
        ]);
        return jsonPaginated(items, { page, limit, total });
      }

      if (method === 'POST' && match(parts, 'admin/admins')) {
        if (admin.role !== UserRole.SUPER_ADMIN) {
          throw new AppError('Insufficient permissions', 403, ErrorCodes.FORBIDDEN);
        }
        const body = parseOrThrow(createAdminSchema, await readJson(req));
        return jsonOk(await adminService.createAdminUser(admin.id, body), 'Admin created', 201);
      }

      {
        const m = match(parts, 'admin/admins/:id');
        if (m && method === 'GET') {
          const row = await prisma.user.findFirst({
            where: { id: m.id, role: { in: ['ADMIN', 'MANAGER', 'SUPER_ADMIN'] } },
            select: {
              id: true, fullName: true, email: true, mobile: true, role: true, status: true, permissions: true,
            },
          });
          if (!row) throw new AppError('Admin not found', 404, ErrorCodes.USER_NOT_FOUND);
          return jsonOk(row);
        }
        if (m && method === 'PATCH') {
          if (admin.role !== UserRole.SUPER_ADMIN) {
            throw new AppError('Insufficient permissions', 403, ErrorCodes.FORBIDDEN);
          }
          const body = await readJson<Record<string, unknown>>(req);
          return jsonOk(
            await prisma.user.update({
              where: { id: m.id },
              data: {
                fullName: body.fullName as string | undefined,
                permissions: body.permissions as never,
                email: body.email as string | undefined,
              },
              select: {
                id: true, fullName: true, email: true, role: true, status: true, permissions: true,
              },
            }),
          );
        }
      }

      {
        const m = match(parts, 'admin/admins/:id/status');
        if (m && method === 'PATCH') {
          if (admin.role !== UserRole.SUPER_ADMIN) {
            throw new AppError('Insufficient permissions', 403, ErrorCodes.FORBIDDEN);
          }
          const body = parseOrThrow(updateStatusSchema, await readJson(req));
          return jsonOk(
            await prisma.user.update({
              where: { id: m.id },
              data: { status: body.status as never },
              select: { id: true, status: true },
            }),
          );
        }
      }

      if (method === 'GET' && match(parts, 'admin/settings')) {
        await requirePermission(admin, 'settings');
        return jsonOk(await adminService.getSettings());
      }

      if (method === 'PATCH' && match(parts, 'admin/settings')) {
        await requirePermission(admin, 'settings');
        const body = parseOrThrow(updateSettingsSchema, await readJson(req));
        return jsonOk(await adminService.updateSettings(admin.id, body as Record<string, unknown>), 'Settings updated');
      }

      if (method === 'GET' && match(parts, 'admin/audit-logs')) {
        await requirePermission(admin, 'audit');
        const result = await adminService.listAuditLogs(queryObject(req));
        return jsonPaginated(result.items, result);
      }
    }

    return jsonError('Route not found', 404, ErrorCodes.NOT_FOUND);
  } catch (err) {
    return handleRouteError(err);
  }
}
