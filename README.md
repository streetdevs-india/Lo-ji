# REDEEM Platform

Next.js app with UI + API in one process.

## Run

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

- UI: http://localhost:3000
- API: http://localhost:3000/api/v1/health

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [API](docs/API.md)
- [Database](docs/DATABASE.md)

## Dev accounts (after seed)

Credentials come from `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, `OUTLET_EMAIL` / `OUTLET_PASSWORD`). Set strong values before seeding; change after first login. Never use example passwords in production.
