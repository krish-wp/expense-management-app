import type { Request, Response } from "express";
import { badRequest, notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { getActivity } from "./service.js";

export async function getActivityHandler(req: Request, res: Response) {
  const cursor = typeof req.query.cursor === "string" ? req.query.cursor : undefined;
  const rawLimit = typeof req.query.limit === "string" ? req.query.limit : undefined;
  if (rawLimit !== undefined && !/^\d+$/.test(rawLimit)) {
    badRequest(res, "Invalid limit query parameter");
    return;
  }

  const result = await getActivity(userId(req), String(req.params.friendshipId), {
    cursor,
    limit: rawLimit ? Number(rawLimit) : undefined,
  });
  if ("error" in result) {
    if (result.status === 400) badRequest(res, result.error);
    else notFound(res, result.error);
    return;
  }
  res.json(result);
}
