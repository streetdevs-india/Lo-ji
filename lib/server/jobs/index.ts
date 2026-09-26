import { prisma } from '../models/prisma';
import { createInAppNotification } from '../services/notification.service';

const DAY_MS = 24 * 60 * 60 * 1000;
let started = false;

async function expireCoupons() {
  const now = new Date();
  await prisma.coupon.updateMany({
    where: { status: 'ACTIVE', validUntil: { lt: now } },
    data: { status: 'EXPIRED' },
  });
  await prisma.couponClaim.updateMany({
    where: { status: 'ACTIVE', expiresAt: { lt: now } },
    data: { status: 'EXPIRED' },
  });
}

async function expireMemberships() {
  await prisma.userMembership.updateMany({
    where: { status: 'ACTIVE', expiryDate: { lt: new Date() } },
    data: { status: 'EXPIRED' },
  });
}

async function membershipExpiryReminders() {
  const inThreeDays = new Date(Date.now() + 3 * DAY_MS);
  const soon = await prisma.userMembership.findMany({
    where: {
      status: 'ACTIVE',
      expiryDate: { lte: inThreeDays, gte: new Date() },
    },
    include: { plan: true },
    take: 100,
  });

  for (const m of soon) {
    await createInAppNotification({
      userId: m.userId,
      type: 'MEMBERSHIP_EXPIRING',
      title: 'Membership expiring soon',
      body: `Your ${m.plan.name} membership expires on ${m.expiryDate?.toDateString()}.`,
      data: { membershipId: m.id },
    });
  }
}

async function couponExpiryReminders() {
  const inTwoDays = new Date(Date.now() + 2 * DAY_MS);
  const claims = await prisma.couponClaim.findMany({
    where: {
      status: 'ACTIVE',
      expiresAt: { lte: inTwoDays, gte: new Date() },
    },
    include: { coupon: true },
    take: 100,
  });

  for (const c of claims) {
    await createInAppNotification({
      userId: c.userId,
      type: 'COUPON_EXPIRING',
      title: 'Coupon expiring soon',
      body: `${c.coupon.title} expires soon. Redeem it at a participating outlet.`,
      data: { claimId: c.id },
    });
  }
}

async function retryFailedWhatsApp() {
  const failed = await prisma.whatsAppMessage.findMany({
    where: { status: 'FAILED', retryCount: { lt: 3 } },
    take: 20,
  });
  for (const msg of failed) {
    await prisma.whatsAppMessage.update({
      where: { id: msg.id },
      data: { retryCount: { increment: 1 }, status: 'QUEUED' },
    });
  }
}

async function cleanupExpiredOtps() {
  const cutoff = new Date(Date.now() - DAY_MS);
  await prisma.otpVerification.deleteMany({ where: { expiresAt: { lt: cutoff } } });
}

async function run(name: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    console.error(`[job:${name}]`, err instanceof Error ? err.message : err);
  }
}

/** Start once per Node process (Next.js API). */
export function ensureJobsStarted() {
  if (started || typeof setInterval === 'undefined') return;
  started = true;

  setInterval(() => {
    void run('expireCoupons', expireCoupons);
    void run('expireMemberships', expireMemberships);
    void run('cleanupOtps', cleanupExpiredOtps);
  }, 15 * 60 * 1000);

  setInterval(() => {
    void run('membershipReminders', membershipExpiryReminders);
    void run('couponReminders', couponExpiryReminders);
    void run('whatsappRetries', retryFailedWhatsApp);
  }, 6 * 60 * 60 * 1000);

  setTimeout(() => {
    void run('expireCoupons', expireCoupons);
    void run('expireMemberships', expireMemberships);
  }, 10_000);
}
