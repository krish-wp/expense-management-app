-- Add failed login attempt tracking and account lockout to User
ALTER TABLE "User" ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "lockUntil" TIMESTAMP(3);
