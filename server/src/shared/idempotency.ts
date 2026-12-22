import { type NextFunction, type Request, type Response } from "express";
import { prisma } from "./prisma.js";

/**
 * Idempotency middleware for mutation routes.
 *
 * Clients send an `Idempotency-Key` header. The server stores the key + response.
 * On replay with the same key, the cached response is returned instead of
 * re-executing the handler. Prevents duplicate expenses, settlements, and
 * friend requests from network retries.
 *
 * Keys expire after 24 hours to prevent unbounded growth.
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
  const existing = await prisma.idempotencyKey.findUnique({
    where: { key },
  });

  if (existing) {
    // Return cached response
    res.status(existing.statusCode).json(JSON.parse(existing.responseBody));
    return;
  }

  // Capture the response to cache it
  const originalJson = res.json.bind(res);
  const originalStatus = res.status.bind(res);

  let statusCode = 200;
  let responseBody: any = null;

  res.status = function (code: number) {
    statusCode = code;
    return originalStatus.call(this, code);
  };

  res.json = function (body: any) {
    responseBody = body;
    // Store in database asynchronously — don't block the response
    prisma.idempotencyKey
      .create({
        data: {
          key,
          statusCode,
          responseBody: JSON.stringify(body),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      })
      .catch(() => {
        // Ignore storage errors — idempotency is best-effort
      });
    return originalJson.call(this, body);
  };

  next();
}
