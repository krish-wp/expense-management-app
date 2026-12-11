import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { createHandler, deleteHandler, listHandler, updateHandler } from "./controller.js";

export const expensesRouter = Router();

expensesRouter.use(requireAuth);

expensesRouter.get("/", listHandler);
expensesRouter.post("/", createHandler);
expensesRouter.patch("/:id", updateHandler);
expensesRouter.delete("/:id", deleteHandler);
