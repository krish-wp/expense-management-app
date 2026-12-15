-- AlterEnum
ALTER TYPE "SplitMode" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "otherSharePaise" INTEGER;
