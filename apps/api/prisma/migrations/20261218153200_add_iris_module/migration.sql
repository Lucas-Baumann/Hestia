-- AlterTable
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

-- CreateEnum
CREATE TYPE "IrisItemScope" AS ENUM ('PERSONAL', 'SHARED');
CREATE TYPE "IrisCalendarItemKind" AS ENUM ('TIME_BLOCK', 'EVENT', 'REMINDER');
CREATE TYPE "IrisCalendarItemStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "IrisRecurrenceType" AS ENUM ('NONE', 'DAILY', 'WEEKDAYS', 'WEEKLY', 'MONTHLY');
CREATE TYPE "IrisDayPeriod" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING', 'ANYTIME');
CREATE TYPE "IrisRoutineCompletionMode" AS ENUM ('PER_USER', 'SHARED_ONCE');
CREATE TYPE "IrisCheckinStatus" AS ENUM ('DONE', 'SKIPPED');
CREATE TYPE "IrisItemSource" AS ENUM ('IRIS', 'HESTIA', 'APOLO', 'GOOGLE_CALENDAR', 'APPLE_CALENDAR', 'ICS_IMPORT');

-- CreateTable
CREATE TABLE "iris_categories" (
    "id" UUID NOT NULL,
    "scope" "IrisItemScope" NOT NULL DEFAULT 'PERSONAL',
    "user_id" UUID NOT NULL,
    "household_id" UUID,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#0EA5E9',
    "icon" TEXT NOT NULL DEFAULT 'calendar',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iris_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iris_calendar_items" (
    "id" UUID NOT NULL,
    "scope" "IrisItemScope" NOT NULL DEFAULT 'PERSONAL',
    "user_id" UUID NOT NULL,
    "household_id" UUID,
    "category_id" UUID,
    "kind" "IrisCalendarItemKind" NOT NULL DEFAULT 'TIME_BLOCK',
    "title" TEXT NOT NULL,
    "description" TEXT,
    "location" TEXT,
    "status" "IrisCalendarItemStatus" NOT NULL DEFAULT 'PENDING',
    "all_day" BOOLEAN NOT NULL DEFAULT false,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "local_date" TEXT,
    "recurrence_type" "IrisRecurrenceType" NOT NULL DEFAULT 'NONE',
    "recurrence_interval" INTEGER NOT NULL DEFAULT 1,
    "recurrence_days_of_week" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "recurrence_day_of_month" INTEGER,
    "recurrence_until" TIMESTAMP(3),
    "reminder_minutes_before" INTEGER,
    "source" "IrisItemSource" NOT NULL DEFAULT 'IRIS',
    "external_id" TEXT,
    "external_metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iris_calendar_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iris_calendar_item_overrides" (
    "id" UUID NOT NULL,
    "calendar_item_id" UUID NOT NULL,
    "occurrence_date" TEXT NOT NULL,
    "title" TEXT,
    "description" TEXT,
    "start_at" TIMESTAMP(3),
    "end_at" TIMESTAMP(3),
    "status" "IrisCalendarItemStatus",
    "is_cancelled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iris_calendar_item_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iris_routines" (
    "id" UUID NOT NULL,
    "scope" "IrisItemScope" NOT NULL DEFAULT 'PERSONAL',
    "user_id" UUID NOT NULL,
    "household_id" UUID,
    "category_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "period" "IrisDayPeriod" NOT NULL DEFAULT 'ANYTIME',
    "scheduled_time" TEXT,
    "duration_minutes" INTEGER,
    "completion_mode" "IrisRoutineCompletionMode" NOT NULL DEFAULT 'PER_USER',
    "recurrence_type" "IrisRecurrenceType" NOT NULL DEFAULT 'DAILY',
    "recurrence_days_of_week" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "recurrence_day_of_month" INTEGER,
    "reminder_minutes_before" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iris_routines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iris_routine_checkins" (
    "id" UUID NOT NULL,
    "routine_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "local_date" TEXT NOT NULL,
    "status" "IrisCheckinStatus" NOT NULL DEFAULT 'DONE',
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iris_routine_checkins_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iris_categories_user_id_scope_idx" ON "iris_categories"("user_id", "scope");
CREATE INDEX "iris_categories_household_id_idx" ON "iris_categories"("household_id");
CREATE INDEX "iris_calendar_items_user_id_start_at_end_at_idx" ON "iris_calendar_items"("user_id", "start_at", "end_at");
CREATE INDEX "iris_calendar_items_household_id_start_at_end_at_idx" ON "iris_calendar_items"("household_id", "start_at", "end_at");
CREATE INDEX "iris_calendar_items_source_external_id_idx" ON "iris_calendar_items"("source", "external_id");
CREATE UNIQUE INDEX "iris_calendar_item_overrides_calendar_item_id_occurrence_da_key" ON "iris_calendar_item_overrides"("calendar_item_id", "occurrence_date");
CREATE INDEX "iris_routines_user_id_active_idx" ON "iris_routines"("user_id", "active");
CREATE INDEX "iris_routines_household_id_active_idx" ON "iris_routines"("household_id", "active");
CREATE INDEX "iris_routine_checkins_routine_id_local_date_idx" ON "iris_routine_checkins"("routine_id", "local_date");
CREATE UNIQUE INDEX "iris_routine_checkins_routine_id_user_id_local_date_key" ON "iris_routine_checkins"("routine_id", "user_id", "local_date");

-- AddForeignKey
ALTER TABLE "iris_categories" ADD CONSTRAINT "iris_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_categories" ADD CONSTRAINT "iris_categories_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_calendar_items" ADD CONSTRAINT "iris_calendar_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_calendar_items" ADD CONSTRAINT "iris_calendar_items_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_calendar_items" ADD CONSTRAINT "iris_calendar_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "iris_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "iris_calendar_item_overrides" ADD CONSTRAINT "iris_calendar_item_overrides_calendar_item_id_fkey" FOREIGN KEY ("calendar_item_id") REFERENCES "iris_calendar_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_routines" ADD CONSTRAINT "iris_routines_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_routines" ADD CONSTRAINT "iris_routines_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_routines" ADD CONSTRAINT "iris_routines_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "iris_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "iris_routine_checkins" ADD CONSTRAINT "iris_routine_checkins_routine_id_fkey" FOREIGN KEY ("routine_id") REFERENCES "iris_routines"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iris_routine_checkins" ADD CONSTRAINT "iris_routine_checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
