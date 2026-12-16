import test from "node:test";
import assert from "node:assert/strict";
import { isValidUpiId, parseUpiId } from "../src/shared/upi.js";
import {
  computeNet,
  computePendingTotals,
  type ExpenseRow,
  type SettlementRow,
} from "../src/features/balances/service.js";

const ME = "user-me";
const OTHER = "user-other";

function expense(overrides: Partial<ExpenseRow> = {}): ExpenseRow {
  return {
    amountPaise: 10_000,
    paidById: ME,
    splitMode: "EQUAL",
    otherSharePaise: null,
    ...overrides,
  };
}

function settlement(overrides: Partial<SettlementRow> = {}): SettlementRow {
  return {
    amountPaise: 2_000,
    payerId: OTHER,
    payeeId: ME,
    status: "CONFIRMED",
    ...overrides,
  };
}

test("UPI ID validation accepts common handles and rejects malformed values", () => {
  assert.equal(isValidUpiId("alice@okaxis"), true);
  assert.equal(isValidUpiId("9876543210@okicici"), true);
  assert.equal(isValidUpiId("a.b-c_d@paytm"), true);
  assert.equal(isValidUpiId("not-a-upi"), false);
  assert.equal(isValidUpiId("a@b"), false);
  assert.equal(isValidUpiId("alice@ok1"), false);
  assert.equal(isValidUpiId("alice @okaxis"), false);
  assert.equal(isValidUpiId(""), false);
});

test("parseUpiId trims, clears null/blank, and maps invalid input to an error", () => {
  assert.deepEqual(parseUpiId("  alice@okaxis  "), {
    ok: true,
    upiId: "alice@okaxis",
  });
  assert.deepEqual(parseUpiId(null), { ok: true, upiId: null });
  assert.deepEqual(parseUpiId("   "), { ok: true, upiId: null });
  const invalid = parseUpiId("not-a-upi");
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.match(invalid.error, /valid UPI ID/i);
});

test("computeNet handles NONE, EQUAL remainder, and CUSTOM splits", () => {
  assert.equal(computeNet(ME, OTHER, [expense({ splitMode: "NONE" })], []), 10_000);
  assert.equal(
    computeNet(
      ME,
      OTHER,
      [expense({ splitMode: "NONE", paidById: OTHER })],
      [],
    ),
    -10_000,
  );

  // EQUAL odd total: payer absorbs the extra paise (5_001 / 5_000).
  assert.equal(
    computeNet(ME, OTHER, [expense({ amountPaise: 10_001 })], []),
    5_000,
  );
  assert.equal(
    computeNet(
      ME,
      OTHER,
      [expense({ amountPaise: 10_001, paidById: OTHER })],
      [],
    ),
    -5_000,
  );

  // CUSTOM: otherSharePaise is the non-payer's share.
  assert.equal(
    computeNet(
      ME,
      OTHER,
      [expense({ splitMode: "CUSTOM", otherSharePaise: 3_000 })],
      [],
    ),
    3_000,
  );
  assert.equal(
    computeNet(
      ME,
      OTHER,
      [
        expense({
          splitMode: "CUSTOM",
          otherSharePaise: 3_000,
          paidById: OTHER,
        }),
      ],
      [],
    ),
    -3_000,
  );
});

test("computeNet counts only CONFIRMED settlements in the correct direction", () => {
  const rows: SettlementRow[] = [
    settlement({ amountPaise: 2_000, status: "CONFIRMED" }),
    settlement({ amountPaise: 4_000, status: "PENDING" }),
    settlement({ amountPaise: 1_000, status: "REJECTED" }),
  ];
  assert.equal(computeNet(ME, OTHER, [expense()], rows), 3_000);

  // Me paying the other direction increases my net (reduces what I owe).
  const reverse: SettlementRow[] = [
    settlement({ amountPaise: 2_000, payerId: ME, payeeId: OTHER }),
  ];
  assert.equal(computeNet(ME, OTHER, [expense({ paidById: OTHER })], reverse), -3_000);
});

test("computePendingTotals tracks both pending directions only", () => {
  const rows: SettlementRow[] = [
    settlement({ amountPaise: 4_000, payerId: ME, payeeId: OTHER, status: "PENDING" }),
    settlement({ amountPaise: 1_500, payerId: OTHER, payeeId: ME, status: "PENDING" }),
    settlement({ amountPaise: 9_000, payerId: OTHER, payeeId: ME, status: "CONFIRMED" }),
    settlement({ amountPaise: 8_000, payerId: OTHER, payeeId: ME, status: "REJECTED" }),
  ];
  assert.deepEqual(computePendingTotals(ME, OTHER, rows), {
    pendingToPayPaise: 4_000,
    pendingToGetPaise: 1_500,
  });
});
