import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../shared/prisma.js";
import {
  signAccessToken,
  signRefreshToken,
} from "../../shared/jwt.js";
import { randomBytes, randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { createLogger } from "../../shared/logger.js";
import type { Response } from "express";

const log = createLogger("yuno-auth");

export const credentialsSchema = z.object({
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().min(1).max(20).optional(),
});

export type Credentials = z.infer<typeof credentialsSchema>;

export const signupSchema = z.object({
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(20),
});

export type SignupInput = z.infer<typeof signupSchema>;

type AuthFailure = { status: 400 | 401 | 409; error: string };
type AuthSuccess = {
  status: 200 | 201;
  accessToken: string;
  user: {
    id: string;
    email: string;
    name: string;
    phone: string;
    role: string;
    upiId: string | null;
  };
};
export type AuthResult = AuthFailure | AuthSuccess;

function isFailure(r: { status: number }): r is AuthFailure {
  return "error" in r;
}

/** Normalize to a 10-digit Indian mobile number, or null if invalid. */
export function normalizePhone(raw: string): string | null {
  let p = raw.trim().replace(/[\s\-().]/g, "");
  if (p.startsWith("+91")) p = p.slice(3);
  else if (p.startsWith("91") && p.length === 12) p = p.slice(2);
  else if (p.startsWith("0") && p.length === 11) p = p.slice(1);
  if (!/^[6-9]\d{9}$/.test(p)) return null;
  return p;
}

/** Hash a raw token with SHA-256 before storage. Never store raw tokens. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const REFRESH_TOKEN_BYTES = 48; // base64url ~64 chars, 384 bits of entropy
const REFRESH_TOKEN_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
}

/**
 * Create a new login session: mint access token (15m) + refresh token (30d),
 * store the hashed refresh token in Postgres, set the HttpOnly cookie.
 * Runs inside a Prisma transaction for atomicity.
 */
export async function createSession(
  tx: any,
  userId: string,
  res: Response,
): Promise<string> {
  const familyId = randomUUID();
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);

  await tx.refreshToken.create({
    data: {
      tokenHash,
      userId,
      familyId,
      expiresAt,
    },
  });

  const accessToken = signAccessToken(userId);

  // Set HttpOnly cookie for the refresh token.
  const isProd = process.env.NODE_ENV === "production";
  res.cookie("refresh_token", rawRefreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "lax" : "lax",
    path: "/api/auth",
    maxAge: REFRESH_TOKEN_EXPIRY_MS,
  });

  log.info("Session created", { userId, familyId });
  return accessToken;
}

/**
 * Rotate a refresh token: validate the old token (with row-level lock),
 * detect reuse (revoked token presented), mark old as revoked, insert new
 * token with same familyId, set new cookie, return new access token.
 * Runs inside a Prisma transaction.
 */
export async function rotateRefreshToken(
  tx: any,
  rawToken: string,
  res: Response,
): Promise<string> {
  const tokenHash = hashToken(rawToken);

  // Lock the row to prevent concurrent refresh race conditions.
  // FOR UPDATE ensures only one request can rotate a given token at a time;
  // concurrent requests wait, then see the revoked token and trigger reuse
  // detection.
  const existingResult = await tx.$queryRawUnsafe(
    `SELECT * FROM "RefreshToken" WHERE "tokenHash" = $1 FOR UPDATE`,
    tokenHash,
  ) as {
    id: string;
    tokenHash: string;
    userId: string;
    familyId: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedByHash: string | null;
    createdAt: Date;
  }[];
  const existing = existingResult[0] ?? null;

  log.debug("Refresh token lookup", {
    tokenHash: tokenHash.substring(0, 16),
    found: !!existing,
    existingRevokedAt: existing?.revokedAt,
    existingFamilyId: existing?.familyId,
  });

  if (!existing) {
    throw new AuthError(401, "Invalid refresh token");
  }

  if (existing.expiresAt < new Date()) {
    throw new AuthError(401, "Refresh token expired");
  }

  // Reuse detection: if already revoked, revoke the entire family.
  if (existing.revokedAt !== null) {
    const revokedCount = await tx.refreshToken.updateMany({
      where: {
        familyId: existing.familyId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    log.warn("Refresh token reuse detected — family revoked", {
      userId: existing.userId,
      familyId: existing.familyId,
      revokedCount: revokedCount.count,
      presentedTokenHash: tokenHash.substring(0, 16),
    });
    throw new AuthError(401, "Token reuse detected — session revoked");
  }

  // Mark old token as revoked and link to replacement.
  const newRawToken = generateRefreshToken();
  const newTokenHash = hashToken(newRawToken);
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);

  await tx.refreshToken.update({
    where: { id: existing.id },
    data: {
      revokedAt: new Date(),
      replacedByHash: newTokenHash,
    },
  });

  await tx.refreshToken.create({
    data: {
      tokenHash: newTokenHash,
      userId: existing.userId,
      familyId: existing.familyId,
      expiresAt: newExpiresAt,
    },
  });

  const accessToken = signAccessToken(existing.userId);

  const isProd = process.env.NODE_ENV === "production";
  res.cookie("refresh_token", newRawToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "lax" : "lax",
    path: "/api/auth",
    maxAge: REFRESH_TOKEN_EXPIRY_MS,
  });

  log.info("Refresh token rotated", {
    userId: existing.userId,
    familyId: existing.familyId,
  });
  return accessToken;
}

/**
 * Revoke an entire session family (all refresh tokens sharing a familyId).
 * Called on logout or reuse detection.
 */
export async function revokeSession(tx: any, rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);

  const existing = await tx.refreshToken.findUnique({
    where: { tokenHash },
  });

  if (existing) {
    await tx.refreshToken.updateMany({
      where: {
        familyId: existing.familyId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    log.info("Session family revoked", {
      userId: existing.userId,
      familyId: existing.familyId,
    });
  }
}

class AuthError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

export async function signup(
  input: Credentials & { name: string; phone: string },
  res: Response,
): Promise<AuthResult> {
  const { email, password, name } = input;

  const phone = normalizePhone(input.phone);
  if (!phone) {
    return {
      status: 400,
      error: "Enter a valid 10-digit mobile number",
    };
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } });
  const existingPhone = await prisma.user.findUnique({ where: { phone } });
  if (existingEmail || existingPhone) {
    return { status: 409, error: "Account already exists" };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, phone, passwordHash, name },
    select: { id: true, email: true, name: true, phone: true, role: true, upiId: true },
  });

  const accessToken = await prisma.$transaction(async (tx) => {
    return createSession(tx, user.id, res);
  });

  return { status: 201, accessToken, user };
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function login(
  input: { email: string; password: string },
  res: Response,
): Promise<AuthResult> {
  const { email, password } = input;
  const user = await prisma.user.findUnique({ where: { email } });

  // Account is locked — reject without checking the password.
  if (user && user.lockUntil && user.lockUntil > new Date()) {
    return { status: 401, error: "Account temporarily locked. Try again later." };
  }

  const passwordValid =
    user && user.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : false;

  if (!passwordValid) {
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
      });

      const updated = await prisma.user.findUnique({
        where: { id: user.id },
        select: { failedLoginAttempts: true },
      });

      const nextAttempts = updated!.failedLoginAttempts;
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            lockUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000),
          },
        });
      }
    }
    return { status: 401, error: "Invalid email or password" };
  }

  // Successful login — reset failure counter and lock.
  await prisma.user.update({
    where: { id: user!.id },
    data: {
      failedLoginAttempts: 0,
      lockUntil: null,
    },
  });

  const accessToken = await prisma.$transaction(async (tx) => {
    return createSession(tx, user!.id, res);
  });

  return {
    status: 200,
    accessToken,
    user: {
      id: user!.id,
      email: user!.email,
      name: user!.name,
      phone: user!.phone,
      role: user!.role,
      upiId: user!.upiId,
    },
  };
}

export { isFailure, AuthError };

export async function me(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, phone: true, role: true, upiId: true },
  });
  if (!user) return null;
  return user;
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<AuthFailure | { status: 200; ok: true }> {
  await prisma.$queryRawUnsafe(
    `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
    userId
  );

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (
    !user ||
    !user.passwordHash ||
    !(await bcrypt.compare(currentPassword, user.passwordHash))
  ) {
    return { status: 401, error: "Current password is incorrect" };
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  return { status: 200, ok: true };
}

const RESET_TOKEN_BYTES = 32; // → base64url ~43 chars, 256 bits of entropy
const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString("base64url");
}

/**
 * Step 1 of password reset: look up the user by email, generate a single-use
 * reset token, store it with a 1-hour expiry, and return it.
 *
 * In production the token must be delivered to the user via email or SMS.
 * For now it is returned in the response and logged to stdout so the dev
 * flow can be tested end-to-end without an external email/SMS provider.
 * Always returns success even if the email is not found — this prevents
 * email enumeration.
 */
export async function forgotPassword(email: string): Promise<{
  status: 200;
  token?: string;
}> {
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user) {
    return { status: 200 };
  }

  const token = generateResetToken();
  const tokenHash = await bcrypt.hash(token, 10);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: tokenHash,
      passwordResetExpires: expiresAt,
    },
  });

  log.info("Password reset link generated", {
    userId: user.id,
    email: normalized,
    resetUrl: `http://localhost:5173/reset-password/${token}`,
    expiresAt: expiresAt.toISOString(),
  });

  return { status: 200, token };
}

/**
 * Step 2 of password reset: verify the reset token, check expiry, hash the
 * new password, and clear the token so it can only be used once.
 */
export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<
  | { status: 200; ok: true }
  | { status: 400 | 410; error: string }
> {
  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: { not: null },
      passwordResetExpires: { gt: new Date() },
    },
  });
  if (!user) {
    return { status: 410, error: "Invalid or expired reset link" };
  }

  const valid = await bcrypt.compare(token, user.passwordResetToken!);
  if (!valid) {
    return { status: 400, error: "Invalid reset token" };
  }

  await prisma.$queryRawUnsafe(
    `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
    user.id,
  );

  const current = await prisma.user.findUnique({ where: { id: user.id } });
  if (
    !current ||
    !current.passwordResetToken ||
    !current.passwordResetExpires ||
    current.passwordResetExpires < new Date()
  ) {
    return { status: 410, error: "Invalid or expired reset link" };
  }
  const stillValid = await bcrypt.compare(token, current.passwordResetToken);
  if (!stillValid) {
    return { status: 400, error: "Invalid reset token" };
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      passwordResetToken: null,
      passwordResetExpires: null,
    },
  });

  return { status: 200, ok: true };
}
