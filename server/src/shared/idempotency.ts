import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { type NextFunction, type Request, type Response } from "express";
import type { AuthedRequest } from "./http.js";
import { prisma } from "./prisma.js";
import { createLogger } from "./logger.js";

const log = createLogger("yuno-idempotency");
const MAX_KEY_LENGTH = 200;

function scopeKey(actorId: string, req: Request, rawKey: string): string {
  const path = `${req.baseUrl}${req.path}`;
  return createHash("sha256")
    .update(JSON.stringify([actorId, req.method, path, rawKey, req.body ?? null]))
    .digest("hex");
}

function releaseReservation(key: string): void {
  void prisma.idempotencyKey
    .deleteMany({ where: { key, responseBody: "" } })
    .catch((err) => {
      log.error("Failed to release idempotency key", {
        error: err instanceof Error ? err.message : String(err),
      });
    });
}

/**
 * Idempotency middleware for authenticated mutation routes.
 *
 * Clients send an `Idempotency-Key` header. Keys are scoped by userId, HTTP
 * method, route path, and request body hash so one caller or endpoint can
 * never replay another's cached response.
 */
export async function idempotencyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  // Only apply to non-safe methods
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    return next();
  }

  // Never cache unauthenticated endpoints globally (prevents cross-user replay
  // and prevents auth tokens from being stored in IdempotencyKey).
  const actorId = (req as AuthedRequest).userId;
  if (!actorId) {
    return next();
  }

  const header = req.headers["idempotency-key"];
  if (typeof header !== "string") {
    return next();
  }
  const rawKey = header.trim();
  if (!rawKey) {
    return next();
  }
  if (rawKey.length > MAX_KEY_LENGTH) {
    res.status(400).json({ error: "Idempotency-Key header is too long" });
    return;
  }

  const key = scopeKey(actorId, req, rawKey);
  const now = new Date();

  // Check if this scoped key was already processed
  const existing = await prisma.idempotencyKey.findUnique({
    where: { key },
  });

  if (existing) {
    if (existing.expiresAt <= now) {
      await prisma.idempotencyKey.deleteMany({
        where: { key, expiresAt: { lte: now } },
      });
    } else if (existing.responseBody) {
      try {
        const parsed = JSON.parse(existing.responseBody);
        res.status(existing.statusCode).json(parsed);
        return;
      } catch {
        log.warn("Corrupted idempotency key payload — deleting", { key });
        await prisma.idempotencyKey.deleteMany({ where: { key } });
      }
    } else {
      // In progress — ask the client to retry
      res.status(409).json({ error: "Request already in progress" });
      return;
    }
  }

  // Reserve the key BEFORE the handler runs so a concurrent retry with the
  // same key sees an in-progress marker instead of re-executing the mutation.
  try {
    await prisma.idempotencyKey.create({
      data: {
        key,
        statusCode: 200,
        responseBody: "",
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      res.status(409).json({ error: "Request already in progress" });
      return;
    }
    throw err;
  }

  // Capture the response to finalize or release the reserved row
  const originalJson = res.json.bind(res);
  const originalStatus = res.status.bind(res);

  let statusCode = 200;
  let finalized = false;

  res.status = function (code: number) {
    statusCode = code;
    return originalStatus.call(this, code);
  };

  res.json = function (body: any) {
    finalized = true;
    const effectiveStatus = statusCode >= 400 ? statusCode : res.statusCode;
    if (effectiveStatus >= 500) {
      releaseReservation(key);
    } else {
      void prisma.idempotencyKey
        .update({
          where: { key },
          data: { statusCode: effectiveStatus, responseBody: JSON.stringify(body) },
        })
        .catch((err) => {
          log.error("Failed to finalize idempotency key", {
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
    return originalJson.call(this, body);
  };

  // Release empty reservations if the handler responds without res.json (e.g. 204)
  // or the connection closes early.
  res.on("finish", () => {
    if (!finalized) releaseReservation(key);
  });

  next();
}
