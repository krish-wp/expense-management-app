import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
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
notificationsRouter.post("/read-all", markAllReadHandler);
notificationsRouter.post("/:id/read", markReadHandler);
notificationsRouter.delete("/:id", removeHandler);
