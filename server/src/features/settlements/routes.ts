import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { createHandler, listHandler, settleFullHandler } from "./controller.js";

export const settlementsRouter = Router();

settlementsRouter.use(requireAuth);

settlementsRouter.get("/", listHandler);
settlementsRouter.post("/", createHandler);
settlementsRouter.post("/:id/settle-full", settleFullHandler);
