CREATE TYPE "public"."backup_status" AS ENUM('running', 'ok', 'failed');--> statement-breakpoint
CREATE TABLE "backup_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "backup_status" DEFAULT 'running' NOT NULL,
	"database_bytes" bigint,
	"files_bytes" bigint,
	"encrypted" boolean DEFAULT false NOT NULL,
	"keep_days" integer,
	"error_code" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "backup_run_started_idx" ON "backup_run" USING btree ("started_at");