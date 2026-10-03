/**
 * Delete CUSTOMER users only.
 * Keeps: ADMIN / OUTLET_ADMIN / outlets / coupons / plans / applications.
 *
 * Usage: npx tsx scripts/wipe-customers.ts
 */
import { PrismaClient, UserRole } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const customers = await prisma.user.findMany({
    where: { role: UserRole.CUSTOMER },
    select: { id: true, mobile: true, fullName: true },
  })

  if (customers.length === 0) {
    console.log('No CUSTOMER users to delete.')
    return
  }

  const ids = customers.map((u) => u.id)
  console.log(`Deleting ${ids.length} CUSTOMER user(s)…`)

  // Order: child rows without Cascade, then users.
  // Do NOT touch outlets, coupons, plans, outlet admins, admin users.
  const redemptions = await prisma.redemption.deleteMany({
    where: { userId: { in: ids } },
  })
  const claims = await prisma.couponClaim.deleteMany({
    where: { userId: { in: ids } },
  })
  // Coupon units claimed by these users (if any)
  const units = await prisma.couponUnit.updateMany({
    where: { claimedByUserId: { in: ids } },
    data: { claimedByUserId: null, claimedAt: null, status: 'AVAILABLE' },
  })
  const favCoupons = await prisma.favoriteCoupon.deleteMany({
    where: { userId: { in: ids } },
  })
  const favOutlets = await prisma.favoriteOutlet.deleteMany({
    where: { userId: { in: ids } },
  })
  const memberships = await prisma.userMembership.deleteMany({
    where: { userId: { in: ids } },
  })
  const payments = await prisma.payment.deleteMany({
    where: { userId: { in: ids } },
  })
  const notifications = await prisma.notification.deleteMany({
    where: { userId: { in: ids } },
  })
  const whatsapp = await prisma.whatsAppMessage.deleteMany({
    where: { userId: { in: ids } },
  })

  // If a customer somehow created coupons/campaigns/reviews, detach — never delete those entities
  await prisma.coupon.updateMany({
    where: { createdById: { in: ids } },
    data: { createdById: null },
  })
  await prisma.campaign.updateMany({
    where: { createdById: { in: ids } },
    data: { createdById: null },
  })
  await prisma.outletApplication.updateMany({
    where: { reviewedById: { in: ids } },
    data: { reviewedById: null },
  })
  await prisma.auditLog.updateMany({
    where: { adminId: { in: ids } },
    data: { adminId: null },
  })

  const deleted = await prisma.user.deleteMany({
    where: { id: { in: ids }, role: UserRole.CUSTOMER },
  })

  // OTP rows are by mobile, not userId — clear OTP for deleted mobiles only
  const mobiles = customers.map((u) => u.mobile)
  const otps = await prisma.otpVerification.deleteMany({
    where: { mobile: { in: mobiles } },
  })

  console.log('Done. Kept admin/outlet users, outlets, coupons, plans.')
  console.log({
    customersDeleted: deleted.count,
    redemptions: redemptions.count,
    claims: claims.count,
    unitsReset: units.count,
    favCoupons: favCoupons.count,
    favOutlets: favOutlets.count,
    memberships: memberships.count,
    payments: payments.count,
    notifications: notifications.count,
    whatsapp: whatsapp.count,
    otps: otps.count,
  })
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
