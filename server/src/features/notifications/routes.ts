import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  listHandler,
  markAllReadHandler,
  markReadHandler,
  removeHandler,
  unreadCountHandler,
} from "./controller.js";

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get("/", listHandler);
notificationsRouter.get("/unread-count", unreadCountHandler);
notificationsRouter.post("/read-all", idempotencyMiddleware, markAllReadHandler);
notificationsRouter.post("/:id/read", idempotencyMiddleware, markReadHandler);
notificationsRouter.delete("/:id", idempotencyMiddleware, removeHandler);
