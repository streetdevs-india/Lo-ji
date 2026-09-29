/**
 * Create / link Free Welcome offer for /claim
 * Run: npx tsx scripts/seed-welcome-offer.ts
 */
import path from 'path'
import crypto from 'crypto'
import dotenv from 'dotenv'
import { PrismaClient } from '@prisma/client'

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const prisma = new PrismaClient()

async function main() {
  const existing = await prisma.coupon.findFirst({
    where: { isWelcomeCoupon: true, status: 'ACTIVE' },
    select: {
      id: true,
      title: true,
      couponCode: true,
      outlet: { select: { businessName: true } },
    },
  })

  if (existing) {
    await prisma.systemSetting.upsert({
      where: { key: 'welcome_coupon_id' },
      create: { key: 'welcome_coupon_id', value: existing.id },
      update: { value: existing.id },
    })
    const units = await prisma.couponUnit.count({
      where: { couponId: existing.id, status: 'AVAILABLE' },
    })
    if (units === 0) {
      const until = new Date()
      until.setFullYear(until.getFullYear() + 1)
      for (let i = 0; i < 50; i++) {
        try {
          await prisma.couponUnit.create({
            data: {
              couponId: existing.id,
              code: `LJ-W${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
              qrToken: crypto.randomBytes(32).toString('base64url'),
              status: 'AVAILABLE',
              expiresAt: until,
            },
          })
        } catch {
          /* unique retry skip */
        }
      }
    }
    console.log('Welcome already active:', {
      id: existing.id,
      title: existing.title,
      code: existing.couponCode,
      outlet: existing.outlet?.businessName ?? null,
    })
    return
  }

  const outlet = await prisma.outlet.findFirst({
    where: { status: 'ACTIVE' },
    select: { id: true, businessName: true },
  })

  const from = new Date()
  const until = new Date()
  until.setFullYear(until.getFullYear() + 1)

  const coupon = await prisma.coupon.create({
    data: {
      title: 'Free welcome 20% OFF',
      slug: `free-welcome-${Date.now().toString(36)}`,
      shortDescription: 'One-time free welcome offer for new customers',
      description: 'Claim once after signup. Show QR at partner outlet.',
      couponType: 'PERCENTAGE',
      discountValue: 20,
      outletId: outlet?.id ?? null,
      couponCode: `WELCOME-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      validFrom: from,
      validUntil: until,
      usageLimit: 500,
      perUserLimit: 1,
      membershipRequired: false,
      isWelcomeCoupon: true,
      status: 'ACTIVE',
      termsConditions:
        'Valid at partner outlet. One free welcome coupon per account. Cannot combine with other offers unless stated.',
      offerRules: {
        uiOfferType: 'percentage',
        offerKind: 'PERCENTAGE',
        discountPercent: 20,
        perUserQuota: 1,
        perDayLimit: 1,
        exclusivePerVisit: true,
        stackable: false,
        channel: 'both',
      },
    },
  })

  await prisma.coupon.updateMany({
    where: { isWelcomeCoupon: true, NOT: { id: coupon.id } },
    data: { isWelcomeCoupon: false },
  })

  await prisma.systemSetting.upsert({
    where: { key: 'welcome_coupon_id' },
    create: { key: 'welcome_coupon_id', value: coupon.id },
    update: { value: coupon.id },
  })

  let unitsCreated = 0
  for (let i = 0; i < 50; i++) {
    try {
      await prisma.couponUnit.create({
        data: {
          couponId: coupon.id,
          outletId: outlet?.id ?? null,
          code: `LJ-W${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          qrToken: crypto.randomBytes(32).toString('base64url'),
          status: 'AVAILABLE',
          expiresAt: until,
        },
      })
      unitsCreated += 1
    } catch {
      /* skip collision */
    }
  }

  console.log('Free welcome created:', {
    id: coupon.id,
    title: coupon.title,
    couponCode: coupon.couponCode,
    outlet: outlet?.businessName ?? 'Any partner',
    unitsCreated,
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
