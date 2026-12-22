-- P1.4: Expense list pagination — filter on clearedAt + order by createdAt
CREATE INDEX idx_expense_friendship_cleared_created_desc
  ON "Expense"("friendshipId", "clearedAt", "createdAt" DESC);

-- P2.2 / P3.5: Admin expense counts and listing by clearedAt
CREATE INDEX idx_expense_cleared_at
  ON "Expense"("clearedAt");

-- P1.1 / P1.3: Settlement list pagination + activity confirmed settlements
CREATE INDEX idx_settlement_friendship_cleared_created_id_desc
  ON "Settlement"("friendshipId", "clearedAt", "createdAt" DESC, "id" DESC);

-- P1.2 / P2.1: settleFull balance-cap + admin stats by status
CREATE INDEX idx_settlement_friendship_cleared_status
  ON "Settlement"("friendshipId", "clearedAt", "status");

-- P1.5 / P2.4 / P3.2: Friendship list by status + user pair
CREATE INDEX idx_friendship_status_user1_user2
  ON "Friendship"("status", "user1Id", "user2Id");

-- P3.2: Admin friendship listing ordered by createdAt
CREATE INDEX idx_friendship_status_created_desc
  ON "Friendship"("status", "createdAt" DESC);

-- P1.6 / P2.5: generateInvitation + getActiveInvitation
CREATE INDEX idx_invitation_inviter_revoked_expires
  ON "Invitation"("inviterId", "revokedAt", "expiresAt");

-- P2.3: Admin role count
CREATE INDEX idx_user_role
  ON "User"("role");

-- P2.7 / P3.4: Admin unread count + notification listing
CREATE INDEX idx_notification_read_at
  ON "Notification"("readAt");

CREATE INDEX idx_notification_read_at_created_desc
  ON "Notification"("readAt", "createdAt" DESC);
