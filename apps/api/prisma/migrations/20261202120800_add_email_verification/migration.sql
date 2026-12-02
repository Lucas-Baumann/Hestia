-- AlterTable
ALTER TABLE "users"
ADD COLUMN "email_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "email_verification_code_hash" TEXT,
ADD COLUMN "email_verification_expires_at" TIMESTAMP(3),
ADD COLUMN "email_verification_sent_at" TIMESTAMP(3),
ADD COLUMN "email_verification_attempts" INTEGER NOT NULL DEFAULT 0;
