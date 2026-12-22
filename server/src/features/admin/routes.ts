import { Router } from "express";
import { requireAuth } from "../../shared/http.js";
import { requireAdmin } from "../../shared/roleAccess.js";
import { mutationLimiter } from "../../shared/rateLimit.js";
import { idempotencyMiddleware } from "../../shared/idempotency.js";
import {
  deleteExpenseHandler,
  deleteFriendshipHandler,
  deleteSettlementHandler,
  listExpensesHandler,
  listFriendshipsHandler,
  listInvitationsHandler,
  listNotificationsHandler,
  listSettlementsHandler,
  listUsersHandler,
  revokeInvitationHandler,
  statsHandler,
  updateUserRoleHandler,
} from "./controller.js";

export const adminRouter = Router();

// Authenticate first, then verify the role from the database.
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/stats", statsHandler);

adminRouter.get("/users", listUsersHandler);
adminRouter.patch("/users/:id/role", mutationLimiter, idempotencyMiddleware, updateUserRoleHandler);

adminRouter.get("/friendships", listFriendshipsHandler);
adminRouter.delete("/friendships/:id", mutationLimiter, idempotencyMiddleware, deleteFriendshipHandler);

adminRouter.get("/expenses", listExpensesHandler);
adminRouter.delete("/expenses/:id", mutationLimiter, idempotencyMiddleware, deleteExpenseHandler);

adminRouter.get("/settlements", listSettlementsHandler);
adminRouter.delete("/settlements/:id", mutationLimiter, idempotencyMiddleware, deleteSettlementHandler);

adminRouter.get("/invitations", listInvitationsHandler);
adminRouter.delete("/invitations/:id", mutationLimiter, idempotencyMiddleware, revokeInvitationHandler);

adminRouter.get("/notifications", listNotificationsHandler);
