import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { listHandler, getOneHandler, respondHandler, sendHandler } from "./controller.js";

export const friendshipsRouter = Router();

friendshipsRouter.use(requireAuth);

friendshipsRouter.get("/", listHandler);
friendshipsRouter.get("/:id", getOneHandler);
friendshipsRouter.post("/", sendHandler);
friendshipsRouter.patch("/:id", respondHandler);
