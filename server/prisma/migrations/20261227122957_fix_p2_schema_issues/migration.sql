/*
  Warnings:

  - The `purpose` column on the `OTP` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('SIGNUP', 'LOGIN', 'PASSWORD_RESET');

-- DropIndex
DROP INDEX "Invitation_tokenHash_idx";

-- DropIndex
DROP INDEX "Invitation_token_idx";

-- DropIndex
DROP INDEX "User_phone_idx";

-- AlterTable
ALTER TABLE "OTP" DROP COLUMN "purpose",
ADD COLUMN     "purpose" "OtpPurpose" NOT NULL DEFAULT 'LOGIN';

-- CreateIndex
CREATE INDEX "OTP_phone_purpose_idx" ON "OTP"("phone", "purpose");
