import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";

const rawSecret = process.env.JWT_SECRET;

let secret: string;

if (!rawSecret) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET must be set to a strong, unique value in production.",
    );
  }
  // Dev-only: generate a random per-startup secret so tokens don't
  // persist across server restarts and no shared default exists.
  secret = randomBytes(32).toString("base64");
  console.warn(
    "WARNING: JWT_SECRET is not set. Generated a random dev secret. " +
      "Set JWT_SECRET to a strong, unique value before deploying to production.",
  );
} else {
  secret = rawSecret;
}

export type JwtPayload = { userId: string; role?: string };

export function signToken(userId: string, role?: string): string {
  return jwt.sign({ userId, role } satisfies JwtPayload, secret, {
    expiresIn: "7d",
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, secret) as JwtPayload;
}
