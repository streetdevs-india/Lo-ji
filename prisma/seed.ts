import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { PrismaClient, Prisma } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding REDEEM database...');

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD?.trim()
  if (!adminEmail || !adminPassword) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before seeding')
  }
  const outletEmail = (process.env.OUTLET_EMAIL || 'outlet@redeem.app').toLowerCase()
  const outletPass = process.env.OUTLET_PASSWORD?.trim()
  if (!outletPass) {
    throw new Error('Set OUTLET_PASSWORD in .env before seeding')
  }

  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id })
  const outletPassword = await argon2.hash(outletPass, { type: argon2.argon2id })

  const superAdmin = await prisma.user.upsert({
    where: { mobile: '919999000001' },
    update: {
      email: adminEmail,
      passwordHash,
      status: 'ACTIVE',
      role: 'SUPER_ADMIN',
      permissions: ['*'],
    },
    create: {
      fullName: 'Lo-ji Super Admin',
      mobile: '919999000001',
      email: adminEmail,
      passwordHash,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      isMobileVerified: true,
      isEmailVerified: true,
      permissions: ['*'],
    },
  })

  const categories = await Promise.all(
    [
      ['Shopping', 'shopping'],
      ['Food & Dining', 'food-dining'],
      ['Fashion', 'fashion'],
      ['Beauty', 'beauty'],
      ['Travel', 'travel'],
      ['Electronics', 'electronics'],
      ['Entertainment', 'entertainment'],
      ['Local Stores', 'local-stores'],
    ].map(([name, slug]) =>
      prisma.category.upsert({
        where: { slug },
        update: { name, status: 'ACTIVE' },
        create: { name, slug, status: 'ACTIVE' },
      }),
    ),
  );

  const brands = await Promise.all(
    [
      ['Myntra', 'myntra'],
      ['Zomato', 'zomato'],
      ['Amazon', 'amazon'],
    ].map(([name, slug]) =>
      prisma.brand.upsert({
        where: { slug },
        update: { name, status: 'ACTIVE' },
        create: { name, slug, status: 'ACTIVE' },
      }),
    ),
  );

  const outlet =   await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000101' },
    update: {
      status: 'ACTIVE',
      coverImage:
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
      openingInfo: {
        days: 'Mon–Sun',
        open: '10:00 AM',
        close: '11:00 PM',
        note: 'Last coupon redemption 30 mins before closing',
      },
    },
    create: {
      id: '00000000-0000-4000-8000-000000000101',
      businessName: 'Zest Kitchen',
      ownerName: 'Rahul Sharma',
      mobile: '919876543210',
      email: 'zest@redeem.app',
      categoryId: categories[1].id,
      brandId: brands[1].id,
      description: 'Participating Lo-ji outlet for food & dining offers.',
      address: '12 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      pincode: '560001',
      coverImage:
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '10:00 AM',
        close: '11:00 PM',
        note: 'Last coupon redemption 30 mins before closing',
      },
    },
  });

  await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000102' },
    update: {
      status: 'ACTIVE',
      coverImage:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
      openingInfo: {
        days: 'Tue–Sun',
        open: '11:00 AM',
        close: '9:00 PM',
        note: 'Closed on Mondays',
      },
    },
    create: {
      id: '00000000-0000-4000-8000-000000000102',
      businessName: 'Urban Thread Boutique',
      ownerName: 'Meera Iyer',
      mobile: '919876543211',
      email: 'urban@redeem.app',
      categoryId: categories[0]?.id,
      brandId: brands[0]?.id,
      description: 'Fashion & lifestyle partner outlet.',
      address: '45 Linking Road, Bandra West',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400050',
      coverImage:
        'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Tue–Sun',
        open: '11:00 AM',
        close: '9:00 PM',
        note: 'Closed on Mondays',
      },
    },
  });

  await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000103' },
    update: {
      status: 'ACTIVE',
      coverImage:
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80',
      loginPassword: null,
      openingInfo: {
        days: 'Mon–Sat',
        open: '10:30 AM',
        close: '8:30 PM',
        note: 'Appointments preferred for member offers',
      },
    },
    create: {
      id: '00000000-0000-4000-8000-000000000103',
      businessName: 'Glow Studio Salon',
      ownerName: 'Ananya Gupta',
      mobile: '919876543212',
      email: 'glow@redeem.app',
      categoryId: categories[2]?.id ?? categories[0]?.id,
      description: 'Beauty & wellness partner for Lo-ji members.',
      address: '8 Sector 18 Market',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      coverImage:
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80',
      status: 'ACTIVE',
      loginPassword: null,
      openingInfo: {
        days: 'Mon–Sat',
        open: '10:30 AM',
        close: '8:30 PM',
        note: 'Appointments preferred for member offers',
      },
    },
  });

  const outletAdminUser = await prisma.user.upsert({
    where: { mobile: '919876543210' },
    update: {
      email: outletEmail,
      passwordHash: outletPassword,
      status: 'ACTIVE',
      role: 'OUTLET_ADMIN',
    },
    create: {
      fullName: 'Rahul Sharma',
      mobile: '919876543210',
      email: outletEmail,
      passwordHash: outletPassword,
      role: 'OUTLET_ADMIN',
      status: 'ACTIVE',
      isMobileVerified: true,
      isEmailVerified: true,
    },
  });

  await prisma.outletAdmin.upsert({
    where: {
      outletId_userId: { outletId: outlet.id, userId: outletAdminUser.id },
    },
    update: { status: 'ACTIVE' },
    create: {
      outletId: outlet.id,
      userId: outletAdminUser.id,
      status: 'ACTIVE',
    },
  });

  const now = new Date();
  const validUntil = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

  const welcome = await prisma.coupon.upsert({
    where: { couponCode: 'WELCOME20' },
    update: {
      title: 'Free welcome 20% OFF',
      shortDescription: 'Free signup welcome coupon',
      description: 'Given free on signup. Show QR at billing.',
      status: 'ACTIVE',
      isWelcomeCoupon: true,
      membershipRequired: false,
      brandId: null,
      outletId: null,
      categoryId: null,
      discountValue: 20,
    },
    create: {
      title: 'Free welcome 20% OFF',
      slug: 'welcome-flat-20-off',
      shortDescription: 'Free signup welcome coupon',
      description: 'Given free on signup. Show QR at billing.',
      couponType: 'PERCENTAGE',
      discountValue: 20,
      couponCode: 'WELCOME20',
      validFrom: now,
      validUntil,
      usageLimit: 10000,
      perUserLimit: 1,
      membershipRequired: false,
      termsConditions: 'One per customer. Cannot be combined with other offers.',
      status: 'ACTIVE',
      isWelcomeCoupon: true,
      createdById: superAdmin.id,
    },
  });

  // Ensure no other seed coupons stay active as welcome/dummy offers
  await prisma.coupon.updateMany({
    where: {
      id: { not: welcome.id },
      couponCode: { in: ['MYNTRA50'] },
    },
    data: { status: 'DISABLED', isWelcomeCoupon: false },
  });

  await prisma.membershipPlan.upsert({
    where: { slug: 'redeem-plus-monthly' },
    update: { status: 'INACTIVE' },
    create: {
      name: 'REDEEM Plus',
      slug: 'redeem-plus-monthly',
      description: 'Legacy monthly plan (inactive).',
      price: 199,
      currency: 'INR',
      durationValue: 1,
      durationUnit: 'MONTH',
      discountPercentage: 10,
      exclusiveCouponAccess: true,
      status: 'INACTIVE',
      benefits: { highlights: ['Extra discounts', 'Exclusive coupons', 'Early access'] },
    },
  });

  await prisma.membershipPlan.upsert({
    where: { slug: 'redeem-plus-yearly' },
    update: { status: 'INACTIVE' },
    create: {
      name: 'REDEEM Plus Yearly',
      slug: 'redeem-plus-yearly',
      description: 'Legacy yearly plan (inactive).',
      price: 1499,
      currency: 'INR',
      durationValue: 12,
      durationUnit: 'MONTH',
      discountPercentage: 15,
      exclusiveCouponAccess: true,
      status: 'INACTIVE',
    },
  });

  const gstBenefits = {
    basePrice: 1500,
    gstPercent: 18,
    gstAmount: 270,
    totalPayable: 1770,
    validityLabel: '1 year',
    currency: 'INR',
    introBase: 999,
    regularBase: 1500,
    highlights: [
      'Intro ₹999 + GST (24h after free claim)',
      'Regular ₹1500 + 18% GST',
      '1 year partner outlet access',
      'Outlet-wise coupons & vouchers',
    ],
  };

  const lojiYearly = await prisma.membershipPlan.upsert({
    where: { slug: 'lo-ji-yearly' },
    update: {
      name: 'Lo-ji Membership',
      description:
        'One yearly membership. Intro ₹999 for 24h after free claim, then ₹1500 + GST.',
      price: 1770,
      currency: 'INR',
      durationValue: 1,
      durationUnit: 'YEAR',
      exclusiveCouponAccess: true,
      status: 'ACTIVE',
      benefits: gstBenefits,
    },
    create: {
      name: 'Lo-ji Membership',
      slug: 'lo-ji-yearly',
      description:
        'One yearly membership. Intro ₹999 for 24h after free claim, then ₹1500 + GST.',
      price: 1770,
      currency: 'INR',
      durationValue: 1,
      durationUnit: 'YEAR',
      exclusiveCouponAccess: true,
      status: 'ACTIVE',
      benefits: gstBenefits,
      benefitItems: {
        create: [
          {
            title: 'Intro ₹999 / Regular ₹1500 + 18% GST',
            benefitType: 'OTHER',
            value: '1770',
            status: 'ACTIVE',
          },
          {
            title: 'Valid for 1 year from activation',
            benefitType: 'OTHER',
            status: 'ACTIVE',
          },
          {
            title: 'Partner outlets + flexible coupons',
            benefitType: 'EXCLUSIVE_COUPON',
            status: 'ACTIVE',
          },
        ],
      },
    },
  });

  // Demo partner outlets with real-style offer rules
  const foodCat = categories[1];
  const beautyCat = categories[3] ?? categories[2];

  const chaiNagri = await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000201' },
    update: {
      status: 'ACTIVE',
      codePrefix: 'CHAI',
      city: 'Rohtak',
      businessName: 'Chai Nagri',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000201',
      businessName: 'Chai Nagri',
      ownerName: 'Outlet Partner',
      mobile: '919876540201',
      email: 'chainagri@loji.app',
      categoryId: foodCat.id,
      description: 'Chai & cafe partner — BOGO, min-bill flat & % offers.',
      address: 'City Centre',
      city: 'Rohtak',
      state: 'Haryana',
      pincode: '124001',
      codePrefix: 'CHAI',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '10:00 AM',
        close: '11:00 PM',
        offerOn: ['Beverages / chai / coffee', 'Food & dining'],
      },
      coverImage:
        'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
    },
  });

  const mohalla = await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000202' },
    update: {
      status: 'ACTIVE',
      codePrefix: 'MOHAL',
      city: 'Rohtak',
      businessName: 'Mohalla Restaurant',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000202',
      businessName: 'Mohalla Restaurant',
      ownerName: 'Outlet Partner',
      mobile: '919876540202',
      email: 'mohalla@loji.app',
      categoryId: foodCat.id,
      description: 'Rohtak restaurant — gift certificates, BOGO, welcome offers.',
      address: 'Main Market',
      city: 'Rohtak',
      state: 'Haryana',
      pincode: '124001',
      codePrefix: 'MOHAL',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '11:00 AM',
        close: '11:00 PM',
        offerOn: ['Food & dining', 'Packages / events'],
      },
      coverImage:
        'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
    },
  });

  const velora = await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000203' },
    update: {
      status: 'ACTIVE',
      codePrefix: 'VELORA',
      city: 'Rohtak',
      businessName: 'Velora Lux Unisex Aesthetic Salon',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000203',
      businessName: 'Velora Lux Unisex Aesthetic Salon',
      ownerName: 'Outlet Partner',
      mobile: '919996246303',
      email: 'velora@loji.app',
      categoryId: beautyCat.id,
      description: 'Salon — tier % discounts + one free pick-one service.',
      address: 'Rohtak',
      city: 'Rohtak',
      state: 'Haryana',
      pincode: '124001',
      codePrefix: 'VELORA',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '10:00 AM',
        close: '8:00 PM',
        offerOn: ['Salon services', 'Haircut / styling'],
      },
      coverImage:
        'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80',
    },
  });

  const punjab = await prisma.outlet.upsert({
    where: { id: '00000000-0000-4000-8000-000000000204' },
    update: {
      status: 'ACTIVE',
      codePrefix: 'PUNJAB',
      city: 'Noida',
      businessName: 'Punjab Da Dhaba',
    },
    create: {
      id: '00000000-0000-4000-8000-000000000204',
      businessName: 'Punjab Da Dhaba',
      ownerName: 'Outlet Partner',
      mobile: '919876540204',
      email: 'punjabdhaba@loji.app',
      categoryId: foodCat.id,
      description: 'Complimentary ₹300, cashback vouchers, BOGO categories.',
      address: 'Sector 18',
      city: 'Noida',
      state: 'Uttar Pradesh',
      pincode: '201301',
      codePrefix: 'PUNJAB',
      status: 'ACTIVE',
      openingInfo: {
        days: 'Mon–Sun',
        open: '11:00 AM',
        close: '11:30 PM',
        offerOn: ['Food & dining', 'Desserts', 'Mocktails'],
      },
      coverImage:
        'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80',
    },
  });

  const yearUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);

  async function upsertOffer(input: {
    code: string
    title: string
    slug: string
    outletId: string
    couponType:
      | 'PERCENTAGE'
      | 'FIXED_AMOUNT'
      | 'SPECIAL_OFFER'
      | 'BOGO'
      | 'COMPLIMENTARY_VALUE'
      | 'GIFT_CERTIFICATE'
      | 'PICK_ONE_FREE'
    discountValue: number
    perUserLimit: number
    offerRules: Prisma.InputJsonValue
    shortDescription: string
  }) {
    return prisma.coupon.upsert({
      where: { couponCode: input.code },
      update: {
        title: input.title,
        shortDescription: input.shortDescription,
        couponType: input.couponType,
        discountValue: input.discountValue,
        outletId: input.outletId,
        membershipRequired: true,
        status: 'ACTIVE',
        perUserLimit: input.perUserLimit,
        offerRules: input.offerRules,
        validFrom: now,
        validUntil: yearUntil,
      },
      create: {
        title: input.title,
        slug: input.slug,
        shortDescription: input.shortDescription,
        couponType: input.couponType,
        discountValue: input.discountValue,
        couponCode: input.code,
        outletId: input.outletId,
        validFrom: now,
        validUntil: yearUntil,
        usageLimit: null,
        perUserLimit: input.perUserLimit,
        membershipRequired: true,
        termsConditions:
          'Valid at this outlet only. Cannot be combined with other offers unless stated. Taxes extra. 1 year from membership.',
        status: 'ACTIVE',
        offerRules: input.offerRules,
        createdById: superAdmin.id,
      },
    });
  }

  await upsertOffer({
    code: 'CHAI-BOGO',
    title: 'Buy 1 Get 1 — Chai & snacks',
    slug: 'chai-nagri-bogo',
    outletId: chaiNagri.id,
    couponType: 'BOGO',
    discountValue: 0,
    perUserLimit: 999,
    shortDescription: 'Unlimited BOGO on listed items for the year',
    offerRules: {
      offerKind: 'BOGO',
      applicableItems: ['Chai', 'French fries', 'Mocktail', 'Cold Coffee', 'Burger'],
      perUserQuota: null,
      stackable: false,
      channel: 'dine_in',
      blackoutDates: ['12-25', '12-31', '02-14'],
    },
  });
  await upsertOffer({
    code: 'CHAI-300',
    title: 'Min ₹999 → ₹300 off',
    slug: 'chai-nagri-flat-300',
    outletId: chaiNagri.id,
    couponType: 'FIXED_AMOUNT',
    discountValue: 300,
    perUserLimit: 2,
    shortDescription: '2 times in membership year',
    offerRules: {
      offerKind: 'FLAT_OFF',
      minBill: 999,
      discountAmount: 300,
      perUserQuota: 2,
      stackable: false,
      channel: 'dine_in',
      blackoutDates: ['12-25', '12-31', '02-14'],
    },
  });
  await upsertOffer({
    code: 'CHAI-10P',
    title: 'Min ₹500 → 10% off',
    slug: 'chai-nagri-10pct',
    outletId: chaiNagri.id,
    couponType: 'PERCENTAGE',
    discountValue: 10,
    perUserLimit: 999,
    shortDescription: 'Unlimited in year',
    offerRules: {
      offerKind: 'PERCENT_OFF',
      minBill: 500,
      discountPercent: 10,
      perUserQuota: null,
      stackable: false,
      channel: 'dine_in',
    },
  });

  await upsertOffer({
    code: 'MOHAL-GIFT',
    title: 'Gift certificate ₹1000 off',
    slug: 'mohalla-gift-1000',
    outletId: mohalla.id,
    couponType: 'GIFT_CERTIFICATE',
    discountValue: 1000,
    perUserLimit: 5,
    shortDescription: '5 coupons · min bill ₹4000',
    offerRules: {
      offerKind: 'GIFT_CERTIFICATE',
      minBill: 4000,
      discountAmount: 1000,
      perUserQuota: 5,
      perDayLimit: 5,
      stackable: false,
      channel: 'both',
    },
  });
  await upsertOffer({
    code: 'MOHAL-BOGO',
    title: 'BOGO — Soup to starters',
    slug: 'mohalla-bogo',
    outletId: mohalla.id,
    couponType: 'BOGO',
    discountValue: 0,
    perUserLimit: 999,
    shortDescription: 'Unlimited till validity',
    offerRules: {
      offerKind: 'BOGO',
      applicableItems: [
        'Soup',
        'Dessert',
        'Mocktail',
        'Cold Coffee',
        'Pasta',
        'Chinese Starter',
      ],
      perUserQuota: null,
      stackable: false,
      channel: 'both',
    },
  });
  await upsertOffer({
    code: 'MOHAL-20P',
    title: 'Food ₹2500+ → 20% off',
    slug: 'mohalla-20pct',
    outletId: mohalla.id,
    couponType: 'PERCENTAGE',
    discountValue: 20,
    perUserLimit: 999,
    shortDescription: 'Welcome food billing offer · unlimited year',
    offerRules: {
      offerKind: 'PERCENT_OFF',
      minBill: 2500,
      discountPercent: 20,
      perUserQuota: null,
      stackable: false,
      channel: 'both',
    },
  });

  await upsertOffer({
    code: 'VEL-20P',
    title: 'Min ₹999+ → 20% flat',
    slug: 'velora-20pct',
    outletId: velora.id,
    couponType: 'PERCENTAGE',
    discountValue: 20,
    perUserLimit: 999,
    shortDescription:
      'Minimum billing ₹999+ — get 20% flat on all customer services. Unlimited during membership year.',
    offerRules: {
      offerKind: 'PERCENT_OFF',
      minBill: 999,
      discountPercent: 20,
      perUserQuota: null,
      stackable: false,
      channel: 'both',
    },
  });
  await upsertOffer({
    code: 'VEL-30P',
    title: 'Min ₹2999+ → 30% flat',
    slug: 'velora-30pct',
    outletId: velora.id,
    couponType: 'PERCENTAGE',
    discountValue: 30,
    perUserLimit: 999,
    shortDescription:
      'Minimum billing ₹2999+ — get 30% flat on all customer services. Unlimited during membership year.',
    offerRules: {
      offerKind: 'PERCENT_OFF',
      minBill: 2999,
      discountPercent: 30,
      perUserQuota: null,
      stackable: false,
      channel: 'both',
    },
  });
  await upsertOffer({
    code: 'VEL-FREE1',
    title: 'One free service (pick one)',
    slug: 'velora-pick-one',
    outletId: velora.id,
    couponType: 'PICK_ONE_FREE',
    discountValue: 0,
    perUserLimit: 1,
    shortDescription: 'One-time complimentary service',
    offerRules: {
      offerKind: 'PICK_ONE_FREE',
      perUserQuota: 1,
      pickOneOptions: [
        { label: 'DE-Tan', value: 400 },
        { label: 'Woman Hair Cut', value: 500 },
        { label: 'Male Hair Cut', value: 250 },
        { label: 'Head Massage with oil', value: 450 },
      ],
      stackable: false,
    },
  });

  await upsertOffer({
    code: 'PUNJ-FREE300',
    title: 'Complimentary ₹300 food',
    slug: 'punjab-comp-300',
    outletId: punjab.id,
    couponType: 'COMPLIMENTARY_VALUE',
    discountValue: 300,
    perUserLimit: 5,
    shortDescription: '5 vouchers · max 1 per day',
    offerRules: {
      offerKind: 'COMPLIMENTARY_VALUE',
      complimentaryValue: 300,
      perUserQuota: 5,
      perDayLimit: 1,
      exclusivePerVisit: false,
      stackable: false,
      channel: 'dine_in',
    },
  });
  await upsertOffer({
    code: 'PUNJ-CASH500',
    title: 'Min ₹1500 → ₹500 off',
    slug: 'punjab-cash-500',
    outletId: punjab.id,
    couponType: 'FIXED_AMOUNT',
    discountValue: 500,
    perUserLimit: 10,
    shortDescription: '10 vouchers · stack by bill step ₹1500',
    offerRules: {
      offerKind: 'FLAT_OFF',
      minBill: 1500,
      discountAmount: 500,
      billStepAmount: 1500,
      perUserQuota: 10,
      exclusivePerVisit: false,
      stackable: false,
      channel: 'dine_in',
    },
  });
  await upsertOffer({
    code: 'PUNJ-BOGO',
    title: 'BOGO by category',
    slug: 'punjab-bogo-cat',
    outletId: punjab.id,
    couponType: 'BOGO',
    discountValue: 0,
    perUserLimit: 999,
    shortDescription: 'One category per visit',
    offerRules: {
      offerKind: 'BOGO',
      applicableItems: ['Dessert', 'Pasta', 'Soup', 'Mocktail'],
      perVisitLimit: 1,
      exclusivePerVisit: false,
      cooldownHours: 4,
      stackable: false,
      channel: 'dine_in',
    },
  });

  // Link every ACTIVE outlet to Lo-ji yearly membership
  const activeOutlets = await prisma.outlet.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true },
  });
  for (const row of activeOutlets) {
    await prisma.membershipPlanOutlet.upsert({
      where: {
        planId_outletId: { planId: lojiYearly.id, outletId: row.id },
      },
      update: {},
      create: { planId: lojiYearly.id, outletId: row.id },
    });
  }
  console.log(`Linked ${activeOutlets.length} ACTIVE outlets → lo-ji-yearly`);
  await prisma.systemSetting.upsert({
    where: { key: 'brand_name' },
    update: { value: 'Lo-ji' },
    create: { key: 'brand_name', value: 'Lo-ji' },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'welcome_coupon_id' },
    update: { value: welcome.id },
    create: { key: 'welcome_coupon_id', value: welcome.id },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'membership_enabled' },
    update: { value: true },
    create: { key: 'membership_enabled', value: true },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'whatsapp_enabled' },
    update: { value: false },
    create: { key: 'whatsapp_enabled', value: false },
  });
  await prisma.systemSetting.upsert({
    where: { key: 'sms_enabled' },
    update: { value: true },
    create: { key: 'sms_enabled', value: true },
  });

  await prisma.whatsAppTemplate.upsert({
    where: { name: 'new_user_verified' },
    update: { status: 'ACTIVE' },
    create: {
      name: 'new_user_verified',
      templateName: 'new_user_verified',
      templateType: 'NEW_USER_VERIFIED',
      language: 'en',
      provider: 'AISENSY',
      status: 'ACTIVE',
    },
  });

  // Remove legacy sample customer if present
  const sample = await prisma.user.findUnique({ where: { mobile: '919111222333' } });
  if (sample?.role === 'CUSTOMER') {
    await prisma.couponClaim.deleteMany({ where: { userId: sample.id } });
    await prisma.redemption.deleteMany({ where: { userId: sample.id } });
    await prisma.favoriteCoupon.deleteMany({ where: { userId: sample.id } });
    await prisma.favoriteOutlet.deleteMany({ where: { userId: sample.id } });
    await prisma.userMembership.deleteMany({ where: { userId: sample.id } });
    await prisma.payment.deleteMany({ where: { userId: sample.id } });
    await prisma.notification.deleteMany({ where: { userId: sample.id } });
    await prisma.whatsAppMessage.deleteMany({ where: { userId: sample.id } });
    await prisma.user.delete({ where: { id: sample.id } });
  }

  console.log('Seed complete.')
  console.log({
    superAdmin: { email: adminEmail, password: '(from ADMIN_PASSWORD env)' },
    outletAdmin: { email: outletEmail, password: '(from OUTLET_PASSWORD env)' },
    welcomeCoupon: welcome.couponCode,
  })
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
