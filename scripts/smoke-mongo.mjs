import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
require(join(root, 'node_modules', 'dotenv')).config({ path: join(root, '.env') })
const { PrismaClient } = require(join(root, 'node_modules', '@prisma/client'))

const prisma = new PrismaClient()
try {
  console.log('users', await prisma.user.count())
  console.log('coupons', await prisma.coupon.count())
  console.log('units', await prisma.couponUnit.count())
  const u = await prisma.user.findFirst({ include: { couponClaims: true } })
  console.log('sample', u?.fullName, u?.mobile, 'claims', u?.couponClaims?.length)
  const c = await prisma.coupon.findFirst({ include: { outlet: true, category: true } })
  console.log('coupon', c?.title, 'outlet', c?.outlet?.businessName, 'disc', c?.discountValue)
  console.log('SMOKE_OK')
} catch (e) {
  console.error('SMOKE_FAIL', e)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
