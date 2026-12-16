-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "clearedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Settlement" ADD COLUMN     "clearedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Expense_friendshipId_clearedAt_idx" ON "Expense"("friendshipId", "clearedAt");

-- CreateIndex
CREATE INDEX "Settlement_friendshipId_clearedAt_idx" ON "Settlement"("friendshipId", "clearedAt");
