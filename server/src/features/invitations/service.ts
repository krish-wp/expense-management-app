import { prisma } from "../../shared/prisma.js";
import { orderedPair } from "../friendships/pair.js";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const TOKEN_BYTES = 32; // → base64url ~43 chars, 256 bits of entropy
const EXPIRATION_MS = 24 * 60 * 60 * 1000; // 1 day

function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

async function hashToken(token: string): Promise<string> {
  return bcrypt.hash(token, 10);
}

async function compareToken(token: string, hash: string): Promise<boolean> {
  return bcrypt.compare(token, hash);
}

export type InvitationResult = {
  id: string;
  token: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  inviter: { id: string; name: string };
};

export type ResolveResult =
  | { status: 404; error: string }
  | { status: 410; error: string }
  | { status: 200; valid: true; inviter: { id: string; name: string } };

export type AcceptResult =
  | { status: 400 | 404 | 409 | 410; error: string }
  | { status: 200; friendshipId: string; inviterId: string; recipientId: string };

/** Generate a new invite token for the inviter. Revokes any existing active invitation. */
export async function generateInvitation(
  inviterId: string,
): Promise<InvitationResult> {
  return prisma.$transaction(async (tx) => {
    // Lock the inviter's existing active invitation row so concurrent
    // generateInvitation calls for the same inviter are serialized.
    // Prevents two requests from both revoking and then both creating
    // a new active invitation.
    await tx.$queryRawUnsafe(
      `SELECT id FROM "Invitation"
       WHERE "inviterId" = $1 AND "revokedAt" IS NULL AND "expiresAt" > now()
       FOR UPDATE`,
      inviterId
    );

    // Revoke any existing active (unrevoked, unexpired) invitation
    await tx.invitation.updateMany({
      where: {
        inviterId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date() },
    });

    const token = generateToken();
    const tokenHash = await hashToken(token);
    const expiresAt = new Date(Date.now() + EXPIRATION_MS);

    const invitation = await tx.invitation.create({
      data: {
        token,
        tokenHash,
        inviterId,
        expiresAt,
      },
      include: {
        inviter: { select: { id: true, name: true } },
      },
    });

    return {
      id: invitation.id,
      token,
      expiresAt: invitation.expiresAt.toISOString(),
      revokedAt: invitation.revokedAt?.toISOString() ?? null,
      createdAt: invitation.createdAt.toISOString(),
      inviter: invitation.inviter,
    };
  });
}

/** Fetch the inviter's currently active invitation, or null if none. Does not rotate. */
export async function getActiveInvitation(
  inviterId: string,
): Promise<InvitationResult | null> {
  const invitation = await prisma.invitation.findFirst({
    where: {
      inviterId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
    include: {
      inviter: { select: { id: true, name: true } },
    },
  });

  if (!invitation) return null;

  return {
    id: invitation.id,
    token: invitation.token,
    expiresAt: invitation.expiresAt.toISOString(),
    revokedAt: invitation.revokedAt?.toISOString() ?? null,
    createdAt: invitation.createdAt.toISOString(),
    inviter: invitation.inviter,
  };
}

/** Revoke the inviter's active invitation. */
export async function revokeInvitation(inviterId: string): Promise<{ ok: boolean }> {
  await prisma.invitation.updateMany({
    where: { inviterId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { ok: true };
}

/** Resolve a public invite token → inviter profile (no auth required). */
export async function resolveInvitation(token: string): Promise<ResolveResult> {
  const invitation = await prisma.invitation.findUnique({
    where: { token },
    include: { inviter: { select: { id: true, name: true } } },
  });

  if (!invitation) {
    return { status: 404, error: "Invalid invite link" };
  }

  if (invitation.revokedAt !== null) {
    return { status: 410, error: "Invite link has been revoked" };
  }

  if (invitation.expiresAt < new Date()) {
    return { status: 410, error: "Invite link has expired" };
  }

  // Verify token hash matches (defense in depth)
  const valid = await compareToken(token, invitation.tokenHash);
  if (!valid) {
    return { status: 404, error: "Invalid invite link" };
  }

  return {
    status: 200,
    valid: true,
    inviter: { id: invitation.inviter.id, name: invitation.inviter.name },
  };
}

/**
 * Accept an invitation → create an ACCEPTED friendship between inviter and recipient.
 * Runs in a Prisma transaction for atomicity.
 */
export async function acceptInvitation(
  token: string,
  recipientId: string,
): Promise<AcceptResult> {
  return prisma.$transaction(async (tx) => {
    const invitation = await tx.invitation.findUnique({
      where: { token },
    });

    if (!invitation) {
      return { status: 404, error: "Invalid invite link" };
    }

    if (invitation.revokedAt !== null) {
      return { status: 410, error: "Invite link has been revoked" };
    }

    if (invitation.expiresAt < new Date()) {
      return { status: 410, error: "Invite link has expired" };
    }

    const valid = await compareToken(token, invitation.tokenHash);
    if (!valid) {
      return { status: 404, error: "Invalid invite link" };
    }

    const inviterId = invitation.inviterId;

    // Self-invite blocked
    if (recipientId === inviterId) {
      return { status: 400, error: "Cannot connect with yourself" };
    }

    // Check for existing friendship — canonical order so (A,B) and (B,A)
    // always resolve to the same unique row.
    const [user1Id, user2Id] = orderedPair(inviterId, recipientId);
    const existing = await tx.friendship.findUnique({
      where: { user1Id_user2Id: { user1Id, user2Id } },
    });

    if (existing?.status === "ACCEPTED") {
      return { status: 409, error: "Already connected" };
    }

    if (existing?.status === "PENDING") {
      return { status: 409, error: "Request already pending" };
    }

    // Create ACCEPTED friendship (inviter pre-authorized via invite link),
    // or re-open a previously REJECTED row — same pattern as sendRequest.
    const friendship = existing
      ? await tx.friendship.update({
          where: { id: existing.id },
          data: { status: "ACCEPTED", requestedById: inviterId },
        })
      : await tx.friendship.create({
          data: {
            user1Id,
            user2Id,
            status: "ACCEPTED",
            requestedById: inviterId,
          },
        });

    // Send FRIEND_ACCEPTED notification to inviter
    await tx.notification.create({
      data: {
        userId: inviterId,
        actorId: recipientId,
        type: "FRIEND_ACCEPTED",
        friendshipId: friendship.id,
      },
    });

    return {
      status: 200,
      friendshipId: friendship.id,
      inviterId,
      recipientId,
    };
  });
}
