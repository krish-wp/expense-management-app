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

  const { friendship } = await api("/friendships", {
    method: "POST",
    token: alice.token,
    body: { email: bob.user.email },
  });

  await api(`/friendships/${friendship.id}`, {
    method: "PATCH",
    token: bob.token,
    body: { action: "accept" },
  });

  const unauthorizedStream = await fetch(`${baseUrl}/events`, {
    headers: { Authorization: "Bearer invalid" },
  });
  assert.equal(unauthorizedStream.status, 401);

  const streamResponse = await fetch(
    `${baseUrl}/events?friendshipId=${encodeURIComponent(friendship.id)}`,
    { headers: { Authorization: `Bearer ${bob.token}` } },
  );
  assert.equal(streamResponse.status, 200);
  assert.match(streamResponse.headers.get("content-type") ?? "", /text\/event-stream/);
  const streamReader = streamResponse.body.getReader();
  const updateReceived = waitForFriendshipUpdate(streamReader);

  await api("/expenses", {
    method: "POST",
    token: alice.token,
    body: {
      friendshipId: friendship.id,
      title: "Dinner",
      amountPaise: 10_000,
      paidById: alice.user.id,
      splitMode: "EQUAL",
    },
  });
  await updateReceived;

  const beforeSettlement = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(beforeSettlement.netPaise, 5_000);

  const settlementUpdateReceived = waitForFriendshipUpdate(streamReader);
  const partialSettlement = await api("/settlements", {
    method: "POST",
    token: bob.token,
    body: {
      friendshipId: friendship.id,
      fromUserId: bob.user.id,
      toUserId: alice.user.id,
      amountPaise: 2_000,
    },
  });
  await settlementUpdateReceived;
  await streamReader.cancel();

  const afterSettlement = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(afterSettlement.netPaise, 3_000);

  const tooLarge = await fetch(`${baseUrl}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${alice.token}`,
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
    token: alice.token,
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

  const afterCustom = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(afterCustom.netPaise, 6_000);

  // CUSTOM without a share is rejected; a share above the total too.
  const customNoShare = await fetch(`${baseUrl}/expenses`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${alice.token}`,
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
      Authorization: `Bearer ${alice.token}`,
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
    token: alice.token,
    body: { splitMode: "EQUAL" },
  });
  const customAfterUpdate = await api(
    `/expenses/${customExpense.expense.id}`,
    { token: alice.token },
  );
  assert.equal(customAfterUpdate.expense.splitMode, "EQUAL");
  assert.equal(customAfterUpdate.expense.otherSharePaise, null);
  // EQUAL on ₹100 gives the friend 5_000 (vs 3_000 custom) → net 8_000.
  const afterEqualUpdate = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(afterEqualUpdate.netPaise, 8_000);

  // --- Settle full archives active rows, keeps activity history ---
  const settleResult = await api(`/settlements/${friendship.id}/settle-full`, {
    method: "POST",
    token: alice.token,
  });
  assert.equal(settleResult.netPaise, 0);

  const afterSettle = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(afterSettle.netPaise, 0);

  const remainingExpenses = await api(`/expenses?friendshipId=${friendship.id}`, {
    token: alice.token,
  });
  assert.equal(remainingExpenses.expenses.length, 0);

  const activeSettlements = await api(`/settlements?friendshipId=${friendship.id}`, {
    token: alice.token,
  });
  assert.equal(activeSettlements.settlements.length, 0);

  const activity = await api(`/activity/${friendship.id}`, {
    token: alice.token,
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
  assert.equal(fullSettlement.settlement.fromUser.id, bob.user.id);
  assert.equal(fullSettlement.settlement.toUser.id, alice.user.id);

  // Cleared rows stay immutable: old settlement cannot be edited again.
  const editCleared = await fetch(
    `${baseUrl}/settlements/${partialSettlement.settlement.id}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${bob.token}`,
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
    { headers: { Authorization: `Bearer ${carol.token}` } },
  );
  assert.equal(nonParticipantStream.status, 404);

  const { invitation: daveInvite } = await api("/invitations", {
    method: "POST",
    token: dave.token,
  });
  const inviteAccept = await api(
    `/invitations/${daveInvite.token}/accept`,
    { method: "POST", token: carol.token },
  );
  assert.equal(inviteAccept.inviterId, dave.user.id);
  assert.equal(inviteAccept.recipientId, carol.user.id);

  const dupRequest = await fetch(`${baseUrl}/friendships`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${carol.token}`,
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
    token: eve.token,
    body: { email: frank.user.email },
  });
  await api(`/friendships/${eveRequest.friendship.id}`, {
    method: "PATCH",
    token: frank.token,
    body: { action: "reject" },
  });

  const { invitation: eveInvite } = await api("/invitations", {
    method: "POST",
    token: eve.token,
  });
  const reopenAccept = await fetch(
    `${baseUrl}/invitations/${eveInvite.token}/accept`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${frank.token}` },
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
