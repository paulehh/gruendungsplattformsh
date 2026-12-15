CREATE TABLE "link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid,
	"task_id" uuid,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "link_one_parent" CHECK (num_nonnulls("link"."team_id", "link"."task_id") = 1),
	CONSTRAINT "link_https" CHECK ("link"."url" like 'https://%')
);
--> statement-breakpoint
ALTER TABLE "link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "crm_note_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crm_note_link_https" CHECK ("crm_note_link"."url" like 'https://%')
);
--> statement-breakpoint
ALTER TABLE "crm_note_link" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_task_id_task_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."task"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note_link" ADD CONSTRAINT "crm_note_link_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note_link" ADD CONSTRAINT "crm_note_link_note_id_crm_note_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."crm_note"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_note_link" ADD CONSTRAINT "crm_note_link_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "link_team_idx" ON "link" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "link_task_idx" ON "link" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "crm_note_link_note_idx" ON "crm_note_link" USING btree ("note_id");--> statement-breakpoint
CREATE POLICY "link_tenant_isolation" ON "link" AS PERMISSIVE FOR ALL TO public USING ("link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_note_link_tenant_isolation" ON "crm_note_link" AS PERMISSIVE FOR ALL TO public USING ("crm_note_link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_note_link"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);