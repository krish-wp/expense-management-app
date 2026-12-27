import jwt from "jsonwebtoken";
import { z } from "zod";

const rawAccessSecret = process.env.JWT_ACCESS_SECRET;
const rawRefreshSecret = process.env.JWT_REFRESH_SECRET;

let accessSecret: string;
let refreshSecret: string;

if (!rawAccessSecret) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_ACCESS_SECRET must be set to a strong, unique value in production.",
    );
  }
  const { randomBytes } = await import("node:crypto");
  accessSecret = randomBytes(32).toString("base64");
  console.warn(
    "WARNING: JWT_ACCESS_SECRET is not set. Generated a random dev secret. " +
      "Set JWT_ACCESS_SECRET to a strong, unique value before deploying to production.",
  );
} else {
  accessSecret = rawAccessSecret;
}

if (!rawRefreshSecret) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_REFRESH_SECRET must be set to a strong, unique value in production.",
    );
  }
  const { randomBytes } = await import("node:crypto");
  refreshSecret = randomBytes(32).toString("base64");
  console.warn(
    "WARNING: JWT_REFRESH_SECRET is not set. Generated a random dev secret. " +
      "Set JWT_REFRESH_SECRET to a strong, unique value before deploying to production.",
  );
} else {
  refreshSecret = rawRefreshSecret;
}

export type AccessTokenPayload = { sub: string };
export type RefreshTokenPayload = { sub: string; fid: string };

export function signAccessToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies AccessTokenPayload, accessSecret, {
    expiresIn: "15m",
  });
}

export function signRefreshToken(userId: string, familyId: string): string {
  return jwt.sign(
    { sub: userId, fid: familyId } satisfies RefreshTokenPayload,
    refreshSecret,
    { expiresIn: "30d" },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, accessSecret) as AccessTokenPayload;
  if (!payload || typeof payload.sub !== "string") {
    throw new Error("Invalid token payload");
  }
  return payload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, refreshSecret) as RefreshTokenPayload;
}

const envSchema = z.object({
  JWT_ACCESS_SECRET: z.string().min(1),
  JWT_REFRESH_SECRET: z.string().min(1),
});

export function validateAuthEnv() {
  envSchema.parse({
    JWT_ACCESS_SECRET: rawAccessSecret,
    JWT_REFRESH_SECRET: rawRefreshSecret,
  });
}

// Run env validation at import time so missing secrets fail fast.
validateAuthEnv();
