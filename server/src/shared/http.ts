import type { NextFunction, Request, Response } from "express";
import { verifyToken } from "./jwt.js";

export type AuthedRequest = Request & { userId?: string; role?: string };

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    const { userId } = verifyToken(header.slice(7));
    (req as AuthedRequest).userId = userId;
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
}

export function userId(req: Request): string {
  const id = (req as AuthedRequest).userId;
  if (!id) throw new Error("Missing userId — requireAuth not applied");
  return id;
}
