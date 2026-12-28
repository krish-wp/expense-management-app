# YUNO — Expense Sharing App

Read `CONSTRAINTS.md` too: it is the enforced quality floor (zero suppressions/stubs, LCP ≤ 2500 ms, CLS ≤ 0.1, 0 a11y criticals, 0 float money, 0 unguarded motion, no new deps without discussion, no groups).

## Domain invariants
- Two-person expense sharing (Splitwise-inspired). Every `Friendship` is an isolated ledger: expenses, settlements, activity, and balance. There are no groups; each expense belongs to exactly one friendship.
- Money is integer paise everywhere; DB columns are PostgreSQL `Int` (max `2_147_483_647` paise). Server arithmetic only via `server/src/shared/money.ts` (`splitEqual`, `splitCustom`, `isValidCustomSplit`); client parsing/formatting via `parseRupeesToPaise()` / `formatPaise()` in `client/src/api.ts`. Never use floats for money.
- Split modes: `NONE` = non-payer owes full amount; `EQUAL` = `splitEqual()` (remainder paise goes to payer); `CUSTOM` = `otherSharePaise` is the non-payer's share and the payer absorbs the remainder. Shares must always sum to `amountPaise`.
- `addedById` and `paidById` are separate on expenses. Only the creator (`addedById`) may edit or delete an expense.
- Balance semantics: `netPaise > 0` → friend owes you; `netPaise < 0` → you owe friend. A settlement from→to reduces `from`'s debt.
- Ledger clearing: settle-full soft-archives active `Expense`/`Settlement` rows via `clearedAt` and records a full settlement; active list endpoints and balance calculations filter `clearedAt: null`, while `/activity` includes all rows. Cleared rows are immutable.
- Access control: load friendships through `server/src/shared/friendshipAccess.ts` (`loadAcceptedFriendship` for accepted-ledger operations, `loadFriendshipAccess` when any membership status matters). Never trust `friendshipId`/expense IDs from a request; map failed checks to the existing 404/403 responses.
- Phone is the primary user key: one account per normalized 10-digit Indian mobile (`normalizePhone()` in `features/auth/service.ts`) and unique email; phone is required at signup.
- Errors: JSON `{ error }` via `server/src/shared/errors.ts`; central `errorHandler` maps P2002→409, transient DB→503, unknown→500. Never leak raw Prisma/DB errors. `POST /auth/signup` and `/auth/login` are rate-limited (10 / 15 min).
- Friendships use a canonical ordered pair (`features/friendships/pair.ts`, `@@unique([user1Id, user2Id])`); reuse `orderedPair` and handle existing/rejected rows instead of creating duplicates. Removing a friend cascades its expenses and settlements.
- Invitations are tokenized, expiring/revocable rows (`Invitation.tokenHash`); share link route is `/invite/:token`. `GET /invitations/:token/resolve` is the only unauthenticated invitations route.
- Realtime: after mutations call `publishFriendshipUpdate(friendshipId)` (`features/events/service.ts`); clients use SSE `/events` via `useFriendshipEvents` plus `useAutoRefresh` polling fallback. The broker is in-memory — only safe with one API process unless a shared pub/sub adapter is added.

## Repo shape
- Root `package.json` is an orchestration wrapper (no npm workspaces). `client/` = React 19 + Vite 8 + TypeScript 7 + Tailwind v4 + React Router 7 + oxlint. `server/` = Express 5 + TypeScript ESM + Prisma 6 + PostgreSQL + zod 4 + JWT.
- `server/src/index.ts` wires security headers, CORS (`CLIENT_ORIGIN`), compression, `/health`, and routers: `auth`, `users`, `friendships`, `expenses`, `settlements`, `balances`, `activity`, `notifications`, `invitations`, `events`.
- Server features follow `features/<name>/routes.ts → controller.ts → service.ts (+ serializer.ts)`. Routes only register paths; controllers parse/validate with zod; services hold business logic; serializers map Prisma rows to response shapes. Shared code lives in `server/src/shared/`.
- Server is ESM (`"type": "module"`, `moduleResolution: NodeNext`): relative imports from `.ts` files must keep `.js` extensions.
- Client routes: `client/src/App.tsx`. Pages: `client/src/pages/`; components: `client/src/components/`; hooks: `client/src/hooks/`; auth context: `client/src/auth.tsx`. All HTTP goes through `api.*` in `client/src/api.ts`, which also owns API types, `formatPaise`, and `parseRupeesToPaise`. That wrapper caches GETs for 30 s and clears the cache on non-GET requests; use `fresh = true` / `cache: 'no-store'` where freshness matters.
- Prisma schema: `server/prisma/schema.prisma`; migrations are committed in `server/prisma/migrations/`. After schema changes from `server/`: `npx prisma migrate dev --name <name>` then `npx prisma generate`.
- Design tokens, fonts/`@font-face`, custom classes, and base styles live in `client/src/index.css` (self-hosted fonts in `client/public/fonts/`).

## Commands
Run from repo root unless noted:
- `npm run check:fast` — client `tsc -b` + `oxlint`.
- `npm run check:build` — client `tsc -b && vite build`, then server `tsc --noEmit`.
- `npm run check:task` — both of the above; the required verification gate before claiming work done.
- `npm run test:api` — starts Postgres via Docker, builds server, runs `server/scripts/api-smoke.mjs`. The script boots the built API on `:3101`, runs `prisma migrate deploy` against local Postgres, and tests auth, friendships, expenses, custom splits, settlements, SSE, and invitations. It creates persistent test users/rows in the local DB.
- Dev: `npm run db:up`, `npm run dev:server` (tsx watch, API `:3001`), `npm run dev:client` (Vite `:5173`, proxies `/api` → `http://localhost:3001`). `server/.env` exists locally; template is `server/.env.example`.
- Focused checks: `cd client && npx tsc -b`; `cd client && npm run lint`; `cd server && npx tsc --noEmit`.
- E2E: `cd client && npx playwright test` (requires API + Postgres running; Playwright starts Vite; only the signup/logout test is active, other flows are `test.skip`). No unit-test runner is configured. No CI workflow runs `check:fast`, `check:build`, or tests — `.github/workflows/android.yml` only builds the Android app.
- Server DB scripts: `npm run db:migrate --prefix server`, `db:deploy`, `db:generate`, `db:push`; root also has `npm run db:migrate`. Production Render commands: `render:build` (`npm install && prisma generate && tsc`), `render:start` (retries `prisma migrate deploy` up to 5 times, then `node dist/index.js`).

## Environment & gotchas
- Node 22 in CI. Postgres 16 (`docker-compose.yml`) on `:5432` with `expense`/`expense`/`expense`. Server env keys: `DATABASE_URL` (`postgresql://expense:expense@localhost:5432/expense?schema=public`), `PORT=3001`, `CLIENT_ORIGIN` (comma-separated allowed origins), `JWT_SECRET` (production refuses missing/default secret; tokens expire in 7 d).
- WSL: `node_modules` was installed on Windows and Linux native binaries were installed manually — never `rm -rf node_modules`; reinstalling breaks native packages (`prisma`, `oxlint`). `tsx watch` can fail to reload after schema/dependency changes; kill and restart `tsx`.
- Client tsconfig has `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters` — use `import type` for types. Lint uses oxlint; some pre-existing warnings exist (e.g. `react(set-state-in-effect)`), but never add suppression comments.
- Tailwind v4 is CSS-first: there is no `tailwind.config.*`; write utilities inline and put tokens/custom classes in `client/src/index.css`. Keep the global `prefers-reduced-motion` kill block.

## Client conventions & design system ("warm editorial ledger")
- Design direction: warm editorial-fintech. Cream surface `#f3f2eb`, `#fffefa` cards, ink `#20231d`, olive accent `#526832`/`#405424`, lime highlight `#d7ef91`, muted `#73766d`, soft borders `#e5e3db`/`#e9e7df`. Home has one bold moment: a dark `#1d201b` net-position card with an oversized display numeral. No gradients or glass. Plus Jakarta Sans only; page titles use display weight + tight tracking; amounts always `tabular-nums`. Legacy `indigo-*` utilities are remapped to olive in `index.css`.
- Money colors: getting/owed uses olive/lime (`#405424` on `#edf6da`, lime `#d7ef91` on dark); paying/owe uses clay (`#8e4236` on `#fae8e4`); never use these for non-money decoration. Avatar chips use the flat soft palette in `Avatar.tsx`. Icons from `lucide-react` only. Page and card titles are sentence case; uppercase tracking is reserved for small eyebrow labels. Keep motion limited to `useCountUp` plus existing toast feedback, all behind reduced-motion.
- Reuse these patterns rather than inventing variants:

```text
Page:       mx-auto w-full max-w-6xl px-4 sm:px-6 ... pb-24 (auth uses AuthLayout split card)
Card:       rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]
Strong card: rounded-[1.75rem] border ... p-5 sm:p-7 (dark Home hero uses bg-[#1d201b] text-white)
Clickable:  transition-colors hover:bg-[#f8f7f1]
List:       card + overflow-hidden; rows divide-y divide-[#eeece5]
Primary:    rounded-xl bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition
Secondary:  rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition
Input:      rounded-xl border border-[#d9d9d1] bg-white px-3 py-2.5 text-sm focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10
Eyebrow:    text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]
```

- Components receive data via props, never fetch directly; one PascalCase component per file; keep components near ≤200 lines (split into hooks/helpers). Use shared `EmptyState`, `Spinner`, `Skeleton`, `Toast`; loading at page level. Money inputs use `MoneyInput` (`type="text" inputMode="decimal"`), never `type="number"`. Every input/control needs a label or `aria-label`. Destructive actions require inline confirmation, never delete on first click. Dates in rows use `toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })`. Copy is gender-neutral.
- Allowed dependencies: existing React/Router/Tailwind/Capacitor packages + `lucide-react` for icons. No UI kits or animation libraries; discuss before adding any dependency.

## Mobile, hosting, deploy
- Capacitor 8 wraps the Vite build: `client/capacitor.config.ts` (appId `com.krish.yuno`, webDir `dist`), native project committed at `client/android/`. Keep all `@capacitor/*` packages on major 8; verify with `cd client && npx cap doctor`. After config change/package bump: `cd client && npm run build && npx cap sync android`. APK compilation needs JDK 21 + Android SDK 36 — use CI, not local toolchain installs.
- `.github/workflows/android.yml` runs on push to `main` touching `client/**` or the workflow (also `workflow_dispatch`): builds debug APK, uploads `yuno-debug-apk` artifact (30-day retention), and publishes GitHub Release tag `latest`. Share `https://github.com/krish-wp/expense-management-app/releases/latest`, not the artifact URL.
- Production URLs: web SPA `https://expense-management-app-topaz.vercel.app` (Vercel root `client`; `client/vercel.json` rewrites all paths to `index.html` for `/invite/:token` deep links); API `https://expense-management-app-jiiv.onrender.com` (Render; cold start ~20 s after idle). `client/.env.production` bakes `VITE_API_URL` + `VITE_PUBLIC_URL`; invite/copy links always use `PUBLIC_ORIGIN` (Vercel), never `localhost`. Render `CLIENT_ORIGIN` must include the Vercel origin plus `http://localhost:5173`, comma-separated, or CORS blocks the web app.

## Multi-agent setup
- Local OpenCode agents live in `.opencode/agents/` (gitignored, along with `.agents/` and `skills-lock.json`). Team Lead orchestrates via `Understand → Plan → Delegate → Develop → Test → Review → Report`; no feature is complete without QA review and passing `check:fast` + `check:build`. Build one feature at a time.
- Ownership: Database Architect → `server/src/shared/*`, `server/prisma/schema.prisma`, `server/prisma/migrations/*`; Backend Developer → `server/src/features/**`, `server/src/index.ts`, `server/scripts/*`; Frontend Developer → `client/src/{api.ts,auth.tsx,App.tsx,hooks/*}`, component/page implementation, `client/capacitor.config.ts`, `client/android/*`; UI/UX Designer → `client/src/index.css` and component/page design; Team Lead → root docs (`agents.md`/`AGENTS.md`, `CONSTRAINTS.md`) and `.github/workflows/*`; Product Manager / QA Reviewer → review only, no file edits.

## Model Selection & Routing Policy

Model selection in Antigravity is manual via the chat/settings model picker (workspace rule files cannot auto-switch the active model). Enforce this routing policy via the pre-task check below.

### 1. Default Tier — Gemini 4 Hydrogen (Low Usage)
Use for routine execution (~75–80% of tasks):
- Tailwind v4 / React 19 UI polish (`tabular-nums`, spacing, surface layers, loading/empty/error states)
- Boilerplate Express routes, Zod schemas, DTO types, and single-file refactors
- SSE heartbeats (`: ping\n\n`), `/health` endpoints, graceful `SIGTERM` shutdown
- Test & verification scripts (`Promise.all` race tests, `k6` scripts, auth tests)
- Documentation updates and `git diff` commit sorting

### 2. Escalation Tier — Gemini 4 Helium (High Safety)
Use ONLY when genuinely needed:
- Read-only baseline security/architecture audits (`P0` / `P1` / `P2` triage)
- Financial & concurrency logic: `SELECT ... FOR UPDATE`, canonical `[low, high].sort()` lock ordering, `Idempotency-Key`, `@@unique` constraints, integer paise math (`settle-full`, `POST /expenses`)
- Auth & security boundaries: JWT `algorithms` pinning, SHA-256 refresh token hashing, rotation + `familyId` reuse detection, IDOR ownership checks
- Any task where Hydrogen fails a typecheck, test, or misses an edge case twice

### 3. Auto-Check Before Every Non-Trivial Task
Before editing files or running heavy commands:
- Output one line stating: `Task tier: Hydrogen` or `Task tier: Helium — <reason>`.
- Because model switching is manual in this workspace, do NOT edit files yet when there is a mismatch between the active model and the required tier — stop and tell the user which model to switch to first.
