import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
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
settlementsRouter.post("/", createHandler);
settlementsRouter.patch("/:id/confirm", confirmHandler);
settlementsRouter.patch("/:id/reject", rejectHandler);
settlementsRouter.post("/:id/settle-full", settleFullHandler);
settlementsRouter.put("/:id", editHandler);
settlementsRouter.delete("/:id", deleteHandler);
