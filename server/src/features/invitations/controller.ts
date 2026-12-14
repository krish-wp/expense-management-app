import type { Request, Response } from "express";
import { badRequest, notFound, conflict } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import {
  generateInvitation,
  getActiveInvitation,
  revokeInvitation,
  resolveInvitation,
  acceptInvitation,
} from "./service.js";

export async function listHandler(req: Request, res: Response) {
  const invitation = await getActiveInvitation(userId(req));
  res.json({ invitation });
}

export async function generateHandler(req: Request, res: Response) {
  const result = await generateInvitation(userId(req));
  res.status(201).json({ invitation: result });
}

export async function revokeHandler(req: Request, res: Response) {
  await revokeInvitation(userId(req));
  res.status(200).json({ ok: true });
}

export async function resolveHandler(req: Request, res: Response) {
  const result = await resolveInvitation(String(req.params.token));
  if ("error" in result) {
    if (result.status === 410) {
      res.status(410).json({ error: result.error });
    } else {
      notFound(res, result.error);
    }
    return;
  }
  res.json({ valid: true, inviter: result.inviter });
}

export async function acceptHandler(req: Request, res: Response) {
  const result = await acceptInvitation(String(req.params.token), userId(req));
  if ("error" in result) {
    switch (result.status) {
      case 400:
        badRequest(res, result.error);
        return;
      case 409:
        conflict(res, result.error);
        return;
      case 410:
        res.status(410).json({ error: result.error });
        return;
      default:
        notFound(res, result.error);
        return;
    }
  }
  res.json({
    friendshipId: result.friendshipId,
    inviterId: result.inviterId,
    recipientId: result.recipientId,
  });
}
