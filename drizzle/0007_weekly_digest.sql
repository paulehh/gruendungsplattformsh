CREATE TABLE "crm_digest_delivery" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"week" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_digest_delivery" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "crm_digest_opt_out" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_digest_opt_out" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crm_digest_delivery" ADD CONSTRAINT "crm_digest_delivery_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_digest_delivery" ADD CONSTRAINT "crm_digest_delivery_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_digest_opt_out" ADD CONSTRAINT "crm_digest_opt_out_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_digest_opt_out" ADD CONSTRAINT "crm_digest_opt_out_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "crm_digest_delivery_unique" ON "crm_digest_delivery" USING btree ("organization_id","user_id","week");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_digest_opt_out_unique" ON "crm_digest_opt_out" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE POLICY "crm_digest_delivery_tenant_isolation" ON "crm_digest_delivery" AS PERMISSIVE FOR ALL TO public USING ("crm_digest_delivery"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_digest_delivery"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_digest_opt_out_tenant_isolation" ON "crm_digest_opt_out" AS PERMISSIVE FOR ALL TO public USING ("crm_digest_opt_out"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_digest_opt_out"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);