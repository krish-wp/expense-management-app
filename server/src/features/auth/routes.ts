import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import {
  changePasswordHandler,
  loginHandler,
  meHandler,
  signupHandler,
} from "./controller.js";

export const authRouter = Router();

authRouter.post("/signup", signupHandler);
authRouter.post("/login", loginHandler);
authRouter.get("/me", requireAuth, meHandler);
authRouter.patch("/password", requireAuth, changePasswordHandler);
