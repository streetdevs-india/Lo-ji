/**
 * Diagnose coupon vs outlet redeem mismatch
 * Run: npx tsx scripts/debug-redeem-link.ts
 */
import path from 'path'
import dotenv from 'dotenv'
import { PrismaClient } from '@prisma/client'

dotenv.config({ path: path.resolve(__dirname, '../.env') })
const prisma = new PrismaClient()

async function main() {
  const code = process.argv[2] || 'LJVA0-JEBKYQUH'

  const claim = await prisma.couponClaim.findFirst({
    where: {
      OR: [
        { uniqueCustomerCouponCode: { equals: code, mode: 'insensitive' } },
        { uniqueCustomerCouponCode: { contains: code.replace(/-/g, ''), mode: 'insensitive' } },
      ],
    },
    include: {
      coupon: {
        select: {
          id: true,
          title: true,
          outletId: true,
          isWelcomeCoupon: true,
          status: true,
          outlet: { select: { id: true, businessName: true, codePrefix: true } },
        },
      },
      user: { select: { fullName: true, mobile: true, email: true } },
    },
  })

  console.log('Claim:', claim
    ? {
        code: claim.uniqueCustomerCouponCode,
        status: claim.status,
        couponTitle: claim.coupon.title,
        couponOutletId: claim.coupon.outletId,
        couponOutlet: claim.coupon.outlet?.businessName ?? null,
        isWelcome: claim.coupon.isWelcomeCoupon,
        user: claim.user.fullName || claim.user.email || claim.user.mobile,
      }
    : null)

  const admins = await prisma.outletAdmin.findMany({
    where: { status: 'ACTIVE' },
    include: {
      outlet: { select: { id: true, businessName: true, codePrefix: true, status: true } },
      user: { select: { email: true, mobile: true, fullName: true } },
    },
    take: 20,
  })
  console.log(
    'Outlet admins:',
    admins.map((a) => ({
      email: a.user.email,
      outlet: a.outlet.businessName,
      outletId: a.outletId,
      prefix: a.outlet.codePrefix,
    })),
  )

  const welcome = await prisma.coupon.findFirst({
    where: { isWelcomeCoupon: true, status: 'ACTIVE' },
    select: {
      id: true,
      title: true,
      outletId: true,
      outlet: { select: { businessName: true } },
    },
  })
  console.log('Welcome coupon:', welcome)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
