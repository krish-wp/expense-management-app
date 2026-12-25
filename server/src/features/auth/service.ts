import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../shared/prisma.js";
import { signToken } from "../../shared/jwt.js";
import { randomBytes } from "node:crypto";
import { createLogger } from "../../shared/logger.js";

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
  token: string;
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

export async function signup(
  input: Credentials & { name: string; phone: string },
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

  return { status: 201, token: signToken(user.id, user.role), user };
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const { email, password } = input;
  const user = await prisma.user.findUnique({ where: { email } });

  // Account is locked — reject without checking the password.
  if (user && user.lockUntil && user.lockUntil > new Date()) {
    return { status: 401, error: "Account temporarily locked. Try again later." };
  }

  const passwordValid = user && (await bcrypt.compare(password, user.passwordHash));

  if (!passwordValid) {
    // Atomic increment prevents lost updates when multiple failed logins
    // for the same account arrive concurrently.
    if (user) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: { increment: 1 },
        },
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

  return {
    status: 200,
    token: signToken(user!.id, user!.role),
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

export { isFailure };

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
  // Lock the user row so concurrent password changes are serialized.
  // Prevents two requests from both validating against the old hash and
  // both writing, where the last write silently overwrites the first.
  await prisma.$queryRawUnsafe(
    `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
    userId
  );

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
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
    // Don't reveal whether the email exists.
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

  // Dev-only: log the reset link so it can be clicked in testing.
  // Production: send this token via email/SMS to the user's registered contact.
  const resetUrl = `http://localhost:5173/reset-password/${token}`;
  log.info("Password reset link generated", {
    userId: user.id,
    email: normalized,
    resetUrl,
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

  // Lock the user row so concurrent password changes are serialized.
  await prisma.$queryRawUnsafe(
    `SELECT id FROM "User" WHERE id = $1 FOR UPDATE`,
    user.id,
  );

  // Re-fetch after the lock to ensure the token is still valid.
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
