/**
 * Delete specific CUSTOMER users by name (and related data).
 * Usage: npx tsx scripts/delete-users-by-name.ts
 */
import { PrismaClient, UserRole } from '@prisma/client'

const prisma = new PrismaClient()

/** Nidhi Shakya (email signup) + Kunal — as requested */
const NAME_PATTERNS = [
  { fullName: { contains: 'Nidhi Shakya', mode: 'insensitive' as const } },
  { fullName: { contains: 'Nidhi Shakta', mode: 'insensitive' as const } },
  { fullName: { contains: 'Nidhi Kunal', mode: 'insensitive' as const } },
  { email: { equals: '2202401530028@sunderdeep.ac.in', mode: 'insensitive' as const } },
  { fullName: { equals: 'Kunal', mode: 'insensitive' as const } },
]

async function deleteCustomer(userId: string, mobile: string) {
  await prisma.redemption.deleteMany({ where: { userId } })
  await prisma.couponClaim.deleteMany({ where: { userId } })
  await prisma.couponUnit.updateMany({
    where: { claimedByUserId: userId },
    data: { claimedByUserId: null, claimedAt: null, status: 'AVAILABLE' },
  })
  await prisma.favoriteCoupon.deleteMany({ where: { userId } })
  await prisma.favoriteOutlet.deleteMany({ where: { userId } })
  await prisma.userMembership.deleteMany({ where: { userId } })
  await prisma.payment.deleteMany({ where: { userId } })
  await prisma.notification.deleteMany({ where: { userId } })
  await prisma.whatsAppMessage.deleteMany({ where: { userId } })
  await prisma.otpVerification.deleteMany({ where: { mobile } })
  await prisma.user.delete({ where: { id: userId, role: UserRole.CUSTOMER } })
}

async function main() {
  const users = await prisma.user.findMany({
    where: {
      role: UserRole.CUSTOMER,
      OR: NAME_PATTERNS,
    },
    select: { id: true, fullName: true, mobile: true, email: true },
  })

  if (users.length === 0) {
    console.log('No matching CUSTOMER users found.')
    return
  }

  console.log('Will delete:')
  for (const u of users) {
    console.log(` - ${u.fullName ?? 'Unnamed'} | ${u.mobile} | ${u.email ?? '—'}`)
    await deleteCustomer(u.id, u.mobile)
  }

  console.log(`Done. Deleted ${users.length} user(s).`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
