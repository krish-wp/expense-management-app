import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  listHandler,
  generateHandler,
  revokeHandler,
  resolveHandler,
  acceptHandler,
} from "./controller.js";

export const invitationsRouter = Router();

// Public — no auth required (recipient may not be logged in yet)
invitationsRouter.get("/:token/resolve", resolveHandler);

// All other routes require authentication
invitationsRouter.use(requireAuth);

invitationsRouter.get("/", listHandler);
invitationsRouter.post("/", mutationLimiter, idempotencyMiddleware, generateHandler);
invitationsRouter.delete("/", idempotencyMiddleware, revokeHandler);
invitationsRouter.post("/:token/accept", idempotencyMiddleware, acceptHandler);
