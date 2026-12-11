import jwt from "jsonwebtoken";

const secret = process.env.JWT_SECRET || "dev-secret-change-me";

export type JwtPayload = { userId: string };

export function signToken(userId: string): string {
  return jwt.sign({ userId } satisfies JwtPayload, secret, { expiresIn: "7d" });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, secret) as JwtPayload;
}
