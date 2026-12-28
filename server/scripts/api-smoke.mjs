import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const port = 3101;
const baseUrl = `http://localhost:${port}`;
const localDatabaseUrl = "postgresql://expense:expense@localhost:5432/expense?schema=public";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForApi() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      // The process has not started listening yet.
    }
    await sleep(250);
  }
  throw new Error("API did not become healthy within 20 seconds");
}

async function api(path, { method = "GET", token, body } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`${method} ${path} failed: ${response.status} ${data.error ?? ""}`);
  }
  return data;
}

async function waitForFriendshipUpdate(reader) {
  const decoder = new TextDecoder();
  let buffer = "";
  let timeout;
  try {
    await Promise.race([
      (async () => {
        while (!buffer.includes("event: friendship.updated")) {
          const { done, value } = await reader.read();
          if (done) throw new Error("Realtime event stream closed unexpectedly");
          buffer += decoder.decode(value, { stream: true });
        }
      })(),
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Timed out waiting for realtime update")),
          5_000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

let sequence = 0;
async function signup(label) {
  sequence += 1;
  const phone = `9${String(Date.now() + sequence).slice(-9)}`;
  return api("/auth/signup", {
    method: "POST",
    body: {
      name: `${label} Test`,
      email: `${label.toLowerCase()}-${Date.now()}-${sequence}@example.com`,
      phone,
      password: "secret123",
    },
  });
}

const testEnv = { ...process.env, DATABASE_URL: localDatabaseUrl };
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
  cwd: serverDir,
  env: testEnv,
  stdio: "inherit",
  shell: process.platform === "win32",
});

const server = spawn(process.execPath, [join(serverDir, "dist", "index.js")], {
  cwd: serverDir,
  env: { ...testEnv, PORT: String(port) },
  stdio: "inherit",
});

try {
  await waitForApi();

  const alice = await signup("Alice");
  const bob = await signup("Bob");

  // --- Auth regression: login must return a refresh token ---
  // /auth/login used to omit refreshToken, so the client stored `undefined`
  // (wiping its saved token) and every page refresh logged the user out.
  const login = await api("/auth/login", {
    method: "POST",
    body: { email: alice.user.email, password: "secret123" },
  });
  assert.ok(login.accessToken, "login must return an accessToken");
  assert.ok(login.refreshToken, "login must return a refreshToken");

  // A stored refresh token (as after a page reload) must exchange for a new
  // access token, and the rotation must yield a fresh refresh token.
  const refreshed = await api("/auth/refresh", {
    method: "POST",
    token: login.refreshToken,
  });
  assert.ok(refreshed.accessToken, "refresh must return a new accessToken");
  assert.ok(refreshed.refreshToken, "refresh must rotate the refreshToken");
  assert.notEqual(refreshed.refreshToken, login.refreshToken);

  // The rotated token must be immediately usable — this is the exact call the
  // client makes on page load (initAuth → /auth/me).
  const meAfterRefresh = await api("/auth/me", { token: refreshed.accessToken });
  assert.equal(meAfterRefresh.user.id, alice.user.id);

  const { friendship } = await api("/friendships", {
    method: "POST",
    token: alice.accessToken,
    body: { email: bob.user.email },
  });

  await api(`/friendships/${friendship.id}`, {
    method: "PATCH",
    token: bob.accessToken,
    body: { action: "accept" },
  });

  const invalidUpi = await fetch(`${baseUrl}/users/me/upi`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${alice.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ upiId: "not-a-upi" }),
  });
  assert.equal(invalidUpi.status, 400);

  const aliceUpi = await api("/users/me/upi", {
    method: "PATCH",
    token: alice.accessToken,
    body: { upiId: "alice@okaxis" },
  });
  assert.equal(aliceUpi.user.upiId, "alice@okaxis");
  const bobUpi = await api("/users/me/upi", {
    method: "PATCH",
    token: bob.accessToken,
    body: { upiId: "9876543210@okicici" },
  });
  assert.equal(bobUpi.user.upiId, "9876543210@okicici");
  const friendshipForBob = await api(`/friendships/${friendship.id}`, {
    token: bob.accessToken,
  });
  assert.equal(friendshipForBob.friendship.friend.upiId, "alice@okaxis");

  const unauthorizedStream = await fetch(`${baseUrl}/events`, {
    headers: { Authorization: "Bearer invalid" },
  });
  assert.equal(unauthorizedStream.status, 401);

  const streamResponse = await fetch(
    `${baseUrl}/events?friendshipId=${encodeURIComponent(friendship.id)}`,
    { headers: { Authorization: `Bearer ${bob.accessToken}` } },
  );
  assert.equal(streamResponse.status, 200);
  assert.match(streamResponse.headers.get("content-type") ?? "", /text\/event-stream/);
  const streamReader = streamResponse.body.getReader();
  const updateReceived = waitForFriendshipUpdate(streamReader);

  await api("/expenses", {
    method: "POST",
    token: alice.accessToken,
    body: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
      paidById: alice.user.id,
      splitMode: "EQUAL",
    },
  });
  await updateReceived;

  const beforeSettlement = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(beforeSettlement.netPaise, 5_000);

  const settlementUpdateReceived = waitForFriendshipUpdate(streamReader);
  const pendingSettlement = await api("/settlements", {
    method: "POST",
    token: bob.accessToken,
    body: {
      payerId: bob.user.id,
      payeeId: alice.user.id,
      amountPaise: 2_000,
      method: "UPI",
      upiRefId: "UTR-123",
      note: "Dinner part",
    },
  });
  await settlementUpdateReceived;
  assert.equal(pendingSettlement.settlement.status, "PENDING");
  assert.equal(pendingSettlement.settlement.confirmedAt, null);
  assert.equal(pendingSettlement.settlement.payer.id, bob.user.id);
  assert.equal(pendingSettlement.settlement.payee.id, alice.user.id);
  assert.equal(pendingSettlement.settlement.method, "UPI");

  const pendingForAlice = await api(`/balances/${friendship.id}`, {
    token: alice.accessToken,
  });
  assert.equal(pendingForAlice.netPaise, 5_000);
  assert.equal(pendingForAlice.pendingToGetPaise, 2_000);
  assert.equal(pendingForAlice.pendingToPayPaise, 0);
  const pendingForBob = await api(`/balances/${friendship.id}`, {
    token: bob.accessToken,
  });
  assert.equal(pendingForBob.pendingToPayPaise, 2_000);

  const pendingActivity = await api(`/activity/${friendship.id}`, {
    token: alice.accessToken,
  });
  assert.equal(
    pendingActivity.activity.filter((item) => item.kind === "settlement").length,
    0,
  );

  const payerConfirm = await fetch(
    `${baseUrl}/settlements/${pendingSettlement.settlement.id}/confirm`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${bob.accessToken}` },
    },
  );
  assert.equal(payerConfirm.status, 403);

  const confirmUpdateReceived = waitForFriendshipUpdate(streamReader);
  const partialSettlement = await api(
    `/settlements/${pendingSettlement.settlement.id}/confirm`,
    { method: "PATCH", token: alice.accessToken },
  );
  await confirmUpdateReceived;
  await streamReader.cancel();
  assert.equal(partialSettlement.settlement.status, "CONFIRMED");
  assert.ok(partialSettlement.settlement.confirmedAt);

  const reconfirm = await fetch(
    `${baseUrl}/settlements/${partialSettlement.settlement.id}/confirm`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${alice.accessToken}` },
    },
  );
  assert.equal(reconfirm.status, 409);

  const afterSettlement = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(afterSettlement.netPaise, 3_000);
  assert.equal(afterSettlement.pendingToGetPaise, 0);

  const tooLarge = await fetch(`${baseUrl}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${alice.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      friendshipId: friendship.id,
      title: "Too large",
      amountPaise: 2_147_483_648,
      paidById: alice.user.id,
      splitMode: "EQUAL",
    }),
  });
  assert.equal(tooLarge.status, 400);

  // --- Custom (unequal) split ---
  // Alice paid ₹100, Bob's share ₹30 → Bob owes 3_000 on top of the
  // 3_000 already outstanding (EQUAL + settlement above) → net 6_000.
  const customExpense = await api("/expenses", {
    method: "POST",
    token: alice.accessToken,
    body: {
      friendshipId: friendship.id,
      title: "Cab",
      amountPaise: 10_000,
      paidById: alice.user.id,
      splitMode: "CUSTOM",
      otherSharePaise: 3_000,
    },
  });
  assert.equal(customExpense.expense.otherSharePaise, 3_000);

  const afterCustom = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(afterCustom.netPaise, 6_000);

  // CUSTOM without a share is rejected; a share above the total too.
  const customNoShare = await fetch(`${baseUrl}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${alice.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      friendshipId: friendship.id,
      title: "No share",
      amountPaise: 1_000,
      paidById: alice.user.id,
      splitMode: "CUSTOM",
    }),
  });
  assert.equal(customNoShare.status, 400);

  const customTooLarge = await fetch(`${baseUrl}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${alice.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      friendshipId: friendship.id,
      title: "Share too large",
      amountPaise: 1_000,
      paidById: alice.user.id,
      splitMode: "CUSTOM",
      otherSharePaise: 2_000,
    }),
  });
  assert.equal(customTooLarge.status, 400);

  // Updating to EQUAL must clear the stored custom share.
  await api(`/expenses/${customExpense.expense.id}`, {
    method: "PATCH",
    token: alice.accessToken,
    body: { splitMode: "EQUAL" },
  });
  const customAfterUpdate = await api(
    `/expenses/${customExpense.expense.id}`,
    { token: alice.accessToken },
  );
  assert.equal(customAfterUpdate.expense.splitMode, "EQUAL");
  assert.equal(customAfterUpdate.expense.otherSharePaise, null);
  // EQUAL on ₹100 gives the friend 5_000 (vs 3_000 custom) → net 8_000.
  const afterEqualUpdate = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(afterEqualUpdate.netPaise, 8_000);

  // A pending claim must not change the balance before confirmation.
  const pendingBeforeClear = await api("/settlements", {
    method: "POST",
    token: bob.accessToken,
    body: {
      payerId: bob.user.id,
      payeeId: alice.user.id,
      amountPaise: 500,
      method: "CASH",
    },
  });
  assert.equal(pendingBeforeClear.settlement.status, "PENDING");
  const beforeSettle = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(beforeSettle.netPaise, 8_000);
  assert.equal(beforeSettle.pendingToGetPaise, 500);

  // --- Settle full archives active rows, rejects pending claims, keeps history ---
  const settleResult = await api(`/settlements/${friendship.id}/settle-full`, {
    method: "POST",
    token: alice.accessToken,
  });
  assert.equal(settleResult.netPaise, 0);

  const afterSettle = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(afterSettle.netPaise, 0);
  assert.equal(afterSettle.pendingToGetPaise, 0);
  assert.equal(afterSettle.pendingToPayPaise, 0);

  const remainingExpenses = await api(`/expenses?friendshipId=${friendship.id}`, {
    token: alice.accessToken,
  });
  assert.equal(remainingExpenses.expenses.length, 0);

  const activeSettlements = await api(`/settlements?friendshipId=${friendship.id}`, {
    token: alice.accessToken,
  });
  assert.equal(
    activeSettlements.settlements.filter((s) => s.status !== "REJECTED").length,
    0,
  );
  const rejectedPending = activeSettlements.settlements.find(
    (s) => s.id === pendingBeforeClear.settlement.id,
  );
  assert.ok(rejectedPending);
  assert.equal(rejectedPending.status, "REJECTED");

  const activity = await api(`/activity/${friendship.id}`, {
    token: alice.accessToken,
  });
  assert.equal(activity.activity.length, 4);
  assert.equal(
    activity.activity.filter((item) => item.kind === "expense").length,
    2,
  );
  const historySettlements = activity.activity.filter(
    (item) => item.kind === "settlement",
  );
  assert.equal(historySettlements.length, 2);
  const fullSettlement = historySettlements.find(
    (item) => item.settlement.amountPaise === 8_000,
  );
  assert.ok(fullSettlement);
  assert.equal(fullSettlement.settlement.status, "CONFIRMED");
  assert.equal(fullSettlement.settlement.payer.id, bob.user.id);
  assert.equal(fullSettlement.settlement.payee.id, alice.user.id);
  assert.equal(fullSettlement.settlement.method, "OTHER");

  await api("/expenses", {
    method: "POST",
    token: alice.accessToken,
    body: {
      friendshipId: friendship.id,
      title: "Rejection flow",
      amountPaise: 1_000,
      paidById: alice.user.id,
      splitMode: "NONE",
    },
  });
  const beforeReject = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(beforeReject.netPaise, 1_000);

  // Reject flow: payee rejects a payee-claimed-at-first pending settlement.
  const rejectable = await api("/settlements", {
    method: "POST",
    token: bob.accessToken,
    body: {
      payerId: bob.user.id,
      payeeId: alice.user.id,
      amountPaise: 1_000,
      method: "UPI",
    },
  });
  const rejectByPayer = await fetch(
    `${baseUrl}/settlements/${rejectable.settlement.id}/reject`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${bob.accessToken}` },
    },
  );
  assert.equal(rejectByPayer.status, 403);
  const rejected = await api(
    `/settlements/${rejectable.settlement.id}/reject`,
    { method: "PATCH", token: alice.accessToken },
  );
  assert.equal(rejected.settlement.status, "REJECTED");
  assert.equal(rejected.settlement.confirmedAt, null);
  const rejectAgain = await fetch(
    `${baseUrl}/settlements/${rejectable.settlement.id}/reject`,
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${alice.accessToken}` },
    },
  );
  assert.equal(rejectAgain.status, 409);
  const afterReject = await api(`/balances/${friendship.id}`, { token: alice.accessToken });
  assert.equal(afterReject.netPaise, 1_000);
  assert.equal(afterReject.pendingToGetPaise, 0);
  assert.equal(afterReject.pendingToPayPaise, 0);

  // Cleared rows stay immutable: old settlement cannot be edited again.
  const editCleared = await fetch(
    `${baseUrl}/settlements/${partialSettlement.settlement.id}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${bob.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amountPaise: 2_500 }),
    },
  );
  assert.equal(editCleared.status, 404);


  // --- Invite accept: canonical pair (no duplicate friendship) ---
  // Signups are cuid-ordered, so dave.id > carol.id. Dave invites, Carol
  // accepts: the row must be stored sorted, otherwise Carol's reverse
  // request below would miss it and create a second ACCEPTED friendship.
  const carol = await signup("Carol");
  const dave = await signup("Dave");
  const nonParticipantStream = await fetch(
    `${baseUrl}/events?friendshipId=${encodeURIComponent(friendship.id)}`,
    { headers: { Authorization: `Bearer ${carol.accessToken}` } },
  );
  assert.equal(nonParticipantStream.status, 404);

  const { invitation: daveInvite } = await api("/invitations", {
    method: "POST",
    token: dave.accessToken,
  });
  const inviteAccept = await api(
    `/invitations/${daveInvite.token}/accept`,
    { method: "POST", token: carol.accessToken },
  );
  assert.equal(inviteAccept.inviterId, dave.user.id);
  assert.equal(inviteAccept.recipientId, carol.user.id);

  const dupRequest = await fetch(`${baseUrl}/friendships`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${carol.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: dave.user.email }),
  });
  const dupData = await dupRequest.json();
  assert.equal(dupRequest.status, 409);
  assert.equal(dupData.error, "Already connected");

  // --- Invite accept re-opens a REJECTED friendship (no raw P2002 409) ---
  const eve = await signup("Eve");
  const frank = await signup("Frank");
  const eveRequest = await api("/friendships", {
    method: "POST",
    token: eve.accessToken,
    body: { email: frank.user.email },
  });
  await api(`/friendships/${eveRequest.friendship.id}`, {
    method: "PATCH",
    token: frank.accessToken,
    body: { action: "reject" },
  });

  const { invitation: eveInvite } = await api("/invitations", {
    method: "POST",
    token: eve.accessToken,
  });
  const reopenAccept = await fetch(
    `${baseUrl}/invitations/${eveInvite.token}/accept`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${frank.accessToken}` },
    },
  );
  assert.equal(reopenAccept.status, 200);
  const reopenData = await reopenAccept.json();
  assert.equal(reopenData.inviterId, eve.user.id);
  assert.equal(reopenData.recipientId, frank.user.id);

  console.log("API smoke test passed");
} finally {
  server.kill();
  await once(server, "exit");
}
