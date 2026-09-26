import { prisma } from '../models/prisma';

export async function createInAppNotification(input: {
  userId: string;
  type:
    | 'COUPON_CLAIMED'
    | 'COUPON_EXPIRING'
    | 'COUPON_REDEEMED'
    | 'MEMBERSHIP_ACTIVATED'
    | 'MEMBERSHIP_EXPIRING'
    | 'NEW_OFFER'
    | 'CAMPAIGN'
    | 'SYSTEM'
    | 'NEW_USER_VERIFIED';
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  return prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      channel: 'IN_APP',
      title: input.title,
      body: input.body,
      data: (input.data as object | undefined) ?? undefined,
      status: 'UNREAD',
    },
  });
}

export async function listNotifications(userId: string, query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where: { userId } }),
  ]);

  return { items, page, limit, total };
}

export async function markNotificationRead(userId: string, id: string) {
  const existing = await prisma.notification.findFirst({ where: { id, userId } });
  if (!existing) return null;
  return prisma.notification.update({
    where: { id },
    data: { status: 'READ', readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  await prisma.notification.updateMany({
    where: { userId, status: 'UNREAD' },
    data: { status: 'READ', readAt: new Date() },
  });
  return { updated: true };
}
