import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import {
  getUserHandler,
  searchHandler,
  updateMeHandler,
  updateUpiHandler,
} from "./controller.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get("/search", searchHandler);
usersRouter.patch("/me", updateMeHandler);
usersRouter.patch("/me/upi", updateUpiHandler);
usersRouter.get("/:id", getUserHandler);
