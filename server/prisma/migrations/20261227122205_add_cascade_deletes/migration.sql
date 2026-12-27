-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_addedById_fkey";

-- DropForeignKey
ALTER TABLE "Expense" DROP CONSTRAINT "Expense_paidById_fkey";

-- DropForeignKey
ALTER TABLE "Settlement" DROP CONSTRAINT "Settlement_addedById_fkey";

-- DropForeignKey
ALTER TABLE "Settlement" DROP CONSTRAINT "Settlement_payeeId_fkey";

-- DropForeignKey
ALTER TABLE "Settlement" DROP CONSTRAINT "Settlement_payerId_fkey";

-- CreateTable
CREATE TABLE "IdempotencyKey" (
    "key" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "responseBody" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdempotencyKey_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "IdempotencyKey_expiresAt_idx" ON "IdempotencyKey"("expiresAt");

-- CreateIndex
CREATE INDEX "User_phone_idx" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_paidById_fkey" FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_payeeId_fkey" FOREIGN KEY ("payeeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Settlement" ADD CONSTRAINT "Settlement_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "idx_expense_cleared_at" RENAME TO "Expense_clearedAt_idx";

-- RenameIndex
ALTER INDEX "idx_expense_friendship_cleared_created_desc" RENAME TO "Expense_friendshipId_clearedAt_createdAt_idx";

-- RenameIndex
ALTER INDEX "idx_friendship_status_created_desc" RENAME TO "Friendship_status_createdAt_idx";

-- RenameIndex
ALTER INDEX "idx_friendship_status_user1_user2" RENAME TO "Friendship_status_user1Id_user2Id_idx";

-- RenameIndex
ALTER INDEX "idx_invitation_inviter_revoked_expires" RENAME TO "Invitation_inviterId_revokedAt_expiresAt_idx";

-- RenameIndex
ALTER INDEX "idx_notification_read_at" RENAME TO "Notification_readAt_idx";

-- RenameIndex
ALTER INDEX "idx_notification_read_at_created_desc" RENAME TO "Notification_readAt_createdAt_idx";

-- RenameIndex
ALTER INDEX "idx_settlement_friendship_cleared_created_id_desc" RENAME TO "Settlement_friendshipId_clearedAt_createdAt_id_idx";

-- RenameIndex
ALTER INDEX "idx_settlement_friendship_cleared_status" RENAME TO "Settlement_friendshipId_clearedAt_status_idx";

-- RenameIndex
ALTER INDEX "idx_user_role" RENAME TO "User_role_idx";
