/**
 * Keep one free welcome coupon; remove dummy coupons + sample customer.
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const welcome = await prisma.coupon.upsert({
    where: { couponCode: 'WELCOME20' },
    update: {
      title: 'Free welcome 20% OFF',
      shortDescription: 'Free signup welcome coupon',
      description: 'Given free on signup. Show QR at billing.',
      couponType: 'PERCENTAGE',
      discountValue: 20,
      brandId: null,
      outletId: null,
      categoryId: null,
      membershipRequired: false,
      isWelcomeCoupon: true,
      status: 'ACTIVE',
      usageLimit: 10000,
      perUserLimit: 1,
    },
    create: {
      title: 'Free welcome 20% OFF',
      slug: 'welcome-flat-20-off',
      shortDescription: 'Free signup welcome coupon',
      description: 'Given free on signup. Show QR at billing.',
      couponType: 'PERCENTAGE',
      discountValue: 20,
      couponCode: 'WELCOME20',
      validFrom: new Date(),
      validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      usageLimit: 10000,
      perUserLimit: 1,
      membershipRequired: false,
      isWelcomeCoupon: true,
      status: 'ACTIVE',
    },
  })

  // Disable every other coupon (dummy / duplicates)
  const disabled = await prisma.coupon.updateMany({
    where: { id: { not: welcome.id } },
    data: { status: 'DISABLED', isWelcomeCoupon: false },
  })

  await prisma.systemSetting.upsert({
    where: { key: 'welcome_coupon_id' },
    update: { value: welcome.id },
    create: { key: 'welcome_coupon_id', value: welcome.id },
  })
  await prisma.systemSetting.upsert({
    where: { key: 'brand_name' },
    update: { value: 'Lo-ji' },
    create: { key: 'brand_name', value: 'Lo-ji' },
  })

  // Remove sample / dummy customers (keep staff accounts)
  const dummyMobiles = ['919111222333']
  const dummies = await prisma.user.findMany({
    where: {
      role: 'CUSTOMER',
      OR: [
        { mobile: { in: dummyMobiles } },
        { fullName: { equals: 'Sample Customer', mode: 'insensitive' } },
      ],
    },
    select: { id: true, fullName: true, mobile: true },
  })

  for (const u of dummies) {
    await prisma.couponClaim.deleteMany({ where: { userId: u.id } })
    await prisma.redemption.deleteMany({ where: { userId: u.id } })
    await prisma.favoriteCoupon.deleteMany({ where: { userId: u.id } })
    await prisma.favoriteOutlet.deleteMany({ where: { userId: u.id } })
    await prisma.userMembership.deleteMany({ where: { userId: u.id } })
    await prisma.payment.deleteMany({ where: { userId: u.id } })
    await prisma.notification.deleteMany({ where: { userId: u.id } })
    await prisma.otpVerification.deleteMany({ where: { mobile: u.mobile } }).catch(() => null)
    await prisma.user.delete({ where: { id: u.id } })
  }

  console.log(
    JSON.stringify(
      {
        keptCoupon: { id: welcome.id, code: welcome.couponCode, title: welcome.title },
        disabledCoupons: disabled.count,
        removedUsers: dummies.map((u) => u.mobile),
      },
      null,
      2,
    ),
  )
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
