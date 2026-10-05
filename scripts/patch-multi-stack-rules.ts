import { Prisma, PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const coupons = await prisma.coupon.findMany({
    where: {
      membershipRequired: true,
      isWelcomeCoupon: false,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      title: true,
      couponCode: true,
      offerRules: true,
      outlet: { select: { businessName: true } },
    },
  })

  let patched = 0
  for (const c of coupons) {
    const r =
      c.offerRules && typeof c.offerRules === 'object' && !Array.isArray(c.offerRules)
        ? ({ ...(c.offerRules as Record<string, unknown>) } as Record<string, unknown>)
        : ({} as Record<string, unknown>)

    const perTxn = Number(r.perTransactionLimit ?? 0)
    const maxStack = Number(r.maxStackPerBill ?? 0)
    const minBill = Number(r.minBill ?? 0)
    const existingStep = Number(r.billStepAmount ?? 0)

    const isMulti =
      perTxn > 1 ||
      maxStack > 1 ||
      (existingStep > 0 && r.onePerTransaction === false)

    if (!isMulti) continue

    let changed = false
    if (existingStep <= 0 && minBill > 0) {
      r.billStepAmount = minBill
      changed = true
    }
    if (maxStack < 2 && perTxn > 1) {
      r.maxStackPerBill = perTxn
      changed = true
    }
    if (r.onePerTransaction !== false) {
      r.onePerTransaction = false
      changed = true
    }
    if (r.perTransactionLimit == null && Number(r.maxStackPerBill) > 1) {
      r.perTransactionLimit = r.maxStackPerBill
      changed = true
    }

    if (!changed) continue

    await prisma.coupon.update({
      where: { id: c.id },
      data: { offerRules: r as Prisma.InputJsonValue },
    })
    patched++
    console.log(
      'patched',
      c.outlet?.businessName,
      c.couponCode || c.title,
      'step',
      r.billStepAmount,
      'max',
      r.maxStackPerBill,
    )
  }

  console.log('done patched', patched)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
