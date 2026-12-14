import type { Request, Response } from "express";
import { notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { list, markAllRead, markRead, remove, unreadCount } from "./service.js";
import type { SerializedNotification } from "./serializer.js";

export async function listHandler(req: Request, res: Response) {
  const raw = typeof req.query.limit === "string" ? Number(req.query.limit) : NaN;
  const limit = Number.isFinite(raw) ? Math.trunc(raw) : 20;
  res.json(await list(userId(req), limit));
}

export async function unreadCountHandler(req: Request, res: Response) {
  res.json(await unreadCount(userId(req)));
}

export async function markReadHandler(req: Request, res: Response) {
  const result = await markRead(userId(req), String(req.params.id));
  if ("error" in result) {
    notFound(res, result.error);
    return;
  }
  res.json({ notification: (result as { notification: SerializedNotification }).notification });
}

export async function markAllReadHandler(req: Request, res: Response) {
  res.json(await markAllRead(userId(req)));
}

export async function removeHandler(req: Request, res: Response) {
  const result = await remove(userId(req), String(req.params.id));
  if ("error" in result) {
    notFound(res, result.error);
    return;
  }
  res.status(204).end();
}
