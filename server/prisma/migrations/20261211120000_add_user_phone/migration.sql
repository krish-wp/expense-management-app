-- Add phone as nullable, backfill existing rows, then enforce NOT NULL + unique
ALTER TABLE "User" ADD COLUMN "phone" TEXT;

UPDATE "User" u
SET phone = v.phone
FROM (
  SELECT
    id,
    '900000' || lpad((ROW_NUMBER() OVER (ORDER BY "createdAt"))::text, 4, '0') AS phone
  FROM "User"
) v
WHERE u.id = v.id;

ALTER TABLE "User" ALTER COLUMN "phone" SET NOT NULL;

CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
