import "dotenv/config";
import compression from "compression";
import cors from "cors";
import cookieParser from "cookie-parser";
import express from "express";
import { prisma } from "./shared/prisma.js";
import { createLogger } from "./shared/logger.js";
import { validateEnv } from "./shared/env.js";
import { authRouter } from "./features/auth/routes.js";
import { usersRouter } from "./features/users/routes.js";
import { friendshipsRouter } from "./features/friendships/routes.js";
import { expensesRouter } from "./features/expenses/routes.js";
import { settlementsRouter } from "./features/settlements/routes.js";
import { balancesRouter } from "./features/balances/routes.js";
import { activityRouter } from "./features/activity/routes.js";
import { notificationsRouter } from "./features/notifications/routes.js";
import { invitationsRouter } from "./features/invitations/routes.js";
import { eventsRouter } from "./features/events/routes.js";
import { closeAllSubscriptions } from "./features/events/service.js";
import { adminRouter } from "./features/admin/routes.js";
import { errorHandler } from "./shared/errors.js";

// Validate required env vars before starting
validateEnv();

const app = express();
const port = Number(process.env.PORT) || 3001;
const log = createLogger("yuno-server");

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(compression());

// Security headers — this API serves JSON only; the SPA is served separately.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  // No sensitive financial data should be cached by browsers or intermediaries.
  res.setHeader("Cache-Control", "no-store");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: true });
  } catch {
    res.status(503).json({ ok: false, db: false });
  }
});

app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/friendships", friendshipsRouter);
app.use("/expenses", expensesRouter);
app.use("/settlements", settlementsRouter);
app.use("/balances", balancesRouter);
app.use("/activity", activityRouter);
app.use("/notifications", notificationsRouter);
app.use("/invitations", invitationsRouter);
app.use("/events", eventsRouter);
app.use("/admin", adminRouter);
app.use(errorHandler);

const server = app.listen(port, () => {
  log.info("API listening", { port });
});

let shuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  log.warn("Graceful shutdown started", { signal });

  // Force exit if graceful shutdown takes too long (protects against hung
  // SSE connections or long-running requests during deploys).
  const forceExitTimer = setTimeout(() => {
    log.error("Graceful shutdown timed out — forcing exit");
    process.exit(1);
  }, 30_000);
  forceExitTimer.unref();

  // Stop accepting new connections.
  try {
    await new Promise<void>((resolve) => {
      server.close(() => {
        log.info("HTTP server closed — no longer accepting new connections");
        resolve();
      });
    });
  } catch (err) {
    log.error("Error closing HTTP server", { error: String(err) });
  }

  // Terminate all open SSE connections and clear their heartbeat intervals.
  closeAllSubscriptions();
  log.info("SSE subscriptions closed");

  // Disconnect Prisma (closes DB connections).
  try {
    await prisma.$disconnect();
    log.info("Prisma client disconnected");
  } catch (err) {
    log.error("Error disconnecting Prisma", { error: String(err) });
  }

  log.info("Graceful shutdown complete");
  process.exit(0);
}

process.stderr.write(`[BOOT] Registering SIGTERM/SIGINT handlers, PID=${process.pid}\n`);

process.on("SIGTERM", () => {
  process.stderr.write(`[SHUTDOWN] Received SIGTERM, PID=${process.pid}\n`);
  void gracefulShutdown("SIGTERM").catch((err) => {
    process.stderr.write(`[SHUTDOWN] Unhandled error: ${err}\n`);
    process.exit(1);
  });
});
process.stderr.write(`[BOOT] SIGTERM handler registered\n`);

process.on("SIGINT", () => {
  process.stderr.write(`[SHUTDOWN] Received SIGINT, PID=${process.pid}\n`);
  void gracefulShutdown("SIGINT").catch((err) => {
    process.stderr.write(`[SHUTDOWN] Unhandled error: ${err}\n`);
    process.exit(1);
  });
});

process.on("unhandledRejection", (reason) => {
  log.error("Unhandled promise rejection", {
    error: reason instanceof Error ? reason.stack : String(reason),
  });
  void gracefulShutdown("unhandledRejection").catch(() => process.exit(1));
});

process.on("uncaughtException", (err) => {
  log.error("Uncaught exception", { error: err.stack ?? String(err) });
  void gracefulShutdown("uncaughtException").finally(() => process.exit(1));
});
