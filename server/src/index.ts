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

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
