import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { list, respond, sendRequest } from "./service.js";

const emailSchema = z.string().email().transform((e) => e.trim().toLowerCase());

export async function listHandler(req: Request, res: Response) {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  res.json(await list(userId(req), status));
}

export async function sendHandler(req: Request, res: Response) {
  const parsed = emailSchema.safeParse(req.body?.email);
  if (!parsed.success) {
    badRequest(res, "Valid email required");
    return;
  }

  const result = await sendRequest(userId(req), parsed.data);
  if ("error" in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(result.status).json({ friendship: result.friendship });
}

export async function respondHandler(req: Request, res: Response) {
  const action = z.enum(["accept", "reject"]).safeParse(req.body?.action);
  if (!action.success) {
    badRequest(res, 'action must be "accept" or "reject"');
    return;
  }

  const result = await respond(userId(req), String(req.params.id), action.data);
  if ("error" in result) {
    if (result.status === 404) notFound(res, result.error);
    else res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ friendship: result.friendship });
}
