import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { searchByEmail } from "./service.js";

const emailSchema = z.string().email().transform((e) => e.trim().toLowerCase());

export async function searchHandler(req: Request, res: Response) {
  const parsed = emailSchema.safeParse(req.query.email);
  if (!parsed.success) {
    badRequest(res, "Valid email query required");
    return;
  }

  res.json(await searchByEmail(userId(req), parsed.data));
}
