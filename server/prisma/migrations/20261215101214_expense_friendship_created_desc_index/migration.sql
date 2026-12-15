-- DropIndex
DROP INDEX "Expense_friendshipId_idx";

-- CreateIndex
CREATE INDEX "Expense_friendshipId_createdAt_idx" ON "Expense"("friendshipId", "createdAt" DESC);
