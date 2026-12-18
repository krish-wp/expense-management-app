import { Router } from "express";
import { requireAdmin } from "../../shared/roleAccess.js";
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

// All admin routes require admin role (verified from database, not JWT trust)
adminRouter.use(requireAdmin);

adminRouter.get("/stats", statsHandler);

adminRouter.get("/users", listUsersHandler);
adminRouter.patch("/users/:id/role", updateUserRoleHandler);

adminRouter.get("/friendships", listFriendshipsHandler);
adminRouter.delete("/friendships/:id", deleteFriendshipHandler);

adminRouter.get("/expenses", listExpensesHandler);
adminRouter.delete("/expenses/:id", deleteExpenseHandler);

adminRouter.get("/settlements", listSettlementsHandler);
adminRouter.delete("/settlements/:id", deleteSettlementHandler);

adminRouter.get("/invitations", listInvitationsHandler);
adminRouter.delete("/invitations/:id", revokeInvitationHandler);

adminRouter.get("/notifications", listNotificationsHandler);
