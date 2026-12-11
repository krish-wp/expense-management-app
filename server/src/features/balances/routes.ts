import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { getAllHandler, getOneHandler } from "./controller.js";

export const balancesRouter = Router();

balancesRouter.use(requireAuth);

balancesRouter.get("/", getAllHandler);
balancesRouter.get("/:friendshipId", getOneHandler);
