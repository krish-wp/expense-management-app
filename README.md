# YUNO — Expense Sharing App

[Live Demo] • [60-sec Demo Video] • [Screenshot/GIF]

Two-person expense tracking. Every friendship is an isolated ledger of expenses, settlements, and activity. Core technical focus: exact integer money (paise), canonical friendship pairing, and real-time ledger updates over SSE.

## The Problem & Core Flow

- Two people split expenses (dinner, cab, rent) and need a shared record of who owes whom, without a "group" abstraction.
- One person adds an expense with a split mode (`NONE` / `EQUAL` / `CUSTOM`); the balance updates immediately and the other person is notified.
- Either person records a settlement (UPI / CASH / OTHER). It starts `PENDING` until the payee confirms, then reduces the debt.
- `settle-full` closes the active ledger: archives expenses/settlements via `clearedAt` and records one confirmed settlement for the net, while `/activity` keeps full history.

## Engineering Highlights & Trade-offs

**1. Integer money, never floats.** All money is stored and computed as integer paise in PostgreSQL `Int` columns (max 2,147,483,647 ≈ ₹2.14 crore). Server arithmetic lives in a single module (`server/src/shared/money.ts`: `splitEqual`, `splitCustom`, `isValidCustomSplit`); client parsing/formatting lives in `client/src/api.ts` (`parseRupeesToPaise`, `formatPaise`). `splitEqual` gives the remainder paise to the payer so shares always sum to the total. This avoids floating-point drift entirely; the trade-off is callers must pass whole-paise values and the UI parses rupee strings manually.

**2. Canonical ordered friendship pair.** Friendships use `(user1Id, user2Id)` sorted lexicographically with `@@unique([user1Id, user2Id])` (see `server/src/features/friendships/pair.ts`). `(A,B)` and `(B,A)` resolve to one row, so duplicate friendships cannot be created and invite acceptance re-opens rejected rows instead of inserting duplicates. Naive unordered pairs would allow duplicate ledgers for the same two people.

**3. Ledger clearing instead of deletion.** `settle-full` soft-archives active `Expense`/`Settlement` rows by setting `clearedAt` and records one confirmed settlement for the net amount. Active list endpoints filter `clearedAt: null`; `/activity` and balance calculations include all rows, so history survives clearing and cleared rows are immutable. A naive hard-delete would destroy audit history.

**4. Split modes with a single source of truth.** `NONE` (non-payer owes full), `EQUAL` (remainder to payer), `CUSTOM` (non-payer's exact share; payer absorbs remainder). The balance service (`computeNet`) only counts `CONFIRMED` settlements; `PENDING` rows are tracked separately as `pendingToPayPaise` / `pendingToGetPaise` so a claimed payment doesn't change the balance until confirmed.

**5. Access control maps IDs to 404/403, never leaks existence.** `loadAcceptedFriendship` and `loadFriendshipAccess` validate membership and status; routes return 404 for not-found/non-participant where appropriate so IDs can't be probed. Only `addedById` (expense creator) may edit/delete expenses and settlements; `paidById` is tracked separately. Failed checks map to existing 404/403 responses.

**6. Real-time over SSE with polling fallback.** After mutations the server calls `publishFriendshipUpdate(friendshipId)` to push to in-memory SSE subscribers (`GET /events`). Clients use `useFriendshipEvents` plus `useAutoRefresh` polling fallback. Trade-off: the broker is in-memory, so horizontal scaling requires a shared pub/sub adapter.

**7. Auth and error hygiene.** Phone (normalized 10-digit Indian mobile via `normalizePhone`) is required at signup; email is unique. JWTs expire in 7 days; production rejects the default secret. `POST /auth/signup` and `/auth/login` are rate-limited (10 requests / 15 min). A central `errorHandler` maps P2002 → 409, transient DB errors → 503 with `Retry-After`, unknown → 500, and never leaks raw Prisma errors.

## Architecture & Data Model

```mermaid
erDiagram
    User ||--o{ Friendship : user1 side
    User ||--o{ Friendship : user2 side
    User ||--o{ Expense : paid by
    User ||--o{ Expense : added by
    User ||--o{ Settlement : payer
    User ||--o{ Settlement : payee
    User ||--o{ Settlement : added by
    User ||--o{ Notification : receives
    User ||--o{ Notification : acted by
    User ||--o{ Invitation : sends
    Friendship ||--|{ Expense : contains
    Friendship ||--|{ Settlement : contains
    Friendship ||--o{ Notification : related
```

Server: Express 5 (TypeScript ESM) → feature modules (`routes.ts` → `controller.ts` → `service.ts` + `serializer.ts`) → Prisma 6 → PostgreSQL 16. Clients (React 19 SPA + Capacitor Android WebView) call the API; SSE `/events` pushes ledger updates.

```
Client (React Router, Vite) ──HTTP/JSON──→ Express API ──Prisma──→ PostgreSQL
      ▲                                              │
      └──────────────── SSE /events ─────────────────┘
```

## Tech Stack

| Tool | Role / Why |
|------|-----------|
| Express 5 | HTTP server; minimal, unopinionated, native ESM |
| TypeScript 7 | Static types across server and client |
| Prisma 6 + PostgreSQL 16 | Typed ORM; relational integrity, cascade deletes, canonical-pair unique index |
| zod 4 | Runtime request validation at the controller boundary |
| bcryptjs | Password hashing (12 rounds) |
| jsonwebtoken | Stateless 7-day session tokens |
| express-rate-limit | Brute-force protection on auth and mutation endpoints |
| React 19 + React Router 7 | SPA with nested routes and data APIs |
| Vite 8 | Dev server with HMR and production build |
| Tailwind v4 | CSS-first design system (tokens in `index.css`) |
| lucide-react | Consistent icon set |
| Capacitor 8 | Wraps the Vite build into an Android APK |
| tsx | Run TypeScript directly in dev (no compile step) |
| oxlint | Linting |

## Local Setup

Requirements: Node 22, Docker, PostgreSQL 16 (via Docker Compose).

```bash
# 1. Start Postgres
npm run db:up

# 2. Configure the server
cp server/.env.example server/.env
# Edit server/.env and set a strong JWT_SECRET (required in production):
#   DATABASE_URL="postgresql://expense:expense@localhost:5432/expense?schema=public"
#   PORT=3001
#   CLIENT_ORIGIN=http://localhost:5173
#   JWT_SECRET=<replace with a strong random value>

# 3. Generate the Prisma client and apply migrations
cd server && npx prisma generate && npx prisma migrate dev --name init && cd ..

# 4. Start the API (terminal A) — :3001
npm run dev:server

# 5. Start the client (terminal B) — :5173, proxies /api → :3001
npm run dev:client
```

Client env (optional): copy `client/.env.example` and set `VITE_API_URL`/`VITE_PUBLIC_URL` only if calling the API outside the Vite proxy or from the Capacitor APK.

Run the full API smoke test (builds server, boots on :3101, migrates local Postgres, exercises auth, friendships, expenses, custom splits, settlements, SSE, invitations):
```bash
npm run test:api
```

## Testing & Quality

Commands (run from repo root):
- `npm run check:fast` — client `tsc -b` + oxlint
- `npm run check:build` — client `tsc -b && vite build`, then server `tsc --noEmit`
- `npm run check:task` — both; the verification gate before claiming work done
- `npm run test:api` — full-stack smoke test against real Postgres via Docker

Edge cases exercised by `server/scripts/api-smoke.mjs`:
- `EQUAL` split gives the remainder paise to the payer (₹100 → friend owes ₹50)
- `PENDING` settlement does not change the balance until the payee confirms; payer attempting to confirm → 403; reconfirm → 409
- `CUSTOM` split: share required, must be whole paise in `[0, amount]`; share above total → 400; switching to `EQUAL` clears `otherSharePaise`
- `settle-full` archives active rows via `clearedAt`, rejects pending claims, nets to zero, and keeps cleared rows immutable (editing a cleared settlement → 404); `/activity` retains history
- Invite acceptance uses the canonical ordered pair — no duplicate friendship; a previously `REJECTED` row re-opens to `ACCEPTED`
- Non-participant on SSE → 404; invalid JWT → 401
- Expense above `Int` max (2,147,483,648 paise) → 400

Quality floor (`CONSTRAINTS.md`): zero `@ts-ignore`/`eslint-disable`, zero unimplemented stubs, zero stripped assertions, LCP ≤ 2500 ms, CLS ≤ 0.1, 0 accessibility criticals, 0 float money, 0 unguarded motion.

Server unit tests live in `server/tests/*.test.ts` (`npm test --prefix server`). Playwright E2E exists (`cd client && npx playwright test`); only the signup/logout flow is active, other flows are `test.skip` and require API + Postgres running.

## Known Limitations / Next Steps

- In-memory SSE broker — safe only with one API process; horizontal scaling needs a shared pub/sub adapter.
- Two-person only by design — no groups; each expense belongs to exactly one friendship.
- `settle-full` clears the entire ledger at once — no partial settlement or cross-friendship debt simplification.
- Money capped at PostgreSQL `Int` max (~₹2.14 crore); amounts above are rejected at validation.
- Client GET cache has a 30 s TTL; use `fresh = true` / `cache: 'no-store'` where freshness matters (balances after a mutation).
