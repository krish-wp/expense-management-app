import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { requireAuth } from "../../shared/http.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  changePasswordHandler,
  forgotPasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
  resetPasswordHandler,
  resendOtpHandler,
  sendOtpHandler,
  signupHandler,
  verifyOtpHandler,
} from "./controller.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Refresh tokens are short-lived (15m) and rotated with reuse detection,
// so legitimate multi-tab usage can trigger multiple refreshes. Allow a
// higher limit than login/signup to avoid false positives.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { error: "Too many refresh attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

authRouter.post("/signup", authLimiter, idempotencyMiddleware, signupHandler);
authRouter.post("/login", authLimiter, idempotencyMiddleware, loginHandler);
authRouter.post("/forgot-password", authLimiter, forgotPasswordHandler);
authRouter.post("/reset-password/:token", authLimiter, resetPasswordHandler);
authRouter.post("/refresh", refreshLimiter, refreshHandler);
authRouter.post("/logout", authLimiter, logoutHandler);
authRouter.post("/send-otp", authLimiter, sendOtpHandler);
authRouter.post("/verify-otp", authLimiter, verifyOtpHandler);
authRouter.post("/resend-otp", authLimiter, resendOtpHandler);
authRouter.get("/me", requireAuth, meHandler);
authRouter.patch("/password", requireAuth, idempotencyMiddleware, changePasswordHandler);
