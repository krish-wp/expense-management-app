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
- Send connection requests.
- Accept or reject requests.
- Connect with multiple friends.
- View all connected friends.
- Open a separate expense dashboard for each friend.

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

- Clean, modern and minimal interface.
- Responsive on mobile and desktop.
- Easy friend list and individual expense dashboards.
- Simple balance overview.
- Avoid unnecessary animations and features.
- Accent color: `indigo-600` for primary actions, links, focus rings, selected pills.
- Money semantics: green (`text-green-700`) = owed to you / getting money; red (`text-red-700`) = you owe / errors. Never use red/green for non-money decoration.
- No icon libraries, no UI kits, no animation libraries.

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
  components/   BalanceCard, ExpenseForm, ExpenseList, SettlementForm, ActivityList, AppHeader
  api.ts        typed fetch wrapper + types + formatPaise()
  auth.tsx      AuthProvider context
  index.css     Tailwind import + base styles only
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
- No new dependencies without asking. No UI kits, icon libraries, or animation libraries.
- Copy these class patterns exactly; do not invent new ones:

```
Page container:   mx-auto max-w-lg px-4 py-16        (auth pages: max-w-sm)
Card:             rounded border border-neutral-200 bg-white
List:             divide-y divide-neutral-200 rounded border border-neutral-200 bg-white
Primary button:   rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-50
                  hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600
Secondary button: rounded border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100
Small button:     px-2.5 py-1.5 text-xs (only in dense rows)
Input:            rounded border border-neutral-300 px-3 py-2 text-sm
                  focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100
Label:            text-xs font-medium text-neutral-600 (every input needs a label or aria-label)
Error text:       text-sm text-red-700
Heading:          text-2xl font-semibold tracking-tight
Section heading:  text-sm font-medium
Meta text:        text-xs text-neutral-500
```

- Buttons: one size scale only. Primary/secondary are `px-3 py-2 text-sm`. Use `px-2.5 py-1.5 text-xs` only when the button sits inside a dense list row.
- Money display: always through `formatPaise()`. Never hand-format ₹ symbols or decimal places.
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
- Empty states are required for every list: one sentence telling the user what to do next.
- Loading is handled at the page level with a simple text state for now.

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
- Test accounts: `krish@test.com`, `rahul@test.com`, `aman@test.com` / password `secret1`.
- Balance semantics: `netPaise > 0` → friend owes you; `netPaise < 0` → you owe friend.
