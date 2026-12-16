-- CreateEnum
CREATE TYPE "SettlementMethod" AS ENUM ('UPI', 'CASH', 'OTHER');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "upiId" TEXT;

-- Rename existing settlement participant columns without losing history.
ALTER TABLE "Settlement" RENAME COLUMN "fromUserId" TO "payerId";
ALTER TABLE "Settlement" RENAME COLUMN "toUserId" TO "payeeId";

ALTER TABLE "Settlement" RENAME CONSTRAINT "Settlement_fromUserId_fkey" TO "Settlement_payerId_fkey";
ALTER TABLE "Settlement" RENAME CONSTRAINT "Settlement_toUserId_fkey" TO "Settlement_payeeId_fkey";

-- Add settlement lifecycle fields. Legacy rows were immediate balance reductions,
-- so backfill them as CONFIRMED before leaving the default as PENDING for new rows.
ALTER TABLE "Settlement" ADD COLUMN "method" "SettlementMethod" NOT NULL DEFAULT 'OTHER';
ALTER TABLE "Settlement" ADD COLUMN "status" "SettlementStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "Settlement" ADD COLUMN "upiRefId" TEXT;
ALTER TABLE "Settlement" ADD COLUMN "note" TEXT;
ALTER TABLE "Settlement" ADD COLUMN "confirmedAt" TIMESTAMP(3);

UPDATE "Settlement"
SET "status" = 'CONFIRMED',
    "confirmedAt" = "createdAt";

ALTER TABLE "Settlement" ALTER COLUMN "method" DROP DEFAULT;
