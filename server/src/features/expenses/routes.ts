import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  createHandler,
  deleteHandler,
  getHandler,
  listHandler,
  updateHandler,
} from "./controller.js";

export const expensesRouter = Router();

expensesRouter.use(requireAuth);

expensesRouter.get("/", listHandler);
expensesRouter.post("/", mutationLimiter, idempotencyMiddleware, createHandler);
expensesRouter.get("/:id", getHandler);
expensesRouter.patch("/:id", idempotencyMiddleware, updateHandler);
expensesRouter.delete("/:id", idempotencyMiddleware, deleteHandler);
