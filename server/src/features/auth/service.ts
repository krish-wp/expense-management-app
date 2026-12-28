import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../shared/prisma.js";
import {
  signAccessToken,
  signRefreshToken,
} from "../../shared/jwt.js";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { createLogger } from "../../shared/logger.js";
import { sendSms } from "../../shared/sms.js";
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
  rawRefreshToken: string;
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

export function isFailure(r: { status: number }): r is AuthFailure {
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

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const REFRESH_TOKEN_BYTES = 48;
const REFRESH_TOKEN_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Grace window for a just-rotated refresh token presented again (e.g. a
 * mobile client whose HTTP response dropped during app-switch, network
 * handoff, or Render cold start). Only applies when `replacedByHash` is set
 * (never to explicitly logged-out or family-revoked tokens) and the
 * replacement token is still active.
 */
const ROTATION_GRACE_MS = 15 * 1000;

const isProd = process.env.NODE_ENV === "production";

/** Cookie SameSite policy. Defaults to "lax" in dev, "none" in prod.
 *  Override with COOKIE_SAME_SITE env var (e.g. "lax", "none", "strict"). */
const cookieSameSite: "lax" | "none" | "strict" =
  (process.env.COOKIE_SAME_SITE as "lax" | "none" | "strict") ??
  (isProd ? "none" : "lax");

/** Whether the cookie requires HTTPS. Defaults to true in prod, false in dev.
 *  Override with COOKIE_SECURE=true/false. */
const cookieSecure: boolean =
  process.env.COOKIE_SECURE === "true"
    ? true
    : process.env.COOKIE_SECURE === "false"
      ? false
      : isProd;

function generateRefreshToken(): string {
  return randomBytes(REFRESH_TOKEN_BYTES).toString("base64url");
}

/**
 * Create a new login session: mint access token (15m) + refresh token (30d),
 * store the hashed refresh token in Postgres. Runs inside a Prisma transaction
 * for atomicity. Returns the tokens — the caller sets the cookie only after
 * the transaction commits, so a rolled-back session never leaves a stale
 * cookie on the client.
 */
export async function createSession(
  tx: any,
  userId: string,
): Promise<{ accessToken: string; rawRefreshToken: string }> {
  const familyId = randomUUID();
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);

  await tx.refreshToken.create({
    data: { tokenHash, userId, familyId, expiresAt },
  });

  const accessToken = signAccessToken(userId);

  log.info("Session created", { userId, familyId });
  return { accessToken, rawRefreshToken };
}

/**
 * Set the refresh-token cookie. Extracted so it runs only after the
 * transaction that created/rotated the session has committed.
 */
export function setRefreshTokenCookie(res: Response, token: string): void {
  res.cookie("refresh_token", token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: cookieSameSite,
    path: "/",
    maxAge: REFRESH_TOKEN_EXPIRY_MS,
  });
}

export type RotateRefreshResult =
  | { ok: true; accessToken: string; rawRefreshToken: string }
  | { ok: false; status: 401; error: string };

/**
 * Rotate a refresh token: validate the old token (with row-level lock),
 * detect reuse (revoked token presented), mark old as revoked, insert new
 * token with same familyId, return new tokens. Runs inside a Prisma
 * transaction. The caller sets the cookie only after the transaction commits.
 *
 * Returns `{ ok: false, ... }` on reuse so the transaction commits the family
 * revocation instead of rolling it back on throw.
 */
export async function rotateRefreshToken(
  tx: any,
  rawToken: string,
): Promise<RotateRefreshResult> {
  const tokenHash = hashToken(rawToken);

  const existingResult = await tx.$queryRawUnsafe(
    `SELECT * FROM "RefreshToken" WHERE "tokenHash" = $1 FOR UPDATE`,
    tokenHash,
  );
  const existing = existingResult[0] ?? null;

  log.debug("Refresh token load", {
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

  if (existing.revokedAt !== null) {
    const withinGrace =
      existing.replacedByHash !== null &&
      Date.now() - existing.revokedAt.getTime() <= ROTATION_GRACE_MS;

    if (withinGrace) {
      const replacementRows = await tx.$queryRawUnsafe(
        `SELECT * FROM "RefreshToken" WHERE "tokenHash" = $1 FOR UPDATE`,
        existing.replacedByHash,
      );
      const replacement = replacementRows[0] ?? null;

      if (
        replacement &&
        replacement.revokedAt === null &&
        replacement.expiresAt > new Date()
      ) {
        const newRawToken = generateRefreshToken();
        const newTokenHash = hashToken(newRawToken);
        const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);

        await tx.refreshToken.update({
          where: { id: replacement.id },
          data: { revokedAt: new Date(), replacedByHash: newTokenHash },
        });
        await tx.refreshToken.update({
          where: { id: existing.id },
          data: { replacedByHash: newTokenHash },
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
        log.info("Refresh token rotated within grace window", {
          userId: existing.userId,
          familyId: existing.familyId,
        });
        return { ok: true, accessToken, rawRefreshToken: newRawToken };
      }
    }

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
    return {
      ok: false,
      status: 401,
      error: "Token reuse detected — session revoked",
    };
  }

  const newRawToken = generateRefreshToken();
  const newTokenHash = hashToken(newRawToken);
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS);

  await tx.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date(), replacedByHash: newTokenHash },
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

  log.info("Refresh token rotated", {
    userId: existing.userId,
    familyId: existing.familyId,
  });
  return { ok: true, accessToken, rawRefreshToken: newRawToken };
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

export class AuthError extends Error {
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
    return { status: 400, error: "Enter a valid 10-digit mobile number" };
  }

  const user = await prisma.$transaction(async (tx) => {
    const existingEmail = await tx.user.findUnique({ where: { email } });
    const existingPhone = await tx.user.findUnique({ where: { phone } });
    if (existingEmail || existingPhone) {
      return null;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    return tx.user.create({
      data: { email, phone, passwordHash, name },
      select: { id: true, email: true, name: true, phone: true, role: true, upiId: true },
    });
  });

  if (!user) {
    return { status: 409, error: "Account already exists" };
  }

  const { accessToken, rawRefreshToken } = await prisma.$transaction(async (tx) => {
    return createSession(tx, user.id);
  });
  setRefreshTokenCookie(res, rawRefreshToken);

  return { status: 201, accessToken, rawRefreshToken, user };
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function login(
  input: { email: string; password: string },
  res: Response,
): Promise<AuthResult> {
  const { email, password } = input;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user && user.lockUntil && user.lockUntil > new Date()) {
    return { status: 401, error: "Account temporarily locked. Try again later." };
  }

  // Always run bcrypt.compare (even for unknown users) so timing doesn't
  // reveal whether an email is registered.
  const passwordValid =
    user && user.passwordHash
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, "$2b$12$dummyhashforunknownuser!!!!");

  if (!passwordValid) {
    if (user) {
      await prisma.$transaction(async (tx) => {
        // Lock the user row so concurrent failed logins serialize their
        // increment — prevents missing the lockout threshold under burst.
        await tx.$queryRawUnsafe(
          `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
          user.id
        );
        await tx.user.update({
          where: { id: user.id },
          data: { failedLoginAttempts: { increment: 1 } },
        });
        const updated = await tx.user.findUnique({
          where: { id: user.id },
          select: { failedLoginAttempts: true },
        });
        const nextAttempts = updated!.failedLoginAttempts;
        if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
          await tx.user.update({
            where: { id: user.id },
            data: {
              lockUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000),
            },
          });
        }
      });
    }
    return { status: 401, error: "Invalid email or password" };
  }

  await prisma.user.update({
    where: { id: user!.id },
    data: { failedLoginAttempts: 0, lockUntil: null },
  });

  const { accessToken, rawRefreshToken } = await prisma.$transaction(async (tx) => {
    return createSession(tx, user!.id);
  });
  setRefreshTokenCookie(res, rawRefreshToken);

  return {
    status: 200,
    accessToken,
    rawRefreshToken,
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
  return prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
      userId
    );

    const user = await tx.user.findUnique({ where: { id: userId } });
    if (
      !user ||
      !user.passwordHash ||
      !(await bcrypt.compare(currentPassword, user.passwordHash))
    ) {
      return { status: 401, error: "Current password is incorrect" };
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await tx.user.update({ where: { id: userId }, data: { passwordHash } });
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { status: 200, ok: true };
  });
}

const RESET_TOKEN_BYTES = 32;
const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1000;

function generateResetToken(): string {
  return randomBytes(RESET_TOKEN_BYTES).toString("base64url");
}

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
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordResetToken: tokenHash, passwordResetExpires: expiresAt },
  });

  // Never return the reset token in the API response — that would let anyone
  // who knows an email reset that user's password without accessing their
  // inbox. The token is delivered out-of-band (email/SMS) by the caller.
  log.info("Password reset link generated", {
    userId: user.id,
    email: normalized,
    expiresAt: expiresAt.toISOString(),
  });

  return { status: 200 };
}

export async function resetPassword(
  token: string,
  newPassword: string,
): Promise<{ status: 200; ok: true } | { status: 400 | 410; error: string }> {
  const tokenHash = hashToken(token);

  return prisma.$transaction<{ status: 200; ok: true } | { status: 400 | 410; error: string }>(async (tx) => {
    const locked = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "User" WHERE "passwordResetToken" = $1 FOR UPDATE`,
      tokenHash,
    );
    if (locked.length === 0) {
      return { status: 410, error: "Invalid or expired reset link" };
    }

    const current = await tx.user.findUnique({ where: { id: locked[0].id } });
    if (
      !current ||
      current.passwordResetToken !== tokenHash ||
      !current.passwordResetExpires ||
      current.passwordResetExpires < new Date()
    ) {
      return { status: 410, error: "Invalid or expired reset link" };
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await tx.user.update({
      where: { id: current.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });
    await tx.refreshToken.updateMany({
      where: { userId: current.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { status: 200, ok: true };
  });
}

// ============================================================================
// OTP Authentication
// ============================================================================

const OTP_CODE_LENGTH = 6;
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function generateOtp(): string {
  const max = 10 ** OTP_CODE_LENGTH;
  return String(randomInt(0, max)).padStart(OTP_CODE_LENGTH, "0");
}

export async function sendOtp(
  phone: string,
  purpose: "SIGNUP" | "LOGIN" | "PASSWORD_RESET",
): Promise<{ status: 200; code?: string } | { status: 400; error: string }> {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    return { status: 400, error: "Enter a valid 10-digit mobile number" };
  }

  const code = generateOtp();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

  // Deactivate any existing unused OTP and create the new one atomically so
  // concurrent sends can't leave two active OTPs for the same phone/purpose.
  await prisma.$transaction(async (tx) => {
    await tx.oTP.updateMany({
      where: { phone: normalized, purpose, used: false },
      data: { used: true },
    });

    await tx.oTP.create({
      data: { phone: normalized, codeHash, purpose, expiresAt },
    });
  });

  const message = `Your YUNO verification code is ${code}. It expires in 10 minutes. Do not share this code.`;
  await sendSms(normalized, message);

  log.info("OTP sent", { phone: normalized, purpose });

  return { status: 200 };
}

export async function verifyOtp(
  phone: string,
  code: string,
  purpose: "SIGNUP" | "LOGIN" | "PASSWORD_RESET",
): Promise<
  | { status: 200; userId?: string; userExists: boolean }
  | { status: 400 | 410; error: string }
> {
  const normalized = normalizePhone(phone);
  if (!normalized) {
    return { status: 400, error: "Enter a valid 10-digit mobile number" };
  }

  const txResult = await prisma.$transaction<
    | { status: 200 }
    | { status: 400 | 410; error: string }
  >(async (tx) => {
    // Lock the latest active OTP row for this phone/purpose so concurrent
    // guesses serialize their attempts increment and cannot bypass OTP_MAX_ATTEMPTS.
    const locked = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT id FROM "OTP"
       WHERE "phone" = $1 AND "purpose" = $2::"OtpPurpose" AND "used" = false AND "expiresAt" > now()
       ORDER BY "createdAt" DESC
       LIMIT 1
       FOR UPDATE`,
      normalized,
      purpose,
    );
    if (locked.length === 0) {
      return { status: 410, error: "Invalid or expired verification code" };
    }

    const otp = await tx.oTP.findUnique({ where: { id: locked[0].id } });
    if (!otp || otp.used || otp.expiresAt <= new Date() || otp.attempts >= OTP_MAX_ATTEMPTS) {
      return { status: 410, error: "Invalid or expired verification code" };
    }

    const valid = await bcrypt.compare(code, otp.codeHash);
    if (!valid) {
      const nextAttempts = otp.attempts + 1;
      await tx.oTP.update({
        where: { id: otp.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= OTP_MAX_ATTEMPTS ? { used: true } : {}),
        },
      });
      return { status: 400, error: "Invalid verification code" };
    }

    await tx.oTP.update({
      where: { id: otp.id },
      data: { used: true },
    });
    return { status: 200 };
  });

  if (txResult.status !== 200) {
    return txResult;
  }

  const user = await prisma.user.findUnique({ where: { phone: normalized } });

  return {
    status: 200,
    userId: user?.id,
    userExists: !!user,
  };
}

export async function resendOtp(
  phone: string,
  purpose: "SIGNUP" | "LOGIN" | "PASSWORD_RESET",
): Promise<{ status: 200; code?: string } | { status: 400; error: string }> {
  return sendOtp(phone, purpose);
}

export async function verifyOtpAndLogin(
  phone: string,
  code: string,
  purpose: "SIGNUP" | "LOGIN" | "PASSWORD_RESET",
  res: Response,
): Promise<
  | {
      status: 200;
      userId: string;
      userExists: true;
      accessToken: string;
      rawRefreshToken: string;
      user: {
        id: string;
        email: string;
        name: string;
        phone: string;
        role: string;
        upiId: string | null;
      };
    }
  | { status: 200; userExists: false }
  | { status: 400 | 401 | 410; error: string }
> {
  const result = await verifyOtp(phone, code, purpose);
  if (result.status !== 200) {
    return result;
  }

  if (!result.userExists) {
    return { status: 200, userExists: false };
  }

  const user = await prisma.user.findUnique({
    where: { id: result.userId! },
    select: { id: true, email: true, name: true, phone: true, role: true, upiId: true },
  });

  if (!user) {
    return { status: 401, error: "User not found" };
  }

  const { accessToken, rawRefreshToken } = await prisma.$transaction(async (tx) => {
    return createSession(tx, user.id);
  });
  setRefreshTokenCookie(res, rawRefreshToken);

  return {
    status: 200,
    userId: user.id,
    userExists: true,
    accessToken,
    rawRefreshToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      upiId: user.upiId,
    },
  };
}
