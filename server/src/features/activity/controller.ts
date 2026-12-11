import type { Request, Response } from "express";
import { notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { getActivity } from "./service.js";

export async function getActivityHandler(req: Request, res: Response) {
  const result = await getActivity(userId(req), String(req.params.friendshipId));
  if ("error" in result) {
    notFound(res, result.error);
    return;
  }
  res.json(result);
}
