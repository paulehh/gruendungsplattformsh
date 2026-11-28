CREATE TYPE "public"."leads_activity_kind" AS ENUM('call', 'meeting', 'email', 'note');--> statement-breakpoint
CREATE TYPE "public"."leads_contact_kind" AS ENUM('customer', 'partner', 'investor', 'other');--> statement-breakpoint
CREATE TABLE "leads_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"kind" "leads_activity_kind" NOT NULL,
	"body" text NOT NULL,
	"happened_on" date NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads_activity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leads_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"role" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"kind" "leads_contact_kind" DEFAULT 'customer' NOT NULL,
	"stage_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"next_step" text DEFAULT '' NOT NULL,
	"next_step_on" date,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads_contact" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "leads_stage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "leads_stage" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leads_activity" ADD CONSTRAINT "leads_activity_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_activity" ADD CONSTRAINT "leads_activity_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_activity" ADD CONSTRAINT "leads_activity_contact_id_leads_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."leads_contact"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_activity" ADD CONSTRAINT "leads_activity_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_contact" ADD CONSTRAINT "leads_contact_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_contact" ADD CONSTRAINT "leads_contact_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_contact" ADD CONSTRAINT "leads_contact_stage_id_leads_stage_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."leads_stage"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_contact" ADD CONSTRAINT "leads_contact_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_stage" ADD CONSTRAINT "leads_stage_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads_stage" ADD CONSTRAINT "leads_stage_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_activity_contact_idx" ON "leads_activity" USING btree ("contact_id","happened_on");--> statement-breakpoint
CREATE INDEX "leads_contact_team_idx" ON "leads_contact" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "leads_contact_stage_idx" ON "leads_contact" USING btree ("stage_id","position");--> statement-breakpoint
CREATE INDEX "leads_stage_team_idx" ON "leads_stage" USING btree ("team_id","position");--> statement-breakpoint
CREATE POLICY "leads_activity_tenant_isolation" ON "leads_activity" AS PERMISSIVE FOR ALL TO public USING ("leads_activity"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("leads_activity"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "leads_contact_tenant_isolation" ON "leads_contact" AS PERMISSIVE FOR ALL TO public USING ("leads_contact"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("leads_contact"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "leads_stage_tenant_isolation" ON "leads_stage" AS PERMISSIVE FOR ALL TO public USING ("leads_stage"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("leads_stage"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);