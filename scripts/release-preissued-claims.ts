/**
 * Expire unused membership offer claims (not welcome, not redeemed)
 * so Profile shows Claim / Claim Again instead of Show QR for auto-packs.
 *
 * Usage: npx tsx scripts/release-preissued-claims.ts
 * Optional: npx tsx scripts/release-preissued-claims.ts --user=<userId>
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const userArg = process.argv.find((a) => a.startsWith('--user='))
  const userId = userArg?.slice('--user='.length) || undefined

  const active = await prisma.couponClaim.findMany({
    where: {
      status: 'ACTIVE',
      ...(userId ? { userId } : {}),
      coupon: {
        membershipRequired: true,
        isWelcomeCoupon: false,
      },
    },
    select: {
      id: true,
      couponUnitId: true,
      uniqueCustomerCouponCode: true,
      userId: true,
    },
  })

  if (active.length === 0) {
    console.log('No unused membership claims to release.')
    return
  }

  console.log(
    `Releasing ${active.length} ACTIVE membership claim(s)${
      userId ? ` for user ${userId}` : ''
    }…`,
  )

  let released = 0
  for (const row of active) {
    await prisma.$transaction(async (tx) => {
      await tx.couponClaim.update({
        where: { id: row.id },
        data: { status: 'EXPIRED', couponUnitId: null },
      })
      if (row.couponUnitId) {
        await tx.couponUnit.update({
          where: { id: row.couponUnitId },
          data: {
            status: 'AVAILABLE',
            claimedByUserId: null,
            claimedAt: null,
            redeemedAt: null,
          },
        })
      }
    })
    released += 1
  }

  console.log(`Done. Released ${released}. Redeemed history kept. Welcome claims untouched.`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
