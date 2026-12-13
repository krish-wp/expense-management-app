# Constraints

Quality floor for YUNO expense-sharing app. These are enforced minimums — never weaken them.

## Floor rules

- Zero `@ts-ignore` or `eslint-disable` suppressions
- Zero unimplemented stubs
- Zero assertions stripped out
- Zero thresholds edited down

## Numeric constraints

| Dimension | Threshold |
|-----------|-----------|
| LCP | ≤ 2500 ms |
| CLS | ≤ 0.1 |
| Accessibility criticals | 0 |
| Money as floats | 0 (integer paise only) |
| Motion without `prefers-reduced-motion` guard | 0 |

## Verification scripts

Run from repo root:

```bash
npm run check:fast   # tsc + lint (client)
npm run check:build  # vite build + server tsc
npm run check:task   # both
```

## Rules enforced by CI

- No new dependencies without discussion
- No group features (two-person sharing only)
- All money arithmetic via `shared/money.ts`
- Access control via `shared/friendshipAccess.ts`
- `addedById` tracked separately from `paidById`
