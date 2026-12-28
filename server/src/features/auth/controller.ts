import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, unauthorized } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { createLogger } from "../../shared/logger.js";
import {
  AuthError,
  changePassword,
  credentialsSchema,
  forgotPassword,
  isFailure,
  login,
  me,
  resetPassword,
  rotateRefreshToken,
  revokeSession,
  setRefreshTokenCookie,
  signup,
  signupSchema,
  sendOtp,
  verifyOtp,
  resendOtp,
} from "./service.js";

const log = createLogger("yuno-auth-controller");

export async function signupHandler(req: Request, res: Response) {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "name, email, phone, and password (min 8) required");
    return;
  }

  try {
    const result = await signup(parsed.data, res);
    if (isFailure(result)) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({
      accessToken: result.accessToken,
      refreshToken: result.rawRefreshToken,
      user: result.user,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
}

export async function loginHandler(req: Request, res: Response) {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "email and password required");
    return;
  }

  try {
    const result = await login(parsed.data, res);
    if (isFailure(result)) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      accessToken: result.accessToken,
      refreshToken: result.rawRefreshToken,
      user: result.user,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
}

export async function meHandler(req: Request, res: Response) {
  const user = await me(userId(req));
  if (!user) {
    unauthorized(res);
    return;
  }
  res.json({ user });
}

const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export async function changePasswordHandler(req: Request, res: Response) {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "currentPassword and newPassword (min 8) required");
    return;
  }
  const result = await changePassword(
    userId(req),
    parsed.data.currentPassword,
    parsed.data.newPassword,
  );
  if (isFailure(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}

const refreshSchema = z.object({});

export async function refreshHandler(req: Request, res: Response) {
  // Prefer Authorization header (works on all mobile browsers & WebViews);
  // fall back to httpOnly cookie for backwards compatibility.
  const authHeader = req.headers.authorization;
  let rawToken: string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    rawToken = authHeader.slice(7);
  } else if (req.cookies?.refresh_token) {
    rawToken = req.cookies.refresh_token;
  }
  if (!rawToken) {
    res.status(401).json({ error: "No refresh token" });
    return;
  }

  try {
    const { accessToken, rawRefreshToken } = await prismaRotateRefreshToken(rawToken);
    // Only set the cookie after the rotation transaction commits, so a
    // rolled-back rotation never leaves a stale cookie on the client.
    setRefreshTokenCookie(res, rawRefreshToken);
    res.json({ accessToken, refreshToken: rawRefreshToken });
  } catch (err) {
    if (err instanceof AuthError) {
      res.clearCookie("refresh_token", { path: "/" });
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
}

export async function logoutHandler(req: Request, res: Response) {
  // Prefer Authorization header (refresh token); fall back to httpOnly cookie.
  const authHeader = req.headers.authorization;
  let rawToken: string | undefined;
  if (authHeader?.startsWith("Bearer ")) {
    rawToken = authHeader.slice(7);
  } else if (req.cookies?.refresh_token) {
    rawToken = req.cookies.refresh_token;
  }
  if (rawToken) {
    try {
      await prismaRevokeSession(rawToken);
    } catch (err) {
      log.error("Failed to revoke session on logout", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  res.clearCookie("refresh_token", { path: "/" });
  res.status(204).end();
}

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

export async function forgotPasswordHandler(req: Request, res: Response) {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "email required");
    return;
  }

  const result = await forgotPassword(parsed.data.email);
  if (result.token) {
    res.status(result.status).json({ token: result.token });
  } else {
    res.status(result.status).json({});
  }
}

export async function resetPasswordHandler(req: Request, res: Response) {
  const parsed = resetPasswordSchema.safeParse({
    ...req.body,
    token: req.params.token,
  });
  if (!parsed.success) {
    badRequest(res, "token and newPassword required");
    return;
  }

  const result = await resetPassword(parsed.data.token, parsed.data.newPassword);
  if (isFailure(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}

const sendOtpSchema = z.object({
  phone: z.string().min(1),
  purpose: z.enum(["SIGNUP", "LOGIN", "PASSWORD_RESET"]),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(1),
  code: z.string().min(6).max(6),
  purpose: z.enum(["SIGNUP", "LOGIN", "PASSWORD_RESET"]),
});

export async function sendOtpHandler(req: Request, res: Response) {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "phone and purpose required");
    return;
  }

  const result = await sendOtp(parsed.data.phone, parsed.data.purpose);
  res.status(result.status).json(result);
}

export async function verifyOtpHandler(req: Request, res: Response) {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "phone, code, and purpose required");
    return;
  }

  const result = await verifyOtp(parsed.data.phone, parsed.data.code, parsed.data.purpose);
  res.status(result.status).json(result);
}

export async function resendOtpHandler(req: Request, res: Response) {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "phone and purpose required");
    return;
  }

  const result = await resendOtp(parsed.data.phone, parsed.data.purpose);
  res.status(result.status).json(result);
}

// Prisma is imported here to avoid circular import issues with service.ts
import { prisma } from "../../shared/prisma.js";

async function prismaRotateRefreshToken(rawToken: string): Promise<{
  accessToken: string;
  rawRefreshToken: string;
}> {
  const result = await prisma.$transaction(async (tx) => {
    return rotateRefreshToken(tx, rawToken);
  });
  if (!result.ok) {
    throw new AuthError(result.status, result.error);
  }
  return {
    accessToken: result.accessToken,
    rawRefreshToken: result.rawRefreshToken,
  };
}

async function prismaRevokeSession(rawToken: string): Promise<void> {
  return prisma.$transaction(async (tx) => {
    return revokeSession(tx, rawToken);
  });
}
