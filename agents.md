# Expense Sharing App

## 1. Project Goal

Build a simple, modern expense-sharing app inspired by Splitwise.

Users can connect with multiple friends individually and manage separate shared expenses with each friend.

There are no groups in the initial version. Every connection is a separate two-person expense relationship.

## 2. How It Works

1. Users create their own accounts.
2. Users find friends using their email addresses.
3. They send and accept connection requests.
4. A user can connect with multiple friends.
5. Each friendship has its own expense history and balance.
6. Either person can add expenses.
7. Both people can see shared expenses and activity.
8. The app calculates who owes whom.
9. Either person can record repayments.

## 3. Main Features

### Authentication
- Sign up and log in.
- Separate accounts for every user.
- Secure authentication.

### Friends
- Search for friends by email.
- Share an invite link (`/invite/:userId`) so friends can connect without typing an email.
- Send connection requests.
- Accept or reject requests.
- Connect with multiple friends.
- View all connected friends.
- Open a separate expense dashboard for each friend.
- Remove a connected friend with inline confirmation; this permanently deletes that connection's shared expenses, settlements, and balance history.

### Expenses
- Add expense title and amount.
- Select who paid.
- Split expenses equally between the two connected users.
- Record who added the expense.
- View expense details.
- Edit or delete expenses with proper permissions.

### Shared Activity
- Both connected users see the same expense history.
- Display who added each expense.
- Display who paid.
- Show settlement activity.
- Keep separate activity for every friendship.

### Balances
- Show how much each friend owes you.
- Show how much you owe each friend.
- Calculate balances independently for each friendship.
- Record repayments.
- Update balances automatically.

## 4. Example

Krish connects with Rahul and Aman.

**With Rahul:**
- Krish pays ₹1,000 for dinner.
- Split equally: ₹500 each.
- Rahul owes Krish ₹500.

**With Aman:**
- Aman pays ₹600 for a movie.
- Split equally: ₹300 each.
- Krish owes Aman ₹300.

These balances and expense histories must remain completely separate.

Rahul must never be able to see Krish and Aman's expenses.

## 5. Technology

- Frontend: React + Vite + TypeScript
- Styling: Tailwind CSS
- Backend: Node.js + Express
- Database: PostgreSQL
- ORM: Prisma
- Mobile: Capacitor 8 → Android (debug APK built by GitHub Actions)

## 6. Important Rules

- Support multiple individual friend connections.
- Each expense belongs to exactly one two-person connection.
- No groups in the initial version.
- Store money as integer paise.
- Mobile number is the primary user differentiator: one phone number = one account. Reject signup if the phone already exists (after normalizing to a 10-digit Indian mobile).
- Track who added an expense separately from who paid.
- Expense shares must equal the original expense amount.
- Protect users' private data.
- Only connected users can access their shared expenses.
- Keep balance calculations accurate.

## 7. Design

- Direction: **ink statement** — quiet light surfaces, one bold moment per page: an oversized display numeral on a plain white card with a single hairline rule. No gradients, glow, or glass anywhere.
- Responsive on mobile and desktop.
- Easy friend list and individual expense dashboards.
- Simple balance overview.
- Typography: **Plus Jakarta Sans** single family — main headings (h1) `font-bold` (700), section headings (h2–h6) `font-semibold` (600), body 400, amounts/balances `font-bold` (700), buttons `font-semibold` (600), secondary labels `font-normal` (400). Money always uses `tabular-nums`.
- Boldness budget: spend it on the type scale alone. Solid indigo buttons (`bg-indigo-600`), flat solid-color avatars, solid white bottom nav with a hairline top (`.bottom-nav`), white cards with `border-neutral-200`.
- Motion: one count-up on the balance (`hooks/useCountUp.ts`) is the only entrance motion — no staggered list reveals. Every motion is gated behind `prefers-reduced-motion` — the global kill block in `index.css` must stay.
- Accent color: `indigo-600` for primary actions, links, focus rings, selected pills.
- Money semantics: green (`text-green-700`) = owed to you / getting money; red (`text-red-700`) = you owe / errors. Never use red/green for non-money decoration. On the white hero, the big number stays ink (`text-neutral-900`); direction is carried by the ± sign, the semantic label, and the icon chip.
- Icons: `lucide-react` only. One consistent stroke set; never mix icon libraries.
- Section headings: sentence case, never ALL-CAPS eyebrows.
- Elevation: cards use `shadow-card`; clickable cards add `hover:shadow-card-hover`.
- Avatars: `components/Avatar.tsx` initials circles with flat solid color chips (white text). Never use green/red avatar palettes (reserved for money).

## 8. Development Rules

- Build one feature at a time.
- Keep code simple and readable.
- Avoid unnecessary dependencies.
- Test each feature before moving forward.
- Ask before adding features outside this scope.

## 9. Main Priority

Build a reliable expense-sharing application where users can connect with multiple friends individually.

Every connection must have its own expenses, activity and balance.

Do not implement group functionality in the initial version.

## 10. Coding Style & Conventions

Follow these rules exactly so every AI agent (and human) produces consistent code.

### Project Structure

```
server/src/
  shared/       prisma, http, jwt, errors, money, friendshipAccess
  features/     auth, friendships, users, expenses, settlements, balances, activity
                each feature: routes.ts → controller.ts → service.ts (+ serializer.ts)
  index.ts      mounts feature routers

client/src/
  pages/        one file per route: Home, Friend, Login, Signup, Requests
  components/   BalanceCard, ExpenseForm, ExpenseList, SettlementForm, ActivityList,
                AppHeader, Avatar, EmptyState, Spinner
  api.ts        typed fetch wrapper + types + formatPaise()
  auth.tsx      AuthProvider context
  index.css     Tailwind import + @theme tokens + base styles
```

### Server Rules

- Feature folders only. Routes register paths, controllers validate/parse request bodies, services hold business logic, serializers map Prisma rows → API response shapes. Never put business logic in routes.
- Errors through shared `http.ts` helpers. Never leak raw Prisma/DB errors to clients.
- Money is integer paise only. All arithmetic via `shared/money.ts`. Never use floats for money.
- Access control through `shared/friendshipAccess.ts`. Never trust a `friendshipId` from the request without verifying membership.
- Track `addedById` separately from `paidById` on expenses. Never conflate them.
- After any `schema.prisma` change: run `npx prisma migrate dev` and `npx prisma generate`.
- `splitMode: NONE` → non-payer owes full amount. `splitMode: EQUAL` → equal split via `splitEqual()` (remainder to payer).

### Client Rules

- Tailwind CSS v4, CSS-first config. No `tailwind.config.*` file. Utilities written inline in JSX.
- Allowed dependency: `lucide-react` for icons. No UI kits or animation libraries.
- Copy these class patterns exactly; do not invent new ones:

```
Page container:   mx-auto w-full max-w-xl px-4 sm:px-6 py-8
                  (auth pages: max-w-sm + min-h-screen flex items-center justify-center)
Card:             rounded-xl border border-neutral-200 bg-white shadow-card
Clickable card:   + transition-shadow hover:shadow-card-hover
List:             rounded-xl border border-neutral-200 bg-white shadow-card overflow-hidden
                  rows: divide-y divide-neutral-100, hover:bg-neutral-50 transition-colors
Primary button:   rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white
                  hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition
Secondary button: rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold
                  hover:bg-neutral-50 active:scale-[.98] transition
Small button:     rounded-lg px-2.5 py-1.5 text-xs font-semibold (only in dense rows)
Input:            rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm
                  placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100
Label:            block text-xs font-normal text-neutral-600 (every input needs a label or aria-label)
Section heading:  text-sm font-semibold text-neutral-500 (sentence case — no uppercase)
Heading:          text-2xl font-bold tracking-tight (h1 = 700)
Error text:       text-sm text-red-700
Meta text:        text-xs text-neutral-500
Money:            font-bold (700) + tabular-nums (always) + formatPaise()
Badge/pill:       rounded-full px-2 py-0.5 text-xs font-semibold
Empty state:      <EmptyState icon={LucideIcon} title hint />
Loading:          <Spinner />
```

- Buttons: two size scales only. Primary/secondary are `px-4 py-2.5 text-sm`. Use `px-2.5 py-1.5 text-xs` only when the button sits inside a dense list row.
- Money display: always through `formatPaise()`. Never hand-format ₹ symbols or decimal places. Money elements carry `tabular-nums`.
- Money colors: `text-green-700` = getting / owed to you; `text-red-700` = paying / you owe. Same colors for balance badges and expense direction indicators.
- Destructive actions (delete) require an inline confirmation step. Never delete on first click.
- Gender-neutral copy. Say "Paid by friend", never "Paid by him".
- Every route page and interactive control must have a visible label or `aria-label`.
- Dates in list rows: short form via `toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })`.
- Forms: money inputs use `type="text" inputMode="decimal"` (no `type="number"` spinners). Password fields include a show/hide toggle.

### Component Rules

- Components receive data via props; no direct `fetch` inside components — always call `api.*` from `api.ts`.
- One component per file. File name matches the exported component name (PascalCase).
- Keep components small. If a component exceeds ~200 lines, split it.
- Empty states use the shared `EmptyState` component: icon + one sentence telling the user what to do next.
- Loading is handled at the page level with the shared `Spinner` component.

### Verification (run before claiming work is done)

```
cd server && npx tsc --noEmit
cd client && npm run lint && npm run build
```

For API changes, verify with curl walkthroughs against local data. For UI changes, eyeball every affected route in the browser at mobile and desktop widths.

### Environment Gotchas (WSL)

- `node_modules` is installed on Windows. Linux native binaries are installed manually. Never `rm -rf node_modules` — reinstalling will break native packages (prisma, oxlint).
- `tsx watch` sometimes fails to reload after schema or dependency changes. Kill all `tsx` processes and restart the server if changes do not appear.
- Dev servers: API on `:3001`, Vite client on `:5173`, Postgres via `docker compose up -d` on `:5432`.
- Test accounts: `krish@test.com` / password `secret1`; `rahul@test.com` / password `secret12` (new accounts require 8+ characters).
- Balance semantics: `netPaise > 0` → friend owes you; `netPaise < 0` → you owe friend.

## 11. Mobile (Android)

- Capacitor wraps the Vite build into an Android app: `client/capacitor.config.ts` (appId `com.krish.yuno`, webDir `dist`), native project committed at `client/android/`.
- All `@capacitor/*` packages (core, cli, android) must share one major version — currently 8. Never mix majors; verify with `cd client && npx cap doctor`.
- Release builds bake the API URL from `client/.env.production` (Render, HTTPS). Never point release builds at `http://` LAN URLs; no cleartext HTTP in production.
- Build path: `.github/workflows/android.yml` builds a debug APK on push to `main` (paths: `client/**`). The APK is uploaded as the `yuno-debug-apk` artifact (GitHub Actions tab, 30-day retention) **and** published to the permanent GitHub Release tag `latest` (`https://github.com/krish-wp/expense-management-app/releases/latest`) — share the release link, not the artifact.
- Local loop: `cd client && npm run build && npx cap sync android` (sync copies `dist/` into the Android project). Compiling the APK itself needs JDK + Android SDK — use CI instead of installing toolchains in WSL.
- After any `capacitor.config.ts` change or Capacitor package bump, run `npx cap sync android`.
- The phone talks to the Render API directly (`https://expense-management-app-jiiv.onrender.com`); expect a ~20s cold start on the first request after idle.

## 11a. Hosting (production URLs)

| Piece | URL | Deploy trigger |
|-------|-----|----------------|
| Web frontend (React SPA) | `https://expense-management-app-topaz.vercel.app` (Vercel, root dir `client`) | Push to `main` touching `client/**` |
| API + database | `https://expense-management-app-jiiv.onrender.com` (Render) | Push to `main` (`render:build` / `render:start`) |
| APK download | `https://github.com/krish-wp/expense-management-app/releases/latest` | Same workflow as the APK build |

- `client/.env.production` bakes `VITE_API_URL` (Render) and `VITE_PUBLIC_URL` (Vercel) into every production build — the APK and the web app share both values. Invite/copy links always point at the Vercel origin, never `localhost`.
- `client/vercel.json` rewrites all paths to `index.html` (SPA fallback) so `/invite/:token` deep links survive a refresh.
- Render `CLIENT_ORIGIN` (dashboard env) must list the Vercel origin, comma-separated with `http://localhost:5173`, or CORS blocks the web app.

## 12. Multi-Agent Development Team

This project uses a native OpenCode multi-agent team configured in `.opencode/agents/`. Each agent is a markdown file invoked via the Task tool. The Team Lead is the primary orchestrator; specialists are subagents.

### Team Structure

| Agent | File | Role |
|-------|------|------|
| Team Lead | `.opencode/agents/team-lead.md` | Engineering manager, orchestrator, primary entry point |
| Product Manager | `.opencode/agents/product-manager.md` | Requirements, features, acceptance criteria, roadmap |
| UI/UX Designer | `.opencode/agents/ui-ux-designer.md` | Fintech-quality interfaces, mobile-first, design system |
| Frontend Developer | `.opencode/agents/frontend-developer.md` | React/TypeScript implementation, Capacitor/Android |
| Backend Developer | `.opencode/agents/backend-developer.md` | Node.js/Express APIs, auth, business logic, security |
| Database Architect | `.opencode/agents/database-architect.md` | PostgreSQL/Prisma schema, queries, migrations, integrity |
| QA Engineer and Code Reviewer | `.opencode/agents/qa-reviewer.md` | Testing, edge cases, bug/security/regression review |

### Workflow

`Understand → Plan → Delegate → Develop → Test → Review → Report`

1. You tell the Team Lead what to build.
2. Team Lead coordinates with Product Manager (acceptance criteria), then delegates to specialists.
3. Specialists work in parallel on independent, non-overlapping files.
4. QA Engineer reviews and verifies (`check:fast` + `check:build`).
5. Team Lead reports completion, verification results, and blockers to you.

### File Ownership (prevents conflicting edits)

Each agent owns specific files. Agents only edit their owned files:

- **Database Architect:** `server/src/shared/*`, `server/prisma/schema.prisma`, `server/prisma/migrations/*`
- **Backend Developer:** `server/src/features/*/routes.ts`, `controller.ts`, `service.ts`, `serializer.ts`, `server/src/index.ts`, `server/scripts/*`
- **Frontend Developer:** `client/src/api.ts`, `auth.tsx`, `App.tsx`, `hooks/*`, `components/*` (impl), `pages/*` (impl), `capacitor.config.ts`, `android/*`
- **UI/UX Designer:** `client/src/index.css`, `components/*` (design), `pages/*` (design)
- **Team Lead:** `AGENTS.md`, `CONSTRAINTS.md`, `.github/workflows/*`
- **QA Reviewer / Product Manager:** No file edits (review and requirements only)

### Interaction

- **Start a feature:** Tell Team Lead: "Build <feature>"
- **Check progress:** Ask Team Lead: "What's the status of <feature>?"
- **Report a bug:** Tell QA Reviewer or Team Lead
- **Approve changes:** Team Lead presents summaries; you confirm before merging
- **No feature is complete** without QA approval and passing verification (`check:fast` + `check:build`)
