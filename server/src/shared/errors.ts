import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { createLogger } from "./logger.js";

const log = createLogger("yuno-server");

export function badRequest(res: Response, error: string) {
  res.status(400).json({ error });
}

export function unauthorized(res: Response, error = "Unauthorized") {
  res.status(401).json({ error });
}

export function forbidden(res: Response, error = "Forbidden") {
  res.status(403).json({ error });
}

export function notFound(res: Response, error = "Not found") {
  res.status(404).json({ error });
}

export function conflict(res: Response, error: string) {
  res.status(409).json({ error });
}

/** Prisma codes that mean "database unreachable right now", not an app bug. */
const TRANSIENT_DB_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);
const TRANSIENT_NETWORK_CODES = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ECONNRESET",
]);

function isTransientDbError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    return TRANSIENT_DB_CODES.has(err.code);
  }
  if (err instanceof Prisma.PrismaClientInitializationError) return true;
  const code = (err as { code?: unknown })?.code;
  return typeof code === "string" && TRANSIENT_NETWORK_CODES.has(code);
}

/** Keep unexpected failures private and API responses consistently JSON. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    badRequest(res, "Invalid JSON request body");
    return;
  }

  if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002"
  ) {
    conflict(res, "A record with that value already exists");
    return;
  }

  if (isTransientDbError(err)) {
    log.warn("Transient DB unavailability", {
      error: err instanceof Error ? err.message.split("\n")[0] : err,
    });
    res.setHeader("Retry-After", "5");
    res
      .status(503)
      .json({ error: "Database is temporarily unavailable. Please try again." });
    return;
  }

  log.error("Unhandled API error", { error: String(err) });
  res.status(500).json({ error: "Internal server error" });
}
