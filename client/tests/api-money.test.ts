import test from "node:test";
import assert from "node:assert/strict";

// Mock window before importing api.ts (module load evaluates PUBLIC_ORIGIN
// which references window.location.origin).
globalThis.window = { location: { origin: "http://localhost:5173" } } as any;
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
} as any;

import {
  parseRupeesToPaise,
  formatPaise,
  MAX_AMOUNT_PAISE,
} from "../src/api.js";

test("parseRupeesToPaise: valid amounts convert to integer paise", () => {
  assert.equal(parseRupeesToPaise("100.00"), 10_000);
  assert.equal(parseRupeesToPaise("100.50"), 10_050);
  assert.equal(parseRupeesToPaise("0.99"), 99);
  assert.equal(parseRupeesToPaise("1234.5"), 123_450);
});

test("parseRupeesToPaise: allowZero permits ₹0", () => {
  assert.equal(parseRupeesToPaise("0", true), 0);
  assert.equal(parseRupeesToPaise("0", false), null);
});

test("parseRupeesToPaise: rejects invalid input", () => {
  assert.equal(parseRupeesToPaise(""), null);
  assert.equal(parseRupeesToPaise("abc"), null);
  assert.equal(parseRupeesToPaise("100.555"), null); // 3 decimal places
  assert.equal(parseRupeesToPaise("100.-5"), null);
  assert.equal(parseRupeesToPaise("-100"), null);
});

test("parseRupeesToPaise: rejects overflow beyond PostgreSQL Int max", () => {
  assert.equal(parseRupeesToPaise("21474836.48"), null); // > MAX_AMOUNT_PAISE
});

test("formatPaise: formats integer paise as ₹ string", () => {
  assert.equal(formatPaise(10_000), "₹100.00");
  assert.equal(formatPaise(99), "₹0.99");
  assert.equal(formatPaise(0), "₹0.00");
  assert.equal(formatPaise(1_00_000), "₹1,000.00"); // Indian thousands grouping
});

test("MAX_AMOUNT_PAISE matches server", () => {
  assert.equal(MAX_AMOUNT_PAISE, 2_147_483_647);
});
