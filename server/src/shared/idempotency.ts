import { Prisma } from "@prisma/client";
import { type NextFunction, type Request, type Response } from "express";
import { prisma } from "./prisma.js";
import { createLogger } from "./logger.js";

const log = createLogger("yuno-idempotency");

/**
 * Idempotency middleware for mutation routes.
 *
 * Clients send an `Idempotency-Key` header. The server stores the key + response.
 * On replay with the same key, the cached response is returned instead of
 * re-executing the handler. Prevents duplicate expenses, settlements, and
 * friend requests from network retries.
 *
 * The key row is RESERVED before the handler runs, so a concurrent retry with
 * the same key sees an in-progress marker instead of re-executing the mutation.
 * This closes the window where a retry arriving right after the response is
 * sent would re-execute because the record wasn't stored yet.
 *
 * Keys expire after 24 hours to prevent unbounded growth.
 *
 * Routes that do not send an `Idempotency-Key` proceed without idempotency
 * (backward compatible) — the server cannot distinguish retries without a
 * client-provided token.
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

  const key = req.headers["idempotency-key"] as string | undefined;
  if (!key) {
    // No key provided — proceed without idempotency (backward compatible)
    return next();
  }

  // Check if this key was already processed
  let existing = await prisma.idempotencyKey.findUnique({
    where: { key },
  });

  if (existing) {
    if (existing.responseBody) {
      // Fully processed — replay cached response
      res.status(existing.statusCode).json(JSON.parse(existing.responseBody));
      return;
    }
    // In progress — ask the client to retry
    res.status(409).json({ error: "Request already in progress" });
    return;
  }

  // Reserve the key BEFORE the handler runs so a concurrent retry with the
  // same key sees an in-progress marker instead of re-executing the mutation.
  try {
    await prisma.idempotencyKey.create({
      data: {
        key,
        statusCode: 200,
        responseBody: '',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      // Another request reserved it first — treat as in progress.
      res.status(409).json({ error: "Request already in progress" });
      return;
    }
    throw err;
  }

  // Capture the response to finalize the reserved row
  const originalJson = res.json.bind(res);
  const originalStatus = res.status.bind(res);

  let statusCode = 200;

  res.status = function (code: number) {
    statusCode = code;
    return originalStatus.call(this, code);
  };

  res.json = function (body: any) {
    // Finalize the reserved row (best-effort; the row already exists so a retry
    // arriving after this point replays the cached response).
    void prisma.idempotencyKey
      .update({
        where: { key },
        data: { statusCode, responseBody: JSON.stringify(body) },
      })
      .catch((err) => {
        log.error("Failed to finalize idempotency key", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    return originalJson.call(this, body);
  };

  next();
}
