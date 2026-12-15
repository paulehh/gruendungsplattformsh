CREATE TABLE "team_module" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"module_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_module" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "team_module" ADD CONSTRAINT "team_module_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_module" ADD CONSTRAINT "team_module_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "team_module_unique" ON "team_module" USING btree ("team_id","module_id");--> statement-breakpoint
CREATE POLICY "team_module_tenant_isolation" ON "team_module" AS PERMISSIVE FOR ALL TO public USING ("team_module"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("team_module"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);