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

  console.log("API smoke test passed");
} finally {
  server.kill();
  await once(server, "exit");
}
