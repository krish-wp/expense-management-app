-- CreateEnum
CREATE TYPE "SplitMode" AS ENUM ('NONE', 'EQUAL');

-- AlterTable
ALTER TABLE "Expense" ADD COLUMN     "splitMode" "SplitMode" NOT NULL DEFAULT 'EQUAL';
