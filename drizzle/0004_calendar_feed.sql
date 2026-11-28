CREATE TABLE "crm_calendar_feed" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "crm_calendar_feed" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "crm_calendar_feed" ADD CONSTRAINT "crm_calendar_feed_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_calendar_feed" ADD CONSTRAINT "crm_calendar_feed_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "crm_calendar_feed_user_unique" ON "crm_calendar_feed" USING btree ("organization_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "crm_calendar_feed_token_unique" ON "crm_calendar_feed" USING btree ("token_hash");--> statement-breakpoint
CREATE POLICY "crm_calendar_feed_tenant_isolation" ON "crm_calendar_feed" AS PERMISSIVE FOR ALL TO public USING ("crm_calendar_feed"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("crm_calendar_feed"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "crm_calendar_feed_token_lookup" ON "crm_calendar_feed" AS PERMISSIVE FOR SELECT TO public USING ("crm_calendar_feed"."token_hash" = nullif(current_setting('app.feed_token_hash', true), ''));