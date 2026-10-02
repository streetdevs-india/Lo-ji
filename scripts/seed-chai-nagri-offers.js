/**
 * Add ONLY Chai Nagri offers from mohalla.pdf page 2.
 * Does NOT modify Mohalla or any other outlet coupons.
 */
const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()

const CHA_OUTLET_ID = '542fbc4e-17c2-4ae9-a494-5e5890e26f1e'
const BLACKOUT = ['12-25', '12-31', '02-14']
const TERMS =
  'Valid at Chai Nagri, Rohtak only. Valid 1 year from membership/purchase. Cannot be combined with other discount coupons. Not valid on 25 Dec, 31 Dec, 14 Feb. Taxes extra. Management decision is final.'

async function upsertCoupon(data) {
  const existing = await p.coupon.findUnique({
    where: { couponCode: data.couponCode },
  })
  if (existing) {
    if (existing.outletId !== CHA_OUTLET_ID) {
      throw new Error(
        `Refusing to overwrite ${data.couponCode} — belongs to another outlet`,
      )
    }
    await p.coupon.update({
      where: { id: existing.id },
      data: {
        title: data.title,
        shortDescription: data.shortDescription,
        description: data.description,
        couponType: data.couponType,
        discountValue: data.discountValue,
        perUserLimit: data.perUserLimit,
        usageLimit: data.usageLimit ?? null,
        membershipRequired: true,
        isWelcomeCoupon: false,
        termsConditions: TERMS,
        offerRules: data.offerRules,
        status: 'ACTIVE',
        outletId: CHA_OUTLET_ID,
        validFrom: data.validFrom,
        validUntil: data.validUntil,
      },
    })
    console.log('updated', data.couponCode)
    return
  }
  await p.coupon.create({
    data: {
      ...data,
      outletId: CHA_OUTLET_ID,
      membershipRequired: true,
      isWelcomeCoupon: false,
      termsConditions: TERMS,
      status: 'ACTIVE',
    },
  })
  console.log('created', data.couponCode)
}

async function main() {
  const chai = await p.outlet.findUnique({ where: { id: CHA_OUTLET_ID } })
  if (!chai || !/chai/i.test(chai.businessName)) {
    throw new Error('Chai Nagri outlet not found / id mismatch')
  }

  // Safety: never touch Mohalla coupons
  const mohBefore = await p.coupon.findMany({
    where: { couponCode: { startsWith: 'MOHAL' } },
    select: { id: true, couponCode: true, outletId: true, title: true },
  })

  const now = new Date()
  const validUntil = new Date(now)
  validUntil.setFullYear(validUntil.getFullYear() + 1)

  await upsertCoupon({
    title: 'BOGO — Chai / Fries / Mocktail / Coffee / Burger',
    slug: 'chai-nagri-bogo-unlimited',
    shortDescription:
      'Buy 1 Get 1 on Chai / French fries / Mocktail / Cold Coffee / Burger. Unlimited in membership year.',
    description:
      'Buy 1 Get 1 at Chai Nagri on Chai, French fries, Mocktail, Cold Coffee and Burger. Unlimited till validity.',
    couponType: 'BOGO',
    discountValue: 0,
    couponCode: 'CHA-BOGO',
    perUserLimit: 999,
    validFrom: now,
    validUntil,
    offerRules: {
      offerKind: 'BOGO',
      uiOfferType: 'bogo',
      channel: 'both',
      stackable: false,
      perUserQuota: 999,
      blackoutDates: BLACKOUT,
      applicableItems: [
        'Chai',
        'French fries',
        'Mocktail',
        'Cold Coffee',
        'Burger',
      ],
      bogoOptions: [
        { id: '1', buy: 'Chai', get: 'Chai' },
        { id: '2', buy: 'French fries', get: 'French fries' },
        { id: '3', buy: 'Mocktail', get: 'Mocktail' },
        { id: '4', buy: 'Cold Coffee', get: 'Cold Coffee' },
        { id: '5', buy: 'Burger', get: 'Burger' },
      ],
      notes: 'Unlimited in year. Cannot club with other discount offers.',
    },
  })

  await upsertCoupon({
    title: 'Min Rs.999 → Rs.300 off',
    slug: 'chai-nagri-min-999-300-off',
    shortDescription:
      'Min bill Rs.999 → Rs.300 off on Chai Nagri food bill. 2 times only.',
    description:
      'Get Rs.300 off on total Chai Nagri food bill with minimum billing Rs.999. Valid 2 times.',
    couponType: 'FIXED_AMOUNT',
    discountValue: 300,
    couponCode: 'CHA-300-999',
    perUserLimit: 2,
    validFrom: now,
    validUntil,
    offerRules: {
      offerKind: 'FLAT_OFF',
      uiOfferType: 'fixed',
      channel: 'both',
      stackable: false,
      minBill: 999,
      billStepAmount: 999,
      maxStackPerBill: 1,
      discountAmount: 300,
      perUserQuota: 2,
      blackoutDates: BLACKOUT,
      notes: '2 times only. Cannot club with other discount offers.',
    },
  })

  await upsertCoupon({
    title: 'Min Rs.500 → 10% off',
    slug: 'chai-nagri-min-500-10-percent',
    shortDescription:
      'Min bill Rs.500 → 10% off. Unlimited in membership year.',
    description:
      'Get 10% off on minimum billing Rs.500 at Chai Nagri. Unlimited till validity.',
    couponType: 'PERCENTAGE',
    discountValue: 10,
    couponCode: 'CHA-10P',
    perUserLimit: 999,
    validFrom: now,
    validUntil,
    offerRules: {
      offerKind: 'PERCENT_OFF',
      uiOfferType: 'percentage',
      channel: 'both',
      stackable: false,
      minBill: 500,
      discountPercent: 10,
      perUserQuota: 999,
      blackoutDates: BLACKOUT,
      notes: 'Unlimited in year. Cannot club with other discount offers.',
    },
  })

  const mohAfter = await p.coupon.findMany({
    where: { couponCode: { startsWith: 'MOHAL' } },
    select: { id: true, couponCode: true, outletId: true, title: true },
  })
  if (JSON.stringify(mohBefore) !== JSON.stringify(mohAfter)) {
    throw new Error('SAFETY FAIL: Mohalla coupons changed — aborting')
  }

  const chaiCoupons = await p.coupon.findMany({
    where: { outletId: CHA_OUTLET_ID },
    select: {
      couponCode: true,
      title: true,
      membershipRequired: true,
      isWelcomeCoupon: true,
    },
    orderBy: { couponCode: 'asc' },
  })
  console.log('CHAI NAGRI coupons:', chaiCoupons)
  console.log('Mohalla untouched:', mohAfter.map((c) => c.couponCode))
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await p.$disconnect()
  })
