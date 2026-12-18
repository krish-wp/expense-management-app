# Admin Feature — Security Hardening & Quality Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden the YUNO admin feature end-to-end — close all security gaps, fix all bugs, and raise quality to the CONSTRAINTS.md floor — then verify with automated checks.

**Architecture:** Server-side security first (rate limiting, input validation, audit logging), then client-side quality (error handling, loading states, accessibility), then end-to-end verification (API smoke tests + type checks + lint).

**Tech Stack:** Express 5 + zod 4 + Prisma 6 + PostgreSQL; React 19 + TypeScript; express-rate-limit; node:test.

**Spec:** This plan — derived from direct audit of `server/src/features/admin/`, `server/src/shared/`, `server/src/features/auth/routes.ts`, and `client/src/pages/admin/`.

## Global Constraints

- Money is integer paise everywhere; never floats (AGENTS.md).
- No groups in v1 (AGENTS.md).
- Gender-neutral copy (AGENTS.md).
- Zero suppressions/stubs; LCP ≤ 2500 ms; CLS ≤ 0.1; 0 a11y criticals (CONSTRAINTS.md).
- No new dependencies without discussion (AGENTS.md).
- Server errors: JSON `{ error }` via `shared/errors.ts`; never leak raw Prisma/DB errors.
- `requireAdmin` must do DB lookup, never trust JWT role claim.
- Mobile-first: all admin pages responsive at 360px width.
- All inputs have labels or `aria-label`; destructive actions use inline confirmation.

## Review Focus

These are the failure modes most likely to bite a user, each pinned to a task:

1. **Forged/stolen JWT granting admin** → Task 1 verifies `requireAdmin` does DB lookup and rejects non-admin tokens (test: `admin-authz.test.ts`).
2. **Brute-force login/signup** → Task 2 re-enables auth rate limiter at 10/15min (test: `rate-limit.test.ts`).
3. **Admin endpoint spam/DoS** → Task 3 adds `mutationLimiter` to admin DELETE/PATCH routes (test: `admin-routes.test.ts`).
4. **Unvalidated query params reaching Prisma** → Task 4 zod-validates `search` and fixes `read` passthrough (test: `admin-controller.test.ts`).
5. **Admin action denial (no audit trail)** → Task 5 adds audit logging for role changes, deletes, revokes (test: `admin-audit.test.ts`).

---

## Phase 1 — Server Security (Tasks 1–5)

### Task 1: Verify & test requireAdmin DB lookup

**Files:**
- Test: `server/tests/admin-authz.test.ts` (extend existing)

**Interfaces:**
- Consumes: `requireAdmin` from `server/src/shared/roleAccess.ts`
- Produces: passing test proving DB lookup, 401 for missing token, 403 for non-admin

- [ ] **Step 1: Read existing `server/tests/admin-authz.test.ts`**

Confirm it covers: no token → 401; valid USER token → 403; valid ADMIN token → 200; forged role claim in JWT → still 403 (DB lookup wins).

- [ ] **Step 2: Add missing test cases**

If any of the four cases above are missing, add them. Key assertion: a JWT signed with `role: "ADMIN"` payload but whose `userId` maps to a `USER` in DB must get 403.

- [ ] **Step 3: Run test**

Run: `cd server && npm test -- admin-authz`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add server/tests/admin-authz.test.ts
git commit -m "test: verify requireAdmin trusts DB role, not JWT claim"
```

---

### Task 2: Re-enable auth rate limiter

**Files:**
- Modify: `server/src/features/auth/routes.ts`
- Test: `server/tests/rate-limit.test.ts` (create if absent)

**Interfaces:**
- Consumes: `rateLimit` from `express-rate-limit`
- Produces: `POST /auth/signup` and `POST /auth/login` return 429 after 10 requests per 15 min

- [ ] **Step 1: Write failing test**

```typescript
// server/tests/rate-limit.test.ts
// 11 rapid POST /auth/login attempts with wrong password
// Expect: first 10 → 401, 11th → 429
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test -- rate-limit`
Expected: FAIL (limiter commented out, all 11 return 401)

- [ ] **Step 3: Uncomment and configure authLimiter**

In `auth/routes.ts`, replace the commented block with:

```typescript
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});
```

Apply to signup and login:

```typescript
authRouter.post("/signup", authLimiter, signupHandler);
authRouter.post("/login", authLimiter, loginHandler);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npm test -- rate-limit`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/src/features/auth/routes.ts server/tests/rate-limit.test.ts
git commit -m "fix: re-enable auth rate limiter (10/15min) on signup and login"
```

---

### Task 3: Rate-limit admin mutation routes

**Files:**
- Modify: `server/src/features/admin/routes.ts`
- Test: `server/tests/admin-routes.test.ts` (create if absent)

**Interfaces:**
- Consumes: `mutationLimiter` from `shared/rateLimit.js`
- Produces: admin DELETE/PATCH return 429 after 30 requests per 15 min

- [ ] **Step 1: Write failing test**

```typescript
// 31 rapid DELETE /admin/friendships/nonexistent with valid ADMIN token
// Expect: first 30 → 404, 31st → 429
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test -- admin-routes`
Expected: FAIL (no limiter, all return 404)

- [ ] **Step 3: Apply mutationLimiter to admin mutation routes**

In `admin/routes.ts`, import `mutationLimiter` and attach to DELETE/PATCH:

```typescript
import { mutationLimiter } from "../../shared/rateLimit.js";

adminRouter.patch("/users/:id/role", mutationLimiter, updateUserRoleHandler);
adminRouter.delete("/friendships/:id", mutationLimiter, deleteFriendshipHandler);
adminRouter.delete("/expenses/:id", mutationLimiter, deleteExpenseHandler);
adminRouter.delete("/settlements/:id", mutationLimiter, deleteSettlementHandler);
adminRouter.delete("/invitations/:id", mutationLimiter, revokeInvitationHandler);
```

GET routes (stats, lists) stay unlimitted — they're read-only and cached client-side.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server && npm test -- admin-routes`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/src/features/admin/routes.ts server/tests/admin-routes.test.ts
git commit -m "fix: rate-limit admin DELETE/PATCH routes with mutationLimiter"
```

---

### Task 4: Fix query param validation gaps

**Files:**
- Modify: `server/src/features/admin/controller.ts`
- Test: `server/tests/admin-controller.test.ts` (extend existing)

**Interfaces:**
- Consumes: zod schemas already defined in controller
- Produces: `search` param validated as string; `read` param uses `parsed.data.read`

- [ ] **Step 1: Write failing tests**

```typescript
// GET /admin/users?search[]=foo  → 400 (array not string)
// GET /admin/users?search[foo]=bar → 400 (object not string)
// GET /admin/notifications?read=invalid → 400 (already works, confirm)
// GET /admin/notifications?read=read → uses parsed value, not raw query
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && npm test -- admin-controller`
Expected: FAIL for search array/object cases

- [ ] **Step 3: Fix controller**

Add `search` to `listQuerySchema`:

```typescript
const listQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
  search: z.string().max(200).optional(),
});
```

In `listUsersHandler`, use `parsed.data.search` instead of `req.query.search as string`.

In `listNotificationsHandler`, use `parsed.data.read` instead of `req.query.read as ...`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server && npm test -- admin-controller`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/src/features/admin/controller.ts server/tests/admin-controller.test.ts
git commit -m "fix: zod-validate search param, use parsed read param in admin controller"
```

---

### Task 5: Add audit logging for admin actions

**Files:**
- Create: `server/src/features/admin/audit.ts`
- Modify: `server/src/features/admin/controller.ts`
- Test: `server/tests/admin-audit.test.ts`

**Interfaces:**
- Produces: `logAdminAction(actorId, action, targetId, detail?)` — writes to `console.info` structured JSON (no new DB table; keeps scope tight)

- [ ] **Step 1: Write failing test**

```typescript
// Mock console.info, call updateUserRoleHandler with valid ADMIN
// Expect: console.info called with JSON containing
//   { actorId, action: "user.role_change", targetId, detail: { from, to } }
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && npm test -- admin-audit`
Expected: FAIL (no audit call)

- [ ] **Step 3: Implement audit helper**

```typescript
// server/src/features/admin/audit.ts
export function logAdminAction(
  actorId: string,
  action: string,
  targetId: string,
  detail?: Record<string, unknown>,
) {
  console.info(JSON.stringify({
    type: "admin_action",
    actorId,
    action,
    targetId,
    detail,
    at: new Date().toISOString(),
  }));
}
```

- [ ] **Step 4: Wire into controller handlers**

Call `logAdminAction` in:
- `updateUserRoleHandler` → `action: "user.role_change"`, detail: `{ from, to }`
- `deleteFriendshipHandler` → `action: "friendship.delete"`
- `deleteExpenseHandler` → `action: "expense.delete"`
- `deleteSettlementHandler` → `action: "settlement.delete"`
- `revokeInvitationHandler` → `action: "invitation.revoke"`

- [ ] **Step 5: Run test to verify it passes**

Run: `cd server && npm test -- admin-audit`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add server/src/features/admin/audit.ts server/src/features/admin/controller.ts server/tests/admin-audit.test.ts
git commit -m "feat: structured audit logging for admin destructive actions"
```

---

## Phase 2 — Client Quality (Tasks 6–8)

### Task 6: Fix client error handling on admin mutations

**Files:**
- Modify: `client/src/pages/admin/Users.tsx`
- Modify: `client/src/pages/admin/Friendships.tsx`
- Modify: `client/src/pages/admin/Expenses.tsx`
- Modify: `client/src/pages/admin/Settlements.tsx`
- Modify: `client/src/pages/admin/Invitations.tsx`

**Interfaces:**
- Consumes: `useToast` from `components/Toast.tsx`
- Produces: all mutation errors surface via toast, not silent catch

- [ ] **Step 1: Audit each page's catch blocks**

Currently `handleDelete`/`handleSaveRole` have `catch { /* silent */ }`. Each must call `showToast("error", message)`.

- [ ] **Step 2: Add toast to each catch block**

```typescript
const { showToast } = useToast();
// ...
} catch (err) {
  showToast("error", err instanceof Error ? err.message : "Action failed");
}
```

- [ ] **Step 3: Verify no silent catches remain**

Run: `grep -n "catch {" client/src/pages/admin/*.tsx`
Expected: no empty catch blocks

- [ ] **Step 4: Run check**

Run: `npm run check:fast`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/admin/
git commit -m "fix: surface admin mutation errors via toast instead of silent catch"
```

---

### Task 7: Add pagination "Load more" to admin list pages

**Files:**
- Modify: `client/src/pages/admin/Users.tsx`
- Modify: `client/src/pages/admin/Friendships.tsx`
- Modify: `client/src/pages/admin/Expenses.tsx`
- Modify: `client/src/pages/admin/Settlements.tsx`
- Modify: `client/src/pages/admin/Invitations.tsx`
- Modify: `client/src/pages/admin/Notifications.tsx`

**Interfaces:**
- Consumes: `nextCursor` from API responses (already returned)
- Produces: "Load more" button appends next page; button hides when `nextCursor` is null

- [ ] **Step 1: Add cursor state to each page**

```typescript
const [nextCursor, setNextCursor] = useState<string | null>(null);
const [loadingMore, setLoadingMore] = useState(false);
```

Store `res.nextCursor` after initial load.

- [ ] **Step 2: Add loadMore handler**

```typescript
const loadMore = async () => {
  if (!nextCursor || loadingMore) return;
  setLoadingMore(true);
  try {
    const res = await api.adminGetUsers(nextCursor, 50);
    setItems(prev => [...prev, ...res.users]);
    setNextCursor(res.nextCursor);
  } finally {
    setLoadingMore(false);
  }
};
```

- [ ] **Step 3: Render button below table**

```tsx
{nextCursor && (
  <div className="mt-4 flex justify-center">
    <button onClick={loadMore} disabled={loadingMore}
      className="rounded-xl border border-[#d9d9d1] bg-white px-6 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50">
      {loadingMore ? "Loading…" : "Load more"}
    </button>
  </div>
)}
```

- [ ] **Step 4: Run check**

Run: `npm run check:fast`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/admin/
git commit -m "feat: cursor-based load-more pagination on admin list pages"
```

---

### Task 8: Accessibility pass on admin pages

**Files:**
- Modify: all `client/src/pages/admin/*.tsx`
- Modify: `client/src/components/admin/AdminTable.tsx`

**Interfaces:**
- Produces: every table has `aria-label`; every icon button has `aria-label`; focus trap in modals

- [ ] **Step 1: Add `aria-label` to each table**

In `AdminTable`, accept and forward `aria-label`:

```tsx
export function AdminTable({ children, minWidth, label }: Props) {
  return (
    <div className="...">
      <div className="overflow-x-auto">
        <table className="..." style={{ minWidth }} aria-label={label}>
```

Pass `label="Users list"` etc. from each page.

- [ ] **Step 2: Verify all icon-only buttons have aria-label**

Run: `grep -rn "button" client/src/pages/admin/ | grep -v "aria-label" | grep -v ">"`
Review each hit; add `aria-label` where button text is not descriptive.

- [ ] **Step 3: Add focus trap to AdminConfirm modal**

On open, focus the Cancel button; Tab cycles within modal; Escape closes.

- [ ] **Step 4: Run check**

Run: `npm run check:fast`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/admin/ client/src/components/admin/
git commit -m "a11y: table labels, button aria-labels, modal focus trap"
```

---

## Phase 3 — Verification (Tasks 9–11)

### Task 9: Server test suite green

- [ ] **Step 1: Run full server test suite**

Run: `cd server && npm test`
Expected: all tests PASS, 0 failures

- [ ] **Step 2: Fix any failures**

- [ ] **Step 3: Commit fixes if any**

---

### Task 10: Client type check + lint

- [ ] **Step 1: Run check:fast**

Run: `npm run check:fast`
Expected: PASS (tsc + oxlint, 0 errors)

- [ ] **Step 2: Run check:build**

Run: `npm run check:build`
Expected: PASS

- [ ] **Step 3: Fix any failures**

---

### Task 11: API smoke test end-to-end

- [ ] **Step 1: Run API smoke test**

Run: `npm run test:api`
Expected: all smoke tests PASS (auth, friendships, expenses, custom splits, settlements, SSE, invitations)

- [ ] **Step 2: Manually verify admin flow in browser**

1. Start server + client
2. Log in as admin
3. Visit each of the 7 admin tabs — no console errors, no blank pages
4. Delete a test expense — confirm modal appears, toast on success
5. Change a user's role — confirm modal, toast
6. Revoke an invitation — confirm modal, toast
7. Check mobile viewport (360px) — sidebar collapses to hamburger, tables scroll horizontally

- [ ] **Step 3: Fix any issues found**

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "chore: admin security hardening + quality pass complete"
```

---

## Security Checklist (from security-and-hardening skill)

- [ ] Auth rate limiter active (10/15min) on signup + login
- [ ] Admin mutation routes rate-limited (30/15min)
- [ ] `requireAdmin` does DB lookup, never trusts JWT role
- [ ] All query params zod-validated at controller boundary
- [ ] Audit log for every admin destructive action
- [ ] No raw Prisma/DB errors in responses (errorHandler covers)
- [ ] Security headers present (CSP, X-Frame-Options, etc. — already in index.ts)
- [ ] Cache-Control: no-store on all responses (already set)
- [ ] No secrets in code (JWT_SECRET from env)
- [ ] Generic error messages on signup (already done)
- [ ] Settlement authz: only `addedById` can edit/delete (already done)
