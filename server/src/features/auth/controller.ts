import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, unauthorized } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import {
  changePassword,
  credentialsSchema,
  isFailure,
  login,
  me,
  signup,
} from "./service.js";

export async function signupHandler(req: Request, res: Response) {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success || !parsed.data.name || !parsed.data.phone) {
    badRequest(res, "name, email, phone, and password (min 6) required");
    return;
  }

  const result = await signup({
    ...parsed.data,
    name: parsed.data.name,
    phone: parsed.data.phone,
  });
  if (isFailure(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(result.status).json({ token: result.token, user: result.user });
}

export async function loginHandler(req: Request, res: Response) {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "email and password required");
    return;
  }

  const result = await login(parsed.data);
  if (isFailure(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ token: result.token, user: result.user });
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
  newPassword: z.string().min(6),
});

export async function changePasswordHandler(req: Request, res: Response) {
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "currentPassword and newPassword (min 6) required");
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
