import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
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
expensesRouter.post("/", mutationLimiter, createHandler);
expensesRouter.get("/:id", getHandler);
expensesRouter.patch("/:id", updateHandler);
expensesRouter.delete("/:id", deleteHandler);
