import "dotenv/config";
import compression from "compression";
import cors from "cors";
import express from "express";
import { prisma } from "./shared/prisma.js";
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
import { adminRouter } from "./features/admin/routes.js";
import { errorHandler } from "./shared/errors.js";

const app = express();
const port = Number(process.env.PORT) || 3001;

const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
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
  console.log(`API listening on http://localhost:${port}`);
});

let shuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  process.stderr.write(`[SHUTDOWN] gracefulShutdown started: ${signal}\n`);

  // Force exit if graceful shutdown takes too long (protects against hung
  // SSE connections or long-running requests during deploys).
  const forceExitTimer = setTimeout(() => {
    process.stderr.write("[SHUTDOWN] Timed out, forcing exit 1\n");
    process.exit(1);
  }, 30_000);
  forceExitTimer.unref();

  // Stop accepting new connections.
  try {
    await new Promise<void>((resolve) => {
      server.close(() => {
        process.stderr.write("[SHUTDOWN] HTTP server closed\n");
        resolve();
      });
    });
  } catch (err) {
    process.stderr.write(`[SHUTDOWN] Error closing HTTP server: ${err}\n`);
  }

  // Disconnect Prisma (closes DB connections).
  try {
    await prisma.$disconnect();
    process.stderr.write("[SHUTDOWN] Prisma client disconnected\n");
  } catch (err) {
    process.stderr.write(`[SHUTDOWN] Error disconnecting Prisma: ${err}\n`);
  }

  process.stderr.write("[SHUTDOWN] Graceful shutdown complete, exiting 0\n");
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
