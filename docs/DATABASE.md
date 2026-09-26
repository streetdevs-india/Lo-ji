# Neon PostgreSQL via Prisma (Next.js app)

Schema: `prisma/schema.prisma`  
Client: `@prisma/client`  
Access layer: `lib/server/models/prisma.ts`

See [ARCHITECTURE.md](./ARCHITECTURE.md) for how API handlers call services → Prisma → Neon.

## Core tables

users, otp_verifications, outlets, outlet_applications, outlet_admins, categories, brands, coupons, coupon_claims, redemptions, favorite_coupons, favorite_outlets, membership_plans, membership_benefits, user_memberships, payments, notifications, whatsapp_templates, whatsapp_messages, campaigns, campaign_targets, campaign_events, system_settings, audit_logs, webhook_events

## Redemption locking

`SELECT … FROM coupon_claims WHERE id = $1 FOR UPDATE` inside a Prisma transaction before marking REDEEMED.
