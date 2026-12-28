-- Partial indexes for hot active-row queries (Prisma schema cannot express WHERE predicates).

-- Active expenses list (keyset pagination) and balance calculation
CREATE INDEX IF NOT EXISTS idx_expense_active_friendship_created_id_desc
  ON "Expense"("friendshipId", "createdAt" DESC, "id" DESC)
  WHERE "clearedAt" IS NULL;

-- Active settlements list and balance calculation
CREATE INDEX IF NOT EXISTS idx_settlement_active_friendship_id_desc
  ON "Settlement"("friendshipId", "id" DESC)
  WHERE "clearedAt" IS NULL;

-- Active settlements filtered by status (settleFull & admin stats)
CREATE INDEX IF NOT EXISTS idx_settlement_active_friendship_status
  ON "Settlement"("friendshipId", "status")
  WHERE "clearedAt" IS NULL;

-- Unread notifications per user (unread count & mark-all-read)
CREATE INDEX IF NOT EXISTS idx_notification_unread_user_created_desc
  ON "Notification"("userId", "createdAt" DESC)
  WHERE "readAt" IS NULL;

-- Active (non-revoked) invitations per inviter
CREATE INDEX IF NOT EXISTS idx_invitation_active_inviter_expires
  ON "Invitation"("inviterId", "expiresAt")
  WHERE "revokedAt" IS NULL;
