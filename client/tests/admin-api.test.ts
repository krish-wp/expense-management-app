import test from "node:test";
import assert from "node:assert/strict";

// Mock window before importing api.ts.
globalThis.window = { location: { origin: "http://localhost:5173" } } as any;
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
} as any;

import {
  parseRupeesToPaise,
  formatPaise,
  type AdminStats,
  type AdminUser,
  type AdminExpense,
} from "../src/api.js";

test("parseRupeesToPaise: admin usage — valid amounts", () => {
  assert.equal(parseRupeesToPaise("100.00"), 10_000);
  assert.equal(parseRupeesToPaise("1000000.50"), 100000050);
  assert.equal(parseRupeesToPaise("0", true), 0);
});

test("parseRupeesToPaise: rejects invalid input", () => {
  assert.equal(parseRupeesToPaise(""), null);
  assert.equal(parseRupeesToPaise("abc"), null);
  assert.equal(parseRupeesToPaise("100.555"), null);
  assert.equal(parseRupeesToPaise("21474836.48"), null);
});

test("formatPaise: formats admin money amounts", () => {
  assert.equal(formatPaise(10_000), "₹100.00");
  assert.equal(formatPaise(10000050), "₹1,00,000.50");
  assert.equal(formatPaise(0), "₹0.00");
});

test("AdminStats type: all required fields present", () => {
  const stats: AdminStats = {
    totalUsers: 5,
    totalFriendships: 3,
    friendshipsByStatus: [
      { status: "ACCEPTED", count: 2 },
      { status: "PENDING", count: 1 },
    ],
    totalExpenses: 10,
    activeExpenses: 8,
    clearedExpenses: 2,
    totalSettlements: 5,
    settledSettlements: 3,
    pendingSettlements: 1,
    rejectedSettlements: 1,
    totalInvitations: 2,
    activeInvitations: 1,
    expiredInvitations: 0,
    revokedInvitations: 1,
    totalNotifications: 4,
    unreadNotifications: 2,
  };
  assert.equal(stats.totalUsers, 5);
  assert.equal(stats.totalExpenses, 10);
  assert.equal(stats.activeExpenses, 8);
});

test("AdminUser type: no passwordHash field", () => {
  const user: AdminUser = {
    id: "user-1",
    email: "admin@example.com",
    name: "Admin User",
    phone: "9000000001",
    role: "ADMIN",
    upiId: "admin@upi",
    createdAt: "2026-12-18T00:00:00Z",
  };
  assert.equal(user.role, "ADMIN");
  assert.equal((user as { passwordHash?: string }).passwordHash, undefined);
});

test("AdminExpense type: money stored as integer paise", () => {
  const expense: AdminExpense = {
    id: "exp-1",
    friendshipId: "friendship-1",
    title: "Dinner",
    amountPaise: 5000,
    paidById: "user-1",
    paidByName: "User One",
    addedById: "user-1",
    addedByName: "User One",
    splitMode: "EQUAL",
    otherSharePaise: 2500,
    clearedAt: null,
    createdAt: "2026-12-18T00:00:00Z",
  };
  assert.equal(expense.amountPaise, 5000);
  assert.equal(expense.otherSharePaise, 2500);
  assert.equal(formatPaise(expense.amountPaise), "₹50.00");
});
