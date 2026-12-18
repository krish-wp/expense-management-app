import type { Request, Response } from "express";
import { z } from "zod";
import { badRequest } from "../../shared/errors.js";
import { userId } from "../../shared/http.js";
import { MAX_AMOUNT_PAISE } from "../../shared/money.js";
import {
  createExpense,
  deleteExpense,
  getExpense,
  isServiceError,
  listExpenses,
  updateExpense,
} from "./service.js";

const amountSchema = z.number().int().positive().max(MAX_AMOUNT_PAISE);
const otherShareSchema = z.number().int().min(0).max(MAX_AMOUNT_PAISE);
const splitModeSchema = z.enum(["NONE", "EQUAL", "CUSTOM"]);
const createSchema = z.object({
  friendshipId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  amountPaise: amountSchema,
  paidById: z.string().min(1),
  splitMode: splitModeSchema,
  otherSharePaise: otherShareSchema.optional(),
});
const updateSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    amountPaise: amountSchema.optional(),
    paidById: z.string().min(1).optional(),
    splitMode: splitModeSchema.optional(),
    otherSharePaise: otherShareSchema.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "No fields to update" });

const listSchema = z.object({
  friendshipId: z.string().min(1),
  cursor: z.string().optional(),
  limit: z.string().regex(/^\d+$/).optional(),
});

export async function listHandler(req: Request, res: Response) {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) {
    badRequest(res, "friendshipId query required");
    return;
  }

  const result = await listExpenses(
    userId(req),
    parsed.data.friendshipId,
    parsed.data.cursor,
    parsed.data.limit ? Number(parsed.data.limit) : undefined,
  );
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ expenses: result.expenses, nextCursor: result.nextCursor });
}

export async function getHandler(req: Request, res: Response) {
  const result = await getExpense(userId(req), String(req.params.id));
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ expense: result.expense });
}

export async function createHandler(req: Request, res: Response) {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "friendshipId, title, amountPaise (>0), paidById, splitMode required");
    return;
  }

  const result = await createExpense(userId(req), parsed.data);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ expense: result.expense });
}

export async function updateHandler(req: Request, res: Response) {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    badRequest(res, "Provide title, amountPaise, paidById, splitMode, or otherSharePaise to update");
    return;
  }

  const result = await updateExpense(userId(req), String(req.params.id), parsed.data);
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ expense: result.expense });
}

export async function deleteHandler(req: Request, res: Response) {
  const result = await deleteExpense(userId(req), String(req.params.id));
  if (isServiceError(result)) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
}
