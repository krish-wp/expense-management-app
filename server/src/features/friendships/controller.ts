import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest, forbidden, notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import {
  cancelRequest,
  list,
  removeFriendship,
  respond,
  sendRequest,
  getOne,
} from "./service.js";
import type { SerializedFriendship } from "./serializer.js";

const emailSchema = z.string().email().transform((e) => e.trim().toLowerCase());
const targetSchema = z.union([
  z.object({ email: emailSchema }),
  z.object({ userId: z.string().trim().min(1).max(64) }),
]);

export async function listHandler(req: Request, res: Response) {
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  res.json(await list(userId(req), status));
}

export async function getOneHandler(req: Request, res: Response) {
  const result = await getOne(userId(req), String(req.params.id));
  const errorResult = result as { status: number; error: string };
  if (errorResult.status === 404) {
    notFound(res, errorResult.error);
    return;
  }
  res.json({ friendship: (result as { friendship: SerializedFriendship }).friendship });
}

export async function sendHandler(req: Request, res: Response) {
  const parsed = targetSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "Valid email or userId required");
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

export async function removeHandler(req: Request, res: Response) {
  const result = await removeFriendship(userId(req), String(req.params.id));
  if ("error" in result) {
    if (result.status === 404) notFound(res, result.error);
    else res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}

export async function cancelRequestHandler(req: Request, res: Response) {
  const result = await cancelRequest(userId(req), String(req.params.id));
  if ("error" in result) {
    if (result.status === 404) notFound(res, result.error);
    else if (result.status === 403) forbidden(res, result.error);
    else res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}
