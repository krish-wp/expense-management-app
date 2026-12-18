import test from "node:test";
import assert from "node:assert/strict";
import {
  splitEqual,
  splitCustom,
  isValidCustomSplit,
  MAX_AMOUNT_PAISE,
} from "../src/shared/money.js";

test("splitEqual: even amount splits evenly", () => {
  const r = splitEqual(10_000);
  assert.equal(r.payerShare, 5_000);
  assert.equal(r.otherShare, 5_000);
  assert.equal(r.payerShare + r.otherShare, 10_000);
});

test("splitEqual: odd amount gives remainder to payer", () => {
  const r = splitEqual(10_001);
  assert.equal(r.payerShare, 5_001);
  assert.equal(r.otherShare, 5_000);
  assert.equal(r.payerShare + r.otherShare, 10_001);
});

test("splitEqual: zero amount", () => {
  const r = splitEqual(0);
  assert.equal(r.payerShare, 0);
  assert.equal(r.otherShare, 0);
});

test("splitCustom: payer absorbs remainder", () => {
  const r = splitCustom(10_000, 3_000);
  assert.equal(r.payerShare, 7_000);
  assert.equal(r.otherShare, 3_000);
  assert.equal(r.payerShare + r.otherShare, 10_000);
});

test("splitCustom: otherShare equals amount (payer pays nothing)", () => {
  const r = splitCustom(10_000, 10_000);
  assert.equal(r.payerShare, 0);
  assert.equal(r.otherShare, 10_000);
});

test("splitCustom: otherShare is zero (payer pays all)", () => {
  const r = splitCustom(10_000, 0);
  assert.equal(r.payerShare, 10_000);
  assert.equal(r.otherShare, 0);
});

test("isValidCustomSplit: accepts valid shares", () => {
  assert.equal(isValidCustomSplit(10_000, 0), true);
  assert.equal(isValidCustomSplit(10_000, 5_000), true);
  assert.equal(isValidCustomSplit(10_000, 10_000), true);
});

test("isValidCustomSplit: rejects out of range", () => {
  assert.equal(isValidCustomSplit(10_000, -1), false);
  assert.equal(isValidCustomSplit(10_000, 10_001), false);
});

test("isValidCustomSplit: rejects non-integers", () => {
  assert.equal(isValidCustomSplit(10_000, 5.5), false);
  assert.equal(isValidCustomSplit(10_000, NaN), false);
});

test("MAX_AMOUNT_PAISE is PostgreSQL Int max", () => {
  assert.equal(MAX_AMOUNT_PAISE, 2_147_483_647);
});
