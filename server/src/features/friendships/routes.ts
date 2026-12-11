import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { listHandler, respondHandler, sendHandler } from "./controller.js";

export const friendshipsRouter = Router();

friendshipsRouter.use(requireAuth);

friendshipsRouter.get("/", listHandler);
friendshipsRouter.post("/", sendHandler);
friendshipsRouter.patch("/:id", respondHandler);
