import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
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
settlementsRouter.post("/", mutationLimiter, createHandler);
settlementsRouter.patch("/:id/confirm", confirmHandler);
settlementsRouter.patch("/:id/reject", rejectHandler);
settlementsRouter.post("/:id/settle-full", settleFullHandler);
settlementsRouter.put("/:id", editHandler);
settlementsRouter.delete("/:id", deleteHandler);
