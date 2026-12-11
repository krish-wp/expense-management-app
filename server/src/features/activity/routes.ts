import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { getActivityHandler } from "./controller.js";

export const activityRouter = Router();

activityRouter.use(requireAuth);

activityRouter.get("/:friendshipId", getActivityHandler);
