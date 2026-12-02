-- AlterTable
ALTER TABLE "users"
ADD COLUMN "password_reset_code_hash" TEXT,
ADD COLUMN "password_reset_expires_at" TIMESTAMP(3),
ADD COLUMN "password_reset_sent_at" TIMESTAMP(3),
ADD COLUMN "password_reset_attempts" INTEGER NOT NULL DEFAULT 0;
