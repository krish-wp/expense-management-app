import type { Request, Response } from "express";
import { notFound } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { getAllBalances, getFriendshipBalance } from "./service.js";

export async function getOneHandler(req: Request, res: Response) {
  const result = await getFriendshipBalance(userId(req), String(req.params.friendshipId));
  if ("error" in result) {
    notFound(res, result.error);
    return;
  }
  res.json(result);
}

export async function getAllHandler(req: Request, res: Response) {
  res.json(await getAllBalances(userId(req)));
}
