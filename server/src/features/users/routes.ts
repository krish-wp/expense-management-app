import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { searchHandler } from "./controller.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get("/search", searchHandler);
