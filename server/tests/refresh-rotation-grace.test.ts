import assert from "node:assert/strict";
import { describe, it, afterEach } from "node:test";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "../src/shared/prisma.js";
import {
  createSession,
  revokeSession,
  rotateRefreshToken,
} from "../src/features/auth/service.js";

function sha256(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

const createdUserIds: string[] = [];

async function makeUser() {
  const suffix = randomUUID().slice(0, 8);
  const phone = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
  const user = await prisma.user.create({
    data: {
      name: "Grace Test",
      email: `grace-${suffix}@example.com`,
      phone,
      passwordHash: "$2b$12$dummyhashforgracetest!!!!!!",
    },
  });
  createdUserIds.push(user.id);
  return user;
}

afterEach(async () => {
  while (createdUserIds.length > 0) {
    const id = createdUserIds.pop()!;
    await prisma.user.delete({ where: { id } }).catch(() => {});
  }
});

describe("rotateRefreshToken grace window", () => {
  it("recovers a just-rotated token within 15s when replacement is still active", async () => {
    const user = await makeUser();
    const s1 = await prisma.$transaction((tx) => createSession(tx, user.id));

    // Normal rotation: T1 -> T2
    const r1 = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, s1.rawRefreshToken),
    );
    assert.equal(r1.ok, true);
    if (!r1.ok) return;

    // Dropped-response retry: present T1 again within 15s
    const r2 = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, s1.rawRefreshToken),
    );
    assert.equal(r2.ok, true);
    if (!r2.ok) return;
    assert.notEqual(r2.rawRefreshToken, r1.rawRefreshToken);

    // T2 should now be revoked and T3 should rotate normally
    const t2 = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(r1.rawRefreshToken) },
    });
    assert.ok(t2?.revokedAt);

    const r3 = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, r2.rawRefreshToken),
    );
    assert.equal(r3.ok, true);
  });

  it("rejects an explicitly logged-out token even within 15s", async () => {
    const user = await makeUser();
    const s1 = await prisma.$transaction((tx) => createSession(tx, user.id));

    await prisma.$transaction((tx) => revokeSession(tx, s1.rawRefreshToken));

    const r = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, s1.rawRefreshToken),
    );
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.status, 401);
    }
  });

  it("revokes the entire session family when a rotated token is reused after 15s", async () => {
    const user = await makeUser();
    const s1 = await prisma.$transaction((tx) => createSession(tx, user.id));

    const r1 = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, s1.rawRefreshToken),
    );
    assert.equal(r1.ok, true);
    if (!r1.ok) return;

    // Age T1's revokedAt beyond the 15s grace window
    await prisma.refreshToken.update({
      where: { tokenHash: sha256(s1.rawRefreshToken) },
      data: { revokedAt: new Date(Date.now() - 20_000) },
    });

    const reuse = await prisma.$transaction((tx) =>
      rotateRefreshToken(tx, s1.rawRefreshToken),
    );
    assert.equal(reuse.ok, false);
    if (!reuse.ok) {
      assert.equal(reuse.status, 401);
      assert.match(reuse.error, /reuse detected/i);
    }

    // Replacement T2 must now be revoked too
    const t2 = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(r1.rawRefreshToken) },
    });
    assert.ok(t2?.revokedAt);
  });
});
