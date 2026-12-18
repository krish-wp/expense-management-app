import type { NextFunction, Request, Response } from "express";
import type { AuthedRequest } from "./http.js";
import { prisma } from "./prisma.js";

/**
 * requireAdmin middleware.
 *
 * Authenticates the user (via userId from requireAuth) and verifies their
 * role from the database. Never trusts the JWT's role claim alone — a
 * compromised or forged token must never grant admin access.
 *
 * Sets req.role to the user's role for downstream handlers.
 */
export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const id = (req as AuthedRequest).userId;
  if (!id) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: { role: true },
  });
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  if (user.role !== "ADMIN") {
    res.status(403).json({ error: "Forbidden: admin access required" });
    return;
  }

  (req as AuthedRequest).role = user.role;
  next();
}

/**
 * hasRole — checks a user object's role.
 */
export function hasRole(role: string | undefined, target: string): boolean {
  return role === target;
}
