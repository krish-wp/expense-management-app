import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  listHandler,
  getOneHandler,
  respondHandler,
  removeHandler,
  sendHandler,
  cancelRequestHandler,
} from "./controller.js";

export const friendshipsRouter = Router();

friendshipsRouter.use(requireAuth);

friendshipsRouter.get("/", listHandler);
friendshipsRouter.get("/:id", getOneHandler);
friendshipsRouter.post("/", mutationLimiter, idempotencyMiddleware, sendHandler);
friendshipsRouter.patch("/:id", idempotencyMiddleware, respondHandler);
friendshipsRouter.delete("/:id", idempotencyMiddleware, removeHandler);
friendshipsRouter.delete("/:id/cancel", idempotencyMiddleware, cancelRequestHandler);
