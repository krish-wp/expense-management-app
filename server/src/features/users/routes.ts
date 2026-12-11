import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { searchHandler, updateMeHandler } from "./controller.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get("/search", searchHandler);
usersRouter.patch("/me", updateMeHandler);
