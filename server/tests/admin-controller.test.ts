import test from "node:test";
import assert from "node:assert/strict";
import {
  statsHandler,
  listUsersHandler,
  updateUserRoleHandler,
  listFriendshipsHandler,
  deleteFriendshipHandler,
  listExpensesHandler,
  deleteExpenseHandler,
  listSettlementsHandler,
  deleteSettlementHandler,
  listInvitationsHandler,
  revokeInvitationHandler,
  listNotificationsHandler,
} from "../src/features/admin/controller.js";

process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://expense:expense@localhost:5432/expense_test?schema=public";

function mockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
      return res;
    },
    get headers() {
      return headers;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    headersSent: false,
  } as unknown;
  return res as { statusCode: number; body: unknown; headers: Record<string, string>; headersSent: boolean };
}

function mockReq(query: Record<string, unknown> = {}, params: Record<string, string> = {}, body: unknown = {}, userId?: string) {
  return {
    query,
    params,
    body,
    headers: {},
    userId,
  } as unknown as Request;
}

test("statsHandler: returns 200 with stats", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await statsHandler(mockReq(), res, () => {});
  assert.equal(res.statusCode, 200);
  assert.ok((res.body as { totalUsers: number }).totalUsers !== undefined);
});

test("listUsersHandler: invalid limit returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ limit: "abc" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listUsersHandler: returns users with nextCursor", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ limit: "10" }), res, () => {});
  assert.equal(res.statusCode, 200);
  const body = res.body as { users: unknown[]; nextCursor: string | null };
  assert.ok(Array.isArray(body.users));
  assert.ok(body.nextCursor === null || typeof body.nextCursor === "string");
});

test("updateUserRoleHandler: invalid role returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await updateUserRoleHandler(mockReq({}, { id: "some-id" }, { role: "SUPER_ADMIN" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "role must be ADMIN or USER");
});

test("updateUserRoleHandler: missing userId returns 401", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await updateUserRoleHandler(mockReq({}, { id: "some-id" }, { role: "USER" }), res, undefined);
  assert.equal(res.statusCode, 401);
  assert.equal((res.body as { error: string }).error, "Unauthorized");
});

test("listFriendshipsHandler: invalid status returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listFriendshipsHandler(mockReq({ status: "INVALID" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("deleteFriendshipHandler: invalid id returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await deleteFriendshipHandler(mockReq({}, {}), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid friendship id");
});

test("listExpensesHandler: invalid cleared returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listExpensesHandler(mockReq({ cleared: "maybe" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("deleteExpenseHandler: invalid id returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await deleteExpenseHandler(mockReq({}, {}), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid expense id");
});

test("listSettlementsHandler: invalid status returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listSettlementsHandler(mockReq({ status: "UNKNOWN" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("deleteSettlementHandler: invalid id returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await deleteSettlementHandler(mockReq({}, {}), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid settlement id");
});

test("listInvitationsHandler: returns invitations", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listInvitationsHandler(mockReq(), res, () => {});
  assert.equal(res.statusCode, 200);
  const body = res.body as { invitations: unknown[]; nextCursor: string | null };
  assert.ok(Array.isArray(body.invitations));
});

test("revokeInvitationHandler: invalid id returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await revokeInvitationHandler(mockReq({}, {}), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid invitation id");
});

test("listUsersHandler: search array returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ search: ["foo"] }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listUsersHandler: search object returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ search: { foo: "bar" } }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listUsersHandler: search over 200 chars returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ search: "x".repeat(201) }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listUsersHandler: valid search string returns 200", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listUsersHandler(mockReq({ search: "krish" }), res, () => {});
  assert.equal(res.statusCode, 200);
  const body = res.body as { users: unknown[] };
  assert.ok(Array.isArray(body.users));
});

test("listNotificationsHandler: invalid read returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listNotificationsHandler(mockReq({ read: "maybe" }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listNotificationsHandler: read array returns 400", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listNotificationsHandler(mockReq({ read: ["read"] }), res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid query parameters");
});

test("listNotificationsHandler: parsed read value reaches service (read → 200)", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listNotificationsHandler(mockReq({ read: "read" }), res, () => {});
  assert.equal(res.statusCode, 200);
  const body = res.body as { notifications: unknown[] };
  assert.ok(Array.isArray(body.notifications));
});

test("listNotificationsHandler: parsed unread value reaches service (unread → 200)", async (t) => {
  t.after(async () => { /* no cleanup needed */ });
  const res = mockRes();
  await listNotificationsHandler(mockReq({ read: "unread" }), res, () => {});
  assert.equal(res.statusCode, 200);
  const body = res.body as { notifications: unknown[] };
  assert.ok(Array.isArray(body.notifications));
});
