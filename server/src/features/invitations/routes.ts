import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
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
invitationsRouter.post("/", mutationLimiter, generateHandler);
invitationsRouter.delete("/", revokeHandler);
invitationsRouter.post("/:token/accept", acceptHandler);
