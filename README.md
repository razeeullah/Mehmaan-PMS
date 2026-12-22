# Mehmaan PMS (working name) — Production App v1

Multi-tenant hotel PMS SaaS for small/mid Pakistani hotels.
Stack: Next.js 16 (App Router) + TypeScript. Runtime DB: Node built-in SQLite (zero native deps); prisma/schema.prisma is the PostgreSQL production model.


## Run locally
```bash
npm install
cp .env.example .env
npm run dev         # http://localhost:3000
```
The pilot hotel (Grand Montis, real published rates, labelled demo
guests/rooms) seeds itself on first load.

Demo accounts (disabled in production by default; isolated to `demo-sandbox`):
- Set `ALLOW_DEMO_LOGIN=true` and `DEMO_OWNER_PASSWORD` / `DEMO_DESK_PASSWORD` / `DEMO_HK_PASSWORD` in `.env` for local testing.

Public direct-booking page: `/book`

## Production deploy
Single-server pilot (VPS/Fly.io with a persistent volume):
1. Set a long random `SESSION_SECRET`; optionally `DATABASE_FILE` on the volume
2. `npm install && npm run build && npm start`
3. Change demo passwords / create real staff accounts
4. Back up the SQLite file daily

Scale-out path: `prisma/schema.prisma` is the PostgreSQL model. Swap
`lib/db.ts` for Prisma/pg behind the same repository functions, add a
Postgres exclusion constraint against overlapping active reservations
per room, then deploy multi-instance.

## What is built
- Auth with hashed passwords, signed session cookie, role permissions
- Tenant-scoped data layer (`hotelId` on every query)
- Dashboard KPIs, reservations with transactional availability checks,
  check-in/out/cancel, housekeeping, folios (charges + payments),
  reports + audit log, AI panel (owner briefing, pricing, WhatsApp drafts),
  public direct-booking page

## Docs
- `docs/FEATURES.md` — complete feature list with phase tags (P1/P2/P3/AI)

## Next
Tape-chart calendar, invoice PDF, WhatsApp Cloud API agent, hotel
onboarding + subscription billing, channel manager (P2).
