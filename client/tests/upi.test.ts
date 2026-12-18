import test from "node:test";
import assert from "node:assert/strict";

// Mock window before importing upi.ts (which imports PUBLIC_ORIGIN from api.ts).
globalThis.window = { location: { origin: "http://localhost:5173" } } as any;

import { isValidUpiId, buildUpiUri, UPI_ID_REGEX } from "../src/upi.js";

test("UPI_ID_REGEX: accepts valid handles", () => {
  assert.equal(UPI_ID_REGEX.test("alice@okaxis"), true);
  assert.equal(UPI_ID_REGEX.test("9876543210@okicici"), true);
  assert.equal(UPI_ID_REGEX.test("a.b-c_d@paytm"), true);
  assert.equal(UPI_ID_REGEX.test("user.name@bank"), true);
});

test("UPI_ID_REGEX: rejects invalid handles", () => {
  assert.equal(UPI_ID_REGEX.test("not-a-upi"), false);
  assert.equal(UPI_ID_REGEX.test("a@b"), false); // domain too short
  assert.equal(UPI_ID_REGEX.test("alice@ok1"), false); // domain too short
  assert.equal(UPI_ID_REGEX.test("alice @okaxis"), false); // space
  assert.equal(UPI_ID_REGEX.test(""), false);
});

test("isValidUpiId: trims whitespace", () => {
  assert.equal(isValidUpiId("  alice@okaxis  "), true);
});

test("buildUpiUri: produces valid upi://pay URI", () => {
  const uri = buildUpiUri({
    upiId: "alice@okaxis",
    payeeName: "Alice Shop",
    amountPaise: 10_050,
    note: "Groceries",
  });

  assert.equal(uri.startsWith("upi://pay?"), true);
  assert.equal(uri.includes("pa=alice@okaxis"), true);
  assert.equal(uri.includes("am=100.50"), true);
  assert.equal(uri.includes("cu=INR"), true);
  assert.equal(uri.includes("mode=UPI"), true);
  assert.equal(uri.includes("pn="), true);
  // Amount format: 100.50
  assert.match(uri, /am=100\.50/);
});

test("buildUpiUri: amount without paise", () => {
  const uri = buildUpiUri({
    upiId: "bob@upi",
    payeeName: "Bob",
    amountPaise: 50_000,
  });
  assert.match(uri, /am=500\.00/);
});
