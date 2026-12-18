-- Add Role enum and role field to User
CREATE TYPE "Role" AS ENUM ('ADMIN', 'USER');

ALTER TABLE "User" ADD COLUMN "role" "Role" NOT NULL DEFAULT 'USER';
