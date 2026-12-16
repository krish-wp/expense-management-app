import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { MAX_AMOUNT_PAISE } from "../../shared/money.js";
import {
  confirmSettlement,
  createSettlement,
  deleteSettlement,
  editSettlement,
  isServiceError,
  listSettlements,
  rejectSettlement,
  settleFull,
} from "./service.js";

const createSchema = z.object({
  payerId: z.string().min(1),
  payeeId: z.string().min(1),
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
  method: z.enum(["UPI", "CASH", "OTHER"]),
  upiRefId: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

const editSchema = z.object({
  amountPaise: z.number().int().positive().max(MAX_AMOUNT_PAISE),
});

export async function listHandler(req: Request, res: Response) {
  const friendId = typeof req.query.friendId === "string" ? req.query.friendId : undefined;
  const friendshipId =
    typeof req.query.friendshipId === "string" ? req.query.friendshipId : undefined;
  if (!friendId && !friendshipId) {
    badRequest(res, "friendId query required");
    return;
  }

  const result = await listSettlements(userId(req), { friendId, friendshipId });
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ settlements: result.settlements });
}

export async function createHandler(req: Request, res: Response) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "payerId, payeeId, amountPaise (>0), and method (UPI, CASH, OTHER) required");
    return;
  }

  const result = await createSettlement(userId(req), parsed.data);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ settlement: result.settlement });
}

export async function confirmHandler(req: Request, res: Response) {
  const settlementId = typeof req.params.id === "string" ? req.params.id : "";
  if (!settlementId) {
    badRequest(res, "Settlement id required");
    return;
  }

  const result = await confirmSettlement(userId(req), settlementId);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ settlement: result.settlement });
}

export async function rejectHandler(req: Request, res: Response) {
  const settlementId = typeof req.params.id === "string" ? req.params.id : "";
  if (!settlementId) {
    badRequest(res, "Settlement id required");
    return;
  }

  const result = await rejectSettlement(userId(req), settlementId);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ settlement: result.settlement });
}

export async function settleFullHandler(req: Request, res: Response) {
  const friendshipId = typeof req.params.id === "string" ? req.params.id : "";
  if (!friendshipId) {
    badRequest(res, "friendshipId required");
    return;
  }

  const result = await settleFull(userId(req), friendshipId);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true, netPaise: result.netPaise });
}

export async function editHandler(req: Request, res: Response) {
  const settlementId = typeof req.params.id === "string" ? req.params.id : "";
  if (!settlementId) {
    badRequest(res, "Settlement id required");
    return;
  }

  const parsed = editSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "amountPaise (>0) required");
    return;
  }

  const result = await editSettlement(
    userId(req),
    settlementId,
    parsed.data.amountPaise,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ settlement: result.settlement });
}

export async function deleteHandler(req: Request, res: Response) {
  const settlementId = typeof req.params.id === "string" ? req.params.id : "";
  if (!settlementId) {
    badRequest(res, "Settlement id required");
    return;
  }

  const result = await deleteSettlement(userId(req), settlementId);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}
