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

  const beforeSettlement = await api(`/balances/${friendship.id}`, { token: alice.token });
  assert.equal(beforeSettlement.netPaise, 5_000);

  await api("/settlements", {
    method: "POST",
    token: bob.token,
    body: {
      friendshipId: friendship.id,
      fromUserId: bob.user.id,
      toUserId: alice.user.id,
      amountPaise: 2_000,
    },
  });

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

  // --- Invite accept: canonical pair (no duplicate friendship) ---
  // Signups are cuid-ordered, so dave.id > carol.id. Dave invites, Carol
  // accepts: the row must be stored sorted, otherwise Carol's reverse
  // request below would miss it and create a second ACCEPTED friendship.
  const carol = await signup("Carol");
  const dave = await signup("Dave");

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
