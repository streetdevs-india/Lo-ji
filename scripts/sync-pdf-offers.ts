/**
 * Sync Qaenat / Mohalla / Chai Nagri offers to match partner PDFs exactly.
 * Run: npx tsx scripts/sync-pdf-offers.ts
 */
import { PrismaClient, Prisma } from '@prisma/client'

const prisma = new PrismaClient()

const BLACKOUT = ['12-25', '12-31', '02-14']

function bogoOptions(items: string[]) {
  return items.map((item, i) => ({
    id: `bogo-${i + 1}`,
    buy: item,
    get: item,
  }))
}

async function main() {
  // ─── QAENAT (LJ-QAE002) ───────────────────────────────────────────
  const qaenatIds = {
    welcome: '3194b43f-3e9a-4e9b-affe-b2fe49a6f1b4',
    bonus: '00ff6ef2-0c2f-4c4f-b96a-44773e5d378c',
    romantic: '5fa2f143-a75b-4a97-a52a-384d74c7aea7',
    bogo: '24eb2634-b9f1-4d62-9922-9217006f2f68',
    gift: '66c1584c-ae33-4c6a-b3d5-fa2be02b309d',
    party: '48409752-d3b7-4baf-b313-94cd7c9907bc',
  }

  const qaenatBogoItems = [
    'Soup',
    'Starter',
    'Main Course',
    'Dessert',
    'Mocktail',
    'Pizza',
    'Pasta',
  ]

  await prisma.coupon.update({
    where: { id: qaenatIds.party },
    data: {
      title: 'BIRTHDAY/ANNIVERSARY/KITTY PARTY OFFER',
      shortDescription:
        'Arrange a party with minimum 20 guests & get 15% flat off on total bill & 1Kg Cake, Flower Decorations Free. (Valid one time). Lunch time only. Book in advance. Cannot club with other discounts.',
      couponType: 'PERCENTAGE',
      discountValue: 15,
      perUserLimit: 1,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'PERCENTAGE',
        uiOfferType: 'percentage',
        discountPercent: 15,
        customOfferLabel: 'BIRTHDAY/ANNIVERSARY/KITTY PARTY OFFER',
        complimentaryLabel: '1Kg Cake, Flower Decorations Free',
        perUserQuota: 1,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        reservationRequired: true,
        availability: 'lunch',
        timeSlots: ['12:00-16:00'],
        timeRanges: [
          { id: 'lunch', start: '12:00', end: '16:00', label: 'Lunch' },
        ],
        blackoutDates: BLACKOUT,
        notes:
          'Subject to availability. Book in advance. Cannot be clubbed/combined with any other discount coupons. Lunch time only. Valid dining (dine-in only).',
        redemptionRules:
          'Min 20 guests. One time. Lunch only. Advance booking required. Valid dining.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: qaenatIds.romantic },
    data: {
      title: 'ROMANTIC COUPLE DINNER',
      shortDescription:
        'Celebrate a special day with Candle light dinner at just Rs.1199/- only. Need 24 hours before booking. (Veg). Subject to availability. Cannot club with other discounts.',
      couponType: 'CUSTOM',
      discountValue: 1199,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'CUSTOM',
        uiOfferType: 'custom',
        customOfferLabel: 'ROMANTIC COUPLE DINNER',
        perUserQuota: null,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        reservationRequired: true,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Veg package Rs.1199. Book 24 hours before. Subject to availability. Cannot be clubbed/combined with any other discount coupons.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: qaenatIds.gift },
    data: {
      title: 'GIFT CERTIFICATE',
      shortDescription:
        'Get Rs.1000/- discount on a minimum bill of Rs.3000/- (10 coupons valid for food and Soft beverage). 10 gift certificates can be used per day/per table/per transaction. Cannot club with other discount offers.',
      couponType: 'GIFT_CERTIFICATE',
      discountValue: 1000,
      perUserLimit: 10,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'GIFT_CERTIFICATE',
        uiOfferType: 'cashback',
        minBill: 3000,
        billStepAmount: 3000,
        maxStackPerBill: 10,
        discountAmount: 1000,
        perUserQuota: 10,
        perDayLimit: 10,
        perTableLimit: 10,
        perTransactionLimit: 10,
        onePerDay: false,
        onePerTable: false,
        onePerTransaction: false,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Valid on food and Soft beverages. 10 gift certificates. Cannot be clubbed/combined with any other discount offer.',
        redemptionRules:
          'Min bill Rs.3000. Up to 10 certificates per day / table / transaction.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: qaenatIds.bogo },
    data: {
      title: 'BUY ONE GET ONE OFFER',
      shortDescription:
        'Soup, Starter, Main Course, Dessert, Mocktail, Pizza & Pasta — each (10 coupons). Total 70 coupons. Cannot club with other discount coupons.',
      couponType: 'BOGO',
      discountValue: 0,
      perUserLimit: 70,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'BOGO',
        uiOfferType: 'bogo',
        bogoOptions: bogoOptions(qaenatBogoItems),
        applicableItems: qaenatBogoItems,
        perUserQuota: 70,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Each category: 10 coupons (7 × 10 = 70). Cannot be clubbed/combined with any other discount coupons.',
        redemptionRules: '10 coupons per item category listed.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: qaenatIds.bonus },
    data: {
      title: 'BONUS OFFER',
      shortDescription:
        'Get Rs.300 food and soft beverage absolutely free (5 coupons). Maximum one coupon used at a time. Only 1 coupon per day/per table/per transaction. Cannot club with other discounts.',
      couponType: 'COMPLIMENTARY_VALUE',
      discountValue: 300,
      perUserLimit: 5,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'COMPLIMENTARY_VALUE',
        uiOfferType: 'comp_service',
        complimentaryValue: 300,
        complimentaryLabel: 'Rs.300 food and soft beverage free',
        perUserQuota: 5,
        onePerDay: true,
        onePerTable: true,
        onePerTransaction: true,
        perDayLimit: 1,
        perTableLimit: 1,
        perTransactionLimit: 1,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          '5 coupons. Max one at a time. Cannot be clubbed/combined with any other discount coupons.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: qaenatIds.welcome },
    data: {
      title: 'WELCOME OFFER',
      shortDescription:
        'Ten (10) soups / Mocktail / Coffee absolutely free. One welcome offer per account. Cannot combine with other discounts. Not valid on 25 Dec, 31 Dec, 14 Feb.',
      couponType: 'FREE_ITEM',
      discountValue: 0,
      perUserLimit: 10,
      membershipRequired: false,
      isWelcomeCoupon: true,
      offerRules: {
        offerKind: 'FREE_ITEM',
        uiOfferType: 'free_service',
        complimentaryLabel: 'Soup / Mocktail / Coffee',
        applicableItems: ['Soup', 'Mocktail', 'Coffee'],
        perUserQuota: 10,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Ten (10) free. Dine-in only. Cannot be combined with any other discount, coupon or advertised special.',
      } as Prisma.InputJsonValue,
    },
  })

  // ─── MOHALLA (LJ-MOH002) ──────────────────────────────────────────
  const mohallaIds = {
    welcome: 'fe6d2b28-8a2f-4ea9-b0c2-335395a14354',
    gift: '049f0c65-e673-43b3-a9d5-9d6666281221',
    food20: 'e02fef9e-6265-4b09-a2ad-297afb1a4b33',
    romantic: 'a607238b-c7b2-4463-8720-52ca2330da32',
    bogo: 'ab9bf01f-a567-4469-82b6-a8f406316ded',
    party: '2fd0c4d0-ffe9-4f43-8e24-846abc8c9df1',
  }

  const mohallaBogoItems = [
    'Soup',
    'Dessert',
    'Mocktail',
    'Cold Coffee',
    'Pasta',
    'Chinese Starter',
  ]

  await prisma.coupon.update({
    where: { id: mohallaIds.party },
    data: {
      title: 'BIRTHDAY/ANNIVERSARY/KITTY PARTY OFFER',
      shortDescription:
        'Arrange a party with minimum 20 guests & get 15% flat off on total bill & 1Kg Cake, Flower Decorations Free. (Valid one time). Book in advance. Cannot club with other discounts.',
      couponType: 'PERCENTAGE',
      discountValue: 15,
      perUserLimit: 1,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'PERCENTAGE',
        uiOfferType: 'percentage',
        discountPercent: 15,
        customOfferLabel: 'BIRTHDAY/ANNIVERSARY/KITTY PARTY OFFER',
        complimentaryLabel: '1Kg Cake, Flower Decorations Free',
        perUserQuota: 1,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        reservationRequired: true,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Subject to availability. Book in advance. Cannot be clubbed/combined with any other discount coupons.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: mohallaIds.romantic },
    data: {
      title: 'ROMANTIC COUPLE DINNER',
      shortDescription:
        'Celebrate a special day with Candle light dinner at just Rs.1199/- only. Need 24 hours before booking. (Veg). Includes 2 Drinks, Starters, Main Course, Raita, Bread and Dessert. Cannot club with other discounts.',
      couponType: 'CUSTOM',
      discountValue: 1199,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'CUSTOM',
        uiOfferType: 'custom',
        customOfferLabel: 'ROMANTIC COUPLE DINNER',
        applicableItems: [
          '2 Drinks',
          'Starters',
          'Main Course',
          'Raita',
          'Bread',
          'Dessert',
        ],
        perUserQuota: null,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        reservationRequired: true,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Veg package Rs.1199. Book 24 hours before. Subject to availability. Cannot be clubbed/combined with any other discount coupons.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: mohallaIds.gift },
    data: {
      title: 'GIFT CERTIFICATE',
      shortDescription:
        'Get Rs.1000/- discount on a minimum bill of Rs.4000/- (05 coupons valid for food and Soft beverage). Only 05 gift certificates per day/per table/per transaction. Valid dining and take away. Cannot club with other discount offers.',
      couponType: 'GIFT_CERTIFICATE',
      discountValue: 1000,
      perUserLimit: 5,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'GIFT_CERTIFICATE',
        uiOfferType: 'cashback',
        minBill: 4000,
        billStepAmount: 4000,
        maxStackPerBill: 5,
        discountAmount: 1000,
        perUserQuota: 5,
        perDayLimit: 5,
        perTableLimit: 5,
        perTransactionLimit: 5,
        onePerDay: false,
        onePerTable: false,
        onePerTransaction: false,
        stackable: false,
        channel: 'both',
        dineInOnly: false,
        takeawayAllowed: true,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Valid on food and Soft beverages. Valid dining and take away. Cannot be clubbed/combined with any other discount offer.',
        redemptionRules:
          'Min bill Rs.4000. Up to 5 certificates per day / table / transaction. Dining + takeaway.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: mohallaIds.bogo },
    data: {
      title: 'BUY ONE GET ONE OFFER',
      shortDescription:
        'Soup, Dessert, Mocktail, Cold Coffee, Pasta, Chinese Starter — Unlimited till validity. Cannot club with other discount offers.',
      couponType: 'BOGO',
      discountValue: 0,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'BOGO',
        uiOfferType: 'bogo',
        bogoOptions: bogoOptions(mohallaBogoItems),
        applicableItems: mohallaBogoItems,
        perUserQuota: null,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Unlimited till validity. Cannot be clubbed/combined with any other discount offer.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: mohallaIds.welcome },
    data: {
      title: 'WELCOME OFFER',
      shortDescription:
        'Ten (10) Mocktail, French Fries absolutely free. One welcome offer per account.',
      couponType: 'FREE_ITEM',
      discountValue: 0,
      perUserLimit: 10,
      membershipRequired: false,
      isWelcomeCoupon: true,
      offerRules: {
        offerKind: 'FREE_ITEM',
        uiOfferType: 'free_service',
        complimentaryLabel: 'Mocktail / French Fries',
        applicableItems: ['Mocktail', 'French Fries'],
        perUserQuota: 10,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes: 'Ten (10) Mocktail / French Fries free.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: mohallaIds.food20 },
    data: {
      title: 'WELCOME OFFER — Food billing 2500+ get 20% discount',
      shortDescription:
        '2500+ Food billing, get 20% discount dining and take away — unlimited in year. Cannot combine with other discounts.',
      couponType: 'PERCENTAGE',
      discountValue: 20,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'PERCENTAGE',
        uiOfferType: 'percentage',
        minBill: 2500,
        discountPercent: 20,
        perUserQuota: null,
        stackable: false,
        channel: 'both',
        dineInOnly: false,
        takeawayAllowed: true,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Dining and take away. Unlimited in year. Cannot be combined with any other discount.',
        redemptionRules: 'Min food billing Rs.2500+. Dining + takeaway.',
      } as Prisma.InputJsonValue,
    },
  })

  // ─── CHAI NAGRI (LJ-CHA002) from Mohalla PDF ──────────────────────
  const chaiIds = {
    pct10: '5b9c46c8-4935-4d9e-8fc3-3eeb9d4d8ec4',
    flat300: '94578bc7-7740-475b-9c81-878c5691498f',
    bogo: '863025c9-9fd9-4866-95f4-6094de7c035c',
  }

  const chaiBogoItems = [
    'Chai',
    'French fries',
    'Mocktail',
    'Cold Coffee',
    'Burger',
  ]

  await prisma.coupon.update({
    where: { id: chaiIds.bogo },
    data: {
      title: 'BUY ONE GET ONE OFFER',
      shortDescription:
        'Buy 1 Get 1 = Chai, French fries, Mocktail, Cold Coffee and Burger (Unlimited in year). Cannot club with other discount offers.',
      couponType: 'BOGO',
      discountValue: 0,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'BOGO',
        uiOfferType: 'bogo',
        bogoOptions: bogoOptions(chaiBogoItems),
        applicableItems: chaiBogoItems,
        perUserQuota: null,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Unlimited in year. Cannot be clubbed/combined with any other discount offer.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: chaiIds.flat300 },
    data: {
      title: 'Minimum Billing 999 Get 300 off',
      shortDescription:
        'Minimum Billing 999 Get 300 off of Total Chai Nagri Food Bill (2 Times). Cannot club with other discount offers.',
      couponType: 'FIXED_AMOUNT',
      discountValue: 300,
      perUserLimit: 2,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'FIXED_AMOUNT',
        uiOfferType: 'fixed',
        minBill: 999,
        discountAmount: 300,
        perUserQuota: 2,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          '2 times only. Cannot be clubbed/combined with any other discount offer.',
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.coupon.update({
    where: { id: chaiIds.pct10 },
    data: {
      title: 'Minimum billing 500 Get 10% off',
      shortDescription:
        'Minimum billing 500 Get 10% off (Unlimited in Year). Cannot club with other discount offers.',
      couponType: 'PERCENTAGE',
      discountValue: 10,
      perUserLimit: 999,
      membershipRequired: true,
      isWelcomeCoupon: false,
      offerRules: {
        offerKind: 'PERCENTAGE',
        uiOfferType: 'percentage',
        minBill: 500,
        discountPercent: 10,
        perUserQuota: null,
        stackable: false,
        channel: 'dine_in',
        dineInOnly: true,
        takeawayAllowed: false,
        availability: 'all_day',
        timeSlots: ['all_day'],
        blackoutDates: BLACKOUT,
        notes:
          'Unlimited in year. Cannot be clubbed/combined with any other discount offer.',
      } as Prisma.InputJsonValue,
    },
  })

  console.log('PDF offer sync complete: Qaenat, Mohalla, Chai Nagri.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
