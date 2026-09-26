import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding REDEEM database...');

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@redeem.app').toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@12345'
  const outletEmail = (process.env.OUTLET_EMAIL || 'outlet@redeem.app').toLowerCase()
  const outletPass = process.env.OUTLET_PASSWORD || 'Outlet@12345'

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
    update: { status: 'ACTIVE' },
    create: {
      name: 'REDEEM Plus',
      slug: 'redeem-plus-monthly',
      description: 'Extra discounts and exclusive coupons every month.',
      price: 199,
      currency: 'INR',
      durationValue: 1,
      durationUnit: 'MONTH',
      discountPercentage: 10,
      exclusiveCouponAccess: true,
      status: 'ACTIVE',
      benefits: { highlights: ['Extra discounts', 'Exclusive coupons', 'Early access'] },
      benefitItems: {
        create: [
          {
            title: 'Extra discount',
            benefitType: 'EXTRA_DISCOUNT',
            value: '10',
            status: 'ACTIVE',
          },
          {
            title: 'Exclusive coupons',
            benefitType: 'EXCLUSIVE_COUPON',
            status: 'ACTIVE',
          },
        ],
      },
    },
  });

  await prisma.membershipPlan.upsert({
    where: { slug: 'redeem-plus-yearly' },
    update: { status: 'ACTIVE' },
    create: {
      name: 'REDEEM Plus Yearly',
      slug: 'redeem-plus-yearly',
      description: 'Best value annual membership.',
      price: 1499,
      currency: 'INR',
      durationValue: 12,
      durationUnit: 'MONTH',
      discountPercentage: 15,
      exclusiveCouponAccess: true,
      status: 'ACTIVE',
    },
  });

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

  console.log('Seed complete.');
  console.log({
    superAdmin: { email: 'admin@redeem.app', password: 'Admin@12345' },
    outletAdmin: { email: 'outlet@redeem.app', password: 'Outlet@12345' },
    welcomeCoupon: welcome.couponCode,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
