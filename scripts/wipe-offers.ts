/**
 * Delete all offers/coupons and related claims/redemptions.
 * Run: npx tsx scripts/wipe-offers.ts
 */
import path from 'path'
import dotenv from 'dotenv'
import { PrismaClient } from '@prisma/client'

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const prisma = new PrismaClient()

async function main() {
  console.log('Wiping all offers / coupons…')

  const redemptions = await prisma.redemption.deleteMany({})
  const claims = await prisma.couponClaim.deleteMany({})
  const favorites = await prisma.favoriteCoupon.deleteMany({})

  try {
    await prisma.campaign.updateMany({
      where: { couponId: { not: null } },
      data: { couponId: null },
    })
  } catch {
    /* campaign model may not link coupon */
  }

  const coupons = await prisma.coupon.deleteMany({})

  console.log('Done.', {
    redemptions: redemptions.count,
    claims: claims.count,
    favorites: favorites.count,
    coupons: coupons.count,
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
