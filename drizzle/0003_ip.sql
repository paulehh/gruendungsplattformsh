CREATE TYPE "public"."ip_right_kind" AS ENUM('patent', 'utility_model', 'trademark', 'design');--> statement-breakpoint
CREATE TYPE "public"."ip_right_status" AS ENUM('idea', 'in_preparation', 'filed', 'published', 'granted', 'rejected', 'withdrawn', 'lapsed');--> statement-breakpoint
CREATE TABLE "ip_deadline" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"right_id" uuid NOT NULL,
	"title" text NOT NULL,
	"due_date" date NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"reminder_days" integer[] DEFAULT '{30,7}'::integer[] NOT NULL,
	"done" boolean DEFAULT false NOT NULL,
	"done_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ip_deadline" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ip_deadline_reminder" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"deadline_id" uuid NOT NULL,
	"days_before" integer NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ip_deadline_reminder_stage_key" UNIQUE("deadline_id","days_before")
);
--> statement-breakpoint
ALTER TABLE "ip_deadline_reminder" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ip_document" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"right_id" uuid NOT NULL,
	"name" text NOT NULL,
	"file_key" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"uploaded_by" uuid,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ip_document" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ip_right" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"kind" "ip_right_kind" NOT NULL,
	"title" text NOT NULL,
	"status" "ip_right_status" DEFAULT 'idea' NOT NULL,
	"applicant" text DEFAULT '' NOT NULL,
	"office" text DEFAULT '' NOT NULL,
	"application_number" text DEFAULT '' NOT NULL,
	"filing_date" date,
	"priority_date" date,
	"publication_date" date,
	"grant_date" date,
	"costs_total" numeric(12, 2),
	"notes" text DEFAULT '' NOT NULL,
	"fto_notes" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ip_right" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ip_deadline" ADD CONSTRAINT "ip_deadline_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_deadline" ADD CONSTRAINT "ip_deadline_right_id_ip_right_id_fk" FOREIGN KEY ("right_id") REFERENCES "public"."ip_right"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_deadline" ADD CONSTRAINT "ip_deadline_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_deadline_reminder" ADD CONSTRAINT "ip_deadline_reminder_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_deadline_reminder" ADD CONSTRAINT "ip_deadline_reminder_deadline_id_ip_deadline_id_fk" FOREIGN KEY ("deadline_id") REFERENCES "public"."ip_deadline"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_document" ADD CONSTRAINT "ip_document_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_document" ADD CONSTRAINT "ip_document_right_id_ip_right_id_fk" FOREIGN KEY ("right_id") REFERENCES "public"."ip_right"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_document" ADD CONSTRAINT "ip_document_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_right" ADD CONSTRAINT "ip_right_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_right" ADD CONSTRAINT "ip_right_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_right" ADD CONSTRAINT "ip_right_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ip_deadline_due_idx" ON "ip_deadline" USING btree ("organization_id","due_date");--> statement-breakpoint
CREATE INDEX "ip_deadline_right_idx" ON "ip_deadline" USING btree ("right_id");--> statement-breakpoint
CREATE INDEX "ip_document_right_idx" ON "ip_document" USING btree ("right_id");--> statement-breakpoint
CREATE INDEX "ip_right_team_idx" ON "ip_right" USING btree ("organization_id","team_id");--> statement-breakpoint
CREATE POLICY "ip_deadline_tenant_isolation" ON "ip_deadline" AS PERMISSIVE FOR ALL TO public USING ("ip_deadline"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ip_deadline"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ip_deadline_reminder_tenant_isolation" ON "ip_deadline_reminder" AS PERMISSIVE FOR ALL TO public USING ("ip_deadline_reminder"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ip_deadline_reminder"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ip_document_tenant_isolation" ON "ip_document" AS PERMISSIVE FOR ALL TO public USING ("ip_document"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ip_document"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "ip_right_tenant_isolation" ON "ip_right" AS PERMISSIVE FOR ALL TO public USING ("ip_right"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ip_right"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);