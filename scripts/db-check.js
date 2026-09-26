require('dotenv').config()
const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()

async function main() {
  const [outlets, plans, users, categories, coupons, apps] = await Promise.all([
    p.outlet.count(),
    p.membershipPlan.count(),
    p.user.count(),
    p.category.count(),
    p.coupon.count(),
    p.outletApplication.count(),
  ])
  console.log(
    JSON.stringify(
      { outlets, plans, users, categories, coupons, applications: apps },
      null,
      2,
    ),
  )
}

main()
  .catch((e) => {
    console.error('DB_ERROR', e.message)
    process.exit(1)
  })
  .finally(() => p.$disconnect())
