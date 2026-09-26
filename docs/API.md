# REDEEM API Reference

Base URL: `http://localhost:3000/api/v1`

Auth: HTTP-only cookies (or `Authorization: Bearer <token>`).

## Response shape

```json
{ "success": true, "message": "...", "data": {} }
```

```json
{ "success": false, "message": "...", "errorCode": "COUPON_ALREADY_REDEEMED" }
```

## Customer Auth

| Method | Path | Body |
|--------|------|------|
| POST | `/auth/request-otp` | `{ mobile, purpose?, fullName? }` |
| POST | `/auth/verify-otp` | `{ mobile, otp, purpose?, fullName? }` |
| POST | `/auth/resend-otp` | `{ mobile, purpose? }` |
| POST | `/auth/logout` | — |
| GET | `/auth/me` | — |

## Key customer routes

`/coupons`, `/coupons/:id/claim`, `/users/me/*`, `/outlets`, `/categories`, `/membership-plans`, `/payments/razorpay/*`

## Outlet

`/outlet/auth/login`, `/outlet/coupons/validate`, `/outlet/coupons/redeem`, `/outlet/redemptions`, `/outlet/profile`

## Admin

`/admin/auth/login`, `/admin/dashboard`, `/admin/users`, `/admin/outlets`, `/admin/coupons`, `/admin/memberships/*`, `/admin/whatsapp/*`, `/admin/settings`, `/admin/audit-logs`

## Seed credentials

- Super Admin: `admin@redeem.app` / `Admin@12345`
- Outlet Admin: `outlet@redeem.app` / `Outlet@12345`
