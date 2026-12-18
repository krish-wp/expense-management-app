import jwt from "jsonwebtoken";

const DEFAULT_SECRET = "dev-secret-change-me";
const rawSecret = process.env.JWT_SECRET;

let secret: string;

if (!rawSecret || rawSecret === DEFAULT_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET must be set to a strong, unique value in production. " +
        "Do not use the default dev secret.",
    );
  }
  console.warn(
    "WARNING: JWT_SECRET is not set or uses the default dev value. " +
      "Set JWT_SECRET to a strong, unique value before deploying to production.",
  );
  secret = DEFAULT_SECRET;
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
