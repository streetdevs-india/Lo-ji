# REDEEM Backend Architecture

## Overview

```
Browser
  │
  ▼
Next.js (UI + API)  —  http://localhost:3000
  ├── app/*                 Customer / Outlet / Admin UI
  └── app/api/v1/[...path]  REST API
        │
        ▼
  lib/server/
    services / integrations / prisma
        │
        ▼
  Neon PostgreSQL
```

Ek hi process. Alag Express server nahi.

## Auth cookies

| Interface | Cookie |
|-----------|--------|
| Customer | `redeem_session` |
| Outlet | `redeem_outlet_session` |
| Admin | `redeem_admin_session` |

## Layers

1. **Route handler** — `app/api/v1/[...path]/route.ts`
2. **Dispatch** — `lib/server/api/dispatch.ts`
3. **Services** — business rules + transactions
4. **Prisma** — Neon PostgreSQL
5. **Integrations** — MSG91, AiSensy, Razorpay (env secrets only)

## Commands

```bash
npm run dev
npm run db:push
npm run db:seed
```
