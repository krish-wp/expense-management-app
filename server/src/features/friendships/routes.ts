import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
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
friendshipsRouter.post("/", sendHandler);
friendshipsRouter.patch("/:id", respondHandler);
friendshipsRouter.delete("/:id", removeHandler);
friendshipsRouter.delete("/:id/cancel", cancelRequestHandler);
