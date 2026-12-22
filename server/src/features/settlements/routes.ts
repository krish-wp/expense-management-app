import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  confirmHandler,
  createHandler,
  deleteHandler,
  editHandler,
  listHandler,
  rejectHandler,
  settleFullHandler,
} from "./controller.js";

export const settlementsRouter = Router();

settlementsRouter.use(requireAuth);

settlementsRouter.get("/", listHandler);
settlementsRouter.post("/", mutationLimiter, idempotencyMiddleware, createHandler);
settlementsRouter.patch("/:id/confirm", idempotencyMiddleware, confirmHandler);
settlementsRouter.patch("/:id/reject", idempotencyMiddleware, rejectHandler);
settlementsRouter.post("/:id/settle-full", idempotencyMiddleware, settleFullHandler);
settlementsRouter.put("/:id", idempotencyMiddleware, editHandler);
settlementsRouter.delete("/:id", idempotencyMiddleware, deleteHandler);
