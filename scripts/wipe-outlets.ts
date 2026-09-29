/**
 * Delete all outlets, applications, and OUTLET_ADMIN users. No seed.
 * Run: npx tsx scripts/wipe-outlets.ts
 */
import path from 'path'
import dotenv from 'dotenv'
import { PrismaClient } from '@prisma/client'

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const prisma = new PrismaClient()

async function main() {
  console.log('Wiping all outlet data…')

  await prisma.redemption.deleteMany({})
  await prisma.couponClaim.deleteMany({})
  await prisma.favoriteOutlet.deleteMany({})
  await prisma.membershipPlanOutlet.deleteMany({})

  await prisma.coupon.updateMany({
    where: { outletId: { not: null } },
    data: { outletId: null },
  })

  await prisma.outletAdmin.deleteMany({})
  await prisma.outlet.deleteMany({})
  await prisma.outletApplication.deleteMany({})
  await prisma.user.deleteMany({ where: { role: 'OUTLET_ADMIN' } })

  const left = await prisma.outlet.count()
  const apps = await prisma.outletApplication.count()
  const admins = await prisma.user.count({ where: { role: 'OUTLET_ADMIN' } })

  console.log('Done. outlets=', left, 'applications=', apps, 'outletAdmins=', admins)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
