# YUNO

A focused, two-person expense-sharing app. Each friendship gets its own private ledger — no groups, no shared group clutter — with clear balances, flexible splits, repayments, and history that stays intact after settling up.

- Web app: https://expense-management-app-topaz.vercel.app
- API health: https://expense-management-app-jiiv.onrender.com/health
- Android debug APK: https://github.com/krish-wp/expense-management-app/releases/latest

## Features

### Shared ledgers for two
- One isolated ledger per accepted friendship: expenses, settlements, activity, and balance.
- Add friends by email request or share an expiring, revocable invite link (`/invite/:token`).
- Accept, reject, or cancel requests; remove a friend with inline confirmation (cascades that ledger).
- Accounts use a normalized 10-digit Indian mobile number and unique email; auth uses JWT and rate-limited login/signup.

### Expenses and splits
- Track title, amount, who paid, and who added the expense.
- Split modes: `NONE` (non-payer owes the full amount), `EQUAL` (remainder paise goes to the payer), and `CUSTOM` (non-payer's exact share; payer absorbs the remainder).
- View expense details and edit or delete only as the creator (`addedById`).
- All money is integer paise; shares always sum to the expense total.

### Balances and repayments
- Per-friend net balance: positive means the friend owes you, negative means you owe them.
- Record partial repayments with payer/payee direction; payer-initiated payments start as `PENDING` until the payee confirms.
- Payee-initiated receipts are `CONFIRMED` immediately.
- Settling up soft-archives active expenses and settlements with `clearedAt` and records a full settlement.
- Active friend rows hide cleared entries, while Activity and balance calculations keep the complete history. Cleared rows are immutable.

### UPI payments
- Save your UPI ID in Profile (e.g. `name@bank`); friends can see it on your friend card.
- Settle Up shows a QR code and payment link built from the outstanding balance.
- Share the payment link via any app (Web Share API) or copy your UPI ID.
- All money is integer paise; shares always sum to the expense total.

### Activity, notifications, and realtime
- Read-only activity grouped by local calendar day.
- In-app notifications with unread counts and a bottom-navigation badge.
- Authenticated server-sent events (`/events`) push friendship updates; periodic polling remains as a fallback.

### Design and mobile
- Warm editorial-fintech UI: cream surfaces, olive accents, lime highlights, and a dark net-position card on Home.
- Responsive mobile/desktop layout, accessibility-focused controls, reduced-motion support, and self-hosted Plus Jakarta Sans.
- Android wrapper via Capacitor 8 (`com.krish.yuno`), with debug APKs built by GitHub Actions.

## Tech stack

| Layer | Tools |
|-------|-------|
| Client | React 19, Vite 8, TypeScript 7, Tailwind CSS v4, React Router 7, lucide-react, qrcode.react, oxlint |
| Server | Node.js 22, Express 5, TypeScript ESM, Prisma 6, PostgreSQL 16, zod 4, JWT, bcryptjs, express-rate-limit |
| Mobile | Capacitor 8 (Android) |
| Local infra | Docker Compose (PostgreSQL 16) |
| Hosting / CI | Vercel (web), Render (API), GitHub Actions (Android APK) |

## Project structure

```text
client/                     React SPA + Capacitor Android project
  src/pages/                Route pages (Home, Friend, Activity, Auth, ...)
  src/components/           UI components (cards, forms, rows, navigation)
  src/hooks/                Realtime, polling, count-up, back-button hooks
  src/api.ts                Typed API client, money parsing/formatting, cache
  src/auth.tsx              Auth context
  src/index.css             Design tokens, fonts, custom utilities
server/
  prisma/                   Schema and committed migrations
  src/features/<name>/      routes → controller → service (+ serializer)
  src/shared/               Prisma, HTTP/auth helpers, money, access control
  scripts/api-smoke.mjs     End-to-end API smoke test
docker-compose.yml          Local PostgreSQL 16
.github/workflows/          Android APK workflow
agents.md                   Architecture, invariants, and agent conventions
CONSTRAINTS.md              Quality floor
```

## Getting started

### Prerequisites

- Node.js 22+
- npm
- PostgreSQL 16, or Docker Desktop for the bundled local database
- Optional Android builds: JDK 21 and Android SDK 36 (normally run in CI)

### Local setup

Install dependencies for each package:

```bash
npm install --prefix server
npm install --prefix client
```

Create the server environment file if you do not already have one:

```bash
cp server/.env.example server/.env
```

Start PostgreSQL, apply the committed migrations, and run the apps:

```bash
npm run db:up          # starts PostgreSQL 16 via Docker Compose
npm run db:migrate     # applies Prisma migrations and generates the client

npm run dev:server     # API on http://localhost:3001
npm run dev:client     # Vite on http://localhost:5173
```

Open http://localhost:5173. The Vite dev server proxies `/api/*` to
`http://localhost:3001/*`, so `VITE_API_URL` is not needed for normal local web
development. API health is available at http://localhost:3001/health.

### Environment variables

**Server (`server/.env`)**

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API port (default `3001`) |
| `CLIENT_ORIGIN` | Comma-separated allowed web origins |
| `JWT_SECRET` | Signing secret; production must set a non-default value |

**Client (`client/.env`, optional locally)**

| Variable | Purpose |
|----------|---------|
| `VITE_API_URL` | Direct API base URL when not using the Vite proxy, or the hosted API for the Android app |
| `VITE_PUBLIC_URL` | Public web origin used to build shareable invite links; required in the Android APK |

`client/.env.production` points the hosted build at the Render API and Vercel
web origin.

## Verification

Run checks from the repo root:

```bash
npm run check:fast     # client TypeScript + oxlint
npm run check:build    # client production build + server TypeScript
npm run check:task     # both verification gates
```

API smoke test (requires Docker / PostgreSQL):

```bash
npm run test:api
```

This builds the server, starts it on port `3101`, applies migrations, and
exercises auth, friendships, expenses, custom splits, settlements, SSE, and
invitations. It creates persistent test rows in the local database.

Playwright E2E scaffolding is available with `cd client && npx playwright test`;
it requires the API and PostgreSQL to be running. There is currently no unit-test
runner configured.

## Architecture and invariants

- **Money is integer paise everywhere.** Server arithmetic lives in
  `server/src/shared/money.ts` (`splitEqual`, `splitCustom`,
  `isValidCustomSplit`); client parsing/formatting uses `parseRupeesToPaise()` /
  `formatPaise()` in `client/src/api.ts`.
- **Each expense belongs to one friendship.** Access is always verified through
  `server/src/shared/friendshipAccess.ts`; clients never supply a trusted
  `friendshipId`.
- **`addedById` and `paidById` are separate.** Only the creator can edit or
  delete an expense.
- **Errors are JSON `{ error }`.** Prisma details never reach the client; the
  central error handler maps known cases to 409/503/500.
- **Realtime is single-process by default.** The SSE broker in
  `server/src/features/events/service.ts` is in-memory; run one API process or
  add a shared pub/sub adapter before scaling horizontally.
- **API surface:** `/auth`, `/users`, `/friendships`, `/expenses`,
  `/settlements`, `/balances`, `/activity`, `/notifications`, `/invitations`,
  `/events`, and `/health`. Routes are registered in `server/src/index.ts`.

See [agents.md](./agents.md) for full domain rules and
[CONSTRAINTS.md](./CONSTRAINTS.md) for the enforced quality floor.

## Deployment and Android

- **Web:** Vercel serves `client/` and rewrites all paths to `index.html` so
  `/invite/:token` deep links work.
- **API:** Render runs `npm run render:build` then `npm run render:start` from
  `server/`; `CLIENT_ORIGIN` must include the Vercel origin.
- **Android:** after a Capacitor config or package change, run
  `cd client && npm run build && npx cap sync android`. Pushing to `main` with
  `client/**` changes builds a debug APK, uploads the `yuno-debug-apk` artifact,
  and publishes the GitHub Release tag `latest`.
