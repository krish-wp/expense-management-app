import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

const API = "http://localhost:3001/api";

async function signupUser(page: any, stamp: string, suffix: string) {
  const email = `e2e${stamp}${suffix}@example.com`;
  const phone = `9${stamp.slice(-9)}`;
  const res = await page.request.post(`${API}/auth/signup`, {
    data: { email, phone, name: `E2E ${suffix}`, password: "secret123" },
  });
  expect(res.ok(), `signup ${suffix}`).toBeTruthy();
  const body = await res.json();
  return { email, phone, token: (body as { token?: string }).token, id: (body as { user?: { id?: string } }).user?.id };
}

async function setToken(page: any, token: string) {
  await page.evaluate((t) => localStorage.setItem("expense_token", t), token);
}

test.describe("Auth flow", () => {
  test("signup → login → logout", async ({ page }) => {
    const stamp = Date.now().toString();
    await page.goto("/signup");
    await page.fill('input[name="name"]', "Test User");
    await page.fill('input[name="email"]', `test${stamp}@example.com`);
    await page.fill('input[name="phone"]', `9${stamp.slice(-9)}`);
    await page.fill('input[name="password"]', "secret123");
    await page.click('button:has-text("Create account")');
    await expect(page).toHaveURL("/");

    await page.getByRole("button", { name: "Log out" }).click();
    await expect(page).toHaveURL("/login");
  });
});

test.describe("Friend flow", () => {
  test("invite → accept → connected", async ({ page }) => {
    const stamp = Date.now().toString();
    const alice = await signupUser(page, stamp, "a");
    const bob = await signupUser(page, stamp, "b");

    // Alice creates an invite link
    await setToken(page, alice.token!);
    await page.goto("/invite-friend");
    await page.click('button:has-text("Create New Link")');
    await page.waitForTimeout(500);
    await page.click('button:has-text("Create New Link")'); // confirm replacement

    // Extract invite token from the page
    const pageContent = await page.content();
    const tokenMatch = pageContent.match(/invite\/([a-zA-Z0-9_-]+)/);
    expect(tokenMatch).toBeTruthy();
    const token = tokenMatch![1];

    // Bob accepts the invite
    await page.evaluate(() => localStorage.removeItem("expense_token"));
    await page.goto(`/invite/${token}`);
    await page.click('button:has-text("Log in")');
    await page.fill('input[name="email"]', bob.email);
    await page.fill('input[name="password"]', "secret123");
    await page.click('button:has-text("Sign in")');
    await page.click('button:has-text("Connect")');
    await expect(page).toHaveURL("/");
  });
});

test.describe("Security: authorization boundaries", () => {
  test("non-participant cannot access another's friendship", async ({ page }) => {
    const stamp = Date.now().toString();
    const alice = await signupUser(page, stamp, "z1");
    const bob = await signupUser(page, stamp, "z2");
    const mallory = await signupUser(page, stamp, "z3");

    // Alice and Bob become friends
    await page.request.post(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${alice.token}` },
      data: { email: bob.email },
    });
    const bobRes = await page.request.get(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    const bobFriendships = await bobRes.json();
    const pending = (bobFriendships as { friendships?: any[] }).friendships?.find(
      (f: any) => f.status === "PENDING",
    );
    expect(pending).toBeTruthy();
    await page.request.patch(`${API}/friendships/${pending.id}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
      data: { action: "accept" },
    });

    // Get the accepted friendship id
    const aliceRes = await page.request.get(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const aliceFriendships = await aliceRes.json();
    const accepted = (aliceFriendships as { friendships?: any[] }).friendships?.find(
      (f: any) => f.status === "ACCEPTED",
    );
    expect(accepted).toBeTruthy();
    const friendshipId = accepted.id;

    // Mallory (non-participant) tries to access the friendship page → should fail
    await setToken(page, mallory.token!);
    const res = await page.request.get(`${API}/friendships/${friendshipId}`, {
      headers: { Authorization: `Bearer ${mallory.token}` },
    });
    expect(res.status()).toBe(403);

    // Mallory tries to list expenses for the friendship → should fail
    const expRes = await page.request.get(`${API}/expenses?friendshipId=${friendshipId}`, {
      headers: { Authorization: `Bearer ${mallory.token}` },
    });
    expect(expRes.status()).toBe(403);
  });

  test("non-creator cannot edit another's expense", async ({ page }) => {
    const stamp = Date.now().toString();
    const alice = await signupUser(page, stamp, "e1");
    const bob = await signupUser(page, stamp, "e2");

    // Create and accept friendship
    await page.request.post(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${alice.token}` },
      data: { email: bob.email },
    });
    const bobRes = await page.request.get(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    const bobFriendships = await bobRes.json();
    const pending = (bobFriendships as { friendships?: any[] }).friendships?.find(
      (f: any) => f.status === "PENDING",
    );
    await page.request.patch(`${API}/friendships/${pending.id}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
      data: { action: "accept" },
    });

    // Get accepted friendship id
    const aliceRes = await page.request.get(`${API}/friendships`, {
      headers: { Authorization: `Bearer ${alice.token}` },
    });
    const aliceFriendships = await aliceRes.json();
    const accepted = (aliceFriendships as { friendships?: any[] }).friendships?.find(
      (f: any) => f.status === "ACCEPTED",
    );
    const friendshipId = accepted.id;

    // Alice creates an expense
    const expRes = await page.request.post(`${API}/expenses`, {
      headers: { Authorization: `Bearer ${alice.token}` },
      data: {
        title: "Lunch",
        amountPaise: 30_000,
        paidById: alice.id,
        splitMode: "EQUAL",
      },
    });
    expect(expRes.ok()).toBeTruthy();
    const expense = await expRes.json();
    const expenseId = (expense as { expense?: { id?: string } }).expense?.id;
    expect(expenseId).toBeTruthy();

    // Bob tries to edit Alice's expense → 403
    const editRes = await page.request.patch(`${API}/expenses/${expenseId}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
      data: { title: "Hacked", amountPaise: 1 },
    });
    expect(editRes.status()).toBe(403);

    // Bob tries to delete Alice's expense → 403
    const delRes = await page.request.delete(`${API}/expenses/${expenseId}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    expect(delRes.status()).toBe(403);
  });
});
