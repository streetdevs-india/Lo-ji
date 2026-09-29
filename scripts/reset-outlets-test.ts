/**
 * Wipe outlet partners/applications and create one clean test outlet.
 * Run: npx tsx scripts/reset-outlets-test.ts
 */
import path from 'path'
import dotenv from 'dotenv'
import argon2 from 'argon2'
import { PrismaClient } from '@prisma/client'

dotenv.config({ path: path.resolve(__dirname, '../.env') })

const prisma = new PrismaClient()

const TEST = {
  outletId: 'LJ-TEST001',
  businessName: 'Lo-ji Test Cafe',
  ownerName: 'Test Owner',
  mobile: '919599741960',
  email: 'nidhikalpana555@gmail.com',
  password: 'TestOutlet@123',
  city: 'Noida',
  address: 'Sector 18, Noida',
  pincode: '201301',
}

async function main() {
  console.log('Clearing outlet-related data…')

  await prisma.redemption.deleteMany({})
  await prisma.couponClaim.deleteMany({})
  await prisma.favoriteOutlet.deleteMany({})
  await prisma.membershipPlanOutlet.deleteMany({})

  // Unlink coupons from outlets (keep coupon catalog)
  await prisma.coupon.updateMany({
    where: { outletId: { not: null } },
    data: { outletId: null },
  })

  await prisma.outletAdmin.deleteMany({})
  await prisma.outlet.deleteMany({})
  await prisma.outletApplication.deleteMany({})

  // Remove outlet admin users (keep SUPER_ADMIN / CUSTOMER / ADMIN)
  await prisma.user.deleteMany({ where: { role: 'OUTLET_ADMIN' } })

  console.log('Creating test outlet…')

  const passwordHash = await argon2.hash(TEST.password, {
    type: argon2.argon2id,
  })

  let category = await prisma.category.findFirst({
    where: { OR: [{ slug: 'cafe' }, { name: { equals: 'Cafe', mode: 'insensitive' } }] },
  })
  if (!category) {
    category = await prisma.category.create({
      data: { name: 'Cafe', slug: 'cafe', status: 'ACTIVE' },
    })
  }

  const outlet = await prisma.outlet.create({
    data: {
      businessName: TEST.businessName,
      ownerName: TEST.ownerName,
      mobile: TEST.mobile,
      email: TEST.email,
      categoryId: category.id,
      address: TEST.address,
      city: TEST.city,
      pincode: TEST.pincode,
      description: 'Clean test outlet for Lo-ji partner login.',
      codePrefix: TEST.outletId,
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '10:00',
        close: '22:00',
        category: 'Cafe',
        capacity: '40',
        schedule: [
          { day: 'Monday', open: '10:00', close: '22:00', closed: false },
          { day: 'Tuesday', open: '10:00', close: '22:00', closed: false },
          { day: 'Wednesday', open: '10:00', close: '22:00', closed: false },
          { day: 'Thursday', open: '10:00', close: '22:00', closed: false },
          { day: 'Friday', open: '10:00', close: '22:00', closed: false },
          { day: 'Saturday', open: '10:00', close: '22:00', closed: false },
          { day: 'Sunday', open: '10:00', close: '22:00', closed: false },
        ],
      },
    },
  })

  const user = await prisma.user.create({
    data: {
      fullName: TEST.ownerName,
      mobile: TEST.mobile,
      email: TEST.email,
      passwordHash,
      role: 'OUTLET_ADMIN',
      status: 'ACTIVE',
      isMobileVerified: true,
      isEmailVerified: true,
    },
  })

  await prisma.outletAdmin.create({
    data: {
      outletId: outlet.id,
      userId: user.id,
      status: 'ACTIVE',
    },
  })

  // Link to yearly membership if plan exists
  const yearly = await prisma.membershipPlan.findFirst({
    where: {
      OR: [
        { name: { contains: 'Year', mode: 'insensitive' } },
        { durationUnit: 'YEAR' },
      ],
      status: 'ACTIVE',
    },
  })
  if (yearly) {
    await prisma.membershipPlanOutlet.upsert({
      where: {
        planId_outletId: { planId: yearly.id, outletId: outlet.id },
      },
      create: { planId: yearly.id, outletId: outlet.id },
      update: {},
    })
  }

  console.log('\n✅ Test outlet ready')
  console.log('Outlet ID:', TEST.outletId)
  console.log('Email:    ', TEST.email)
  console.log('Password: ', TEST.password)
  console.log('Login:    ', 'http://localhost:3000/outlet/login')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
