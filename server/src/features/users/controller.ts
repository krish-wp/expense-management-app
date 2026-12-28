import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { parseUpiId } from "../../shared/upi.js";
import { normalizePhone } from "../auth/service.js";
import { getUserById, searchByEmail, updateMe, updateUpi } from "./service.js";

const emailSchema = z.string().email().transform((e) => e.trim().toLowerCase());

const updateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().min(1).max(20).optional(),
});

const upiSchema = z.object({
  upiId: z.string().nullable(),
});

export async function searchHandler(req: Request, res: Response) {
  const parsed = emailSchema.safeParse(req.query.email);
  if (!parsed.success) {
    badRequest(res, "Valid email query required");
    return;
  }

  res.json(await searchByEmail(userId(req), parsed.data));
}

export async function getUserHandler(req: Request, res: Response) {
  const result = await getUserById(userId(req), String(req.params.id));
  if (result.status === 404) {
    notFound(res, result.error);
    return;
  }
  res.json({ user: result.user });
}

export async function updateMeHandler(req: Request, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "name or phone required");
    return;
  }
  if (parsed.data.name === undefined && parsed.data.phone === undefined) {
    badRequest(res, "name or phone required");
    return;
  }

  let phone: string | undefined;
  if (parsed.data.phone !== undefined) {
    const normalized = normalizePhone(parsed.data.phone);
    if (!normalized) {
      badRequest(res, "Enter a valid 10-digit mobile number");
      return;
    }
    phone = normalized;
  }

  const result = await updateMe(userId(req), {
    name: parsed.data.name,
    phone,
  });
  if ("error" in result) {
    conflict(res, result.error);
    return;
  }

  res.json({ user: result.user });
}

export async function updateUpiHandler(req: Request, res: Response) {
  const parsed = upiSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "upiId required (use null or empty string to clear)");
    return;
  }

  const upi = parseUpiId(parsed.data.upiId);
  if (!upi.ok) {
    badRequest(res, upi.error);
    return;
  }

  const result = await updateUpi(userId(req), upi.upiId);
  res.json({ user: result.user });
}
