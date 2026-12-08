CREATE TYPE "public"."ai_share_audience" AS ENUM('team', 'advisory');--> statement-breakpoint
CREATE TABLE "ai_conversation_share" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"audience" "ai_share_audience" NOT NULL,
	"team_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_conversation_share" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ai_conversation_share" ADD CONSTRAINT "ai_conversation_share_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversation_share" ADD CONSTRAINT "ai_conversation_share_conversation_id_ai_conversation_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."ai_conversation"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_conversation_share" ADD CONSTRAINT "ai_conversation_share_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_conversation_share_unique" ON "ai_conversation_share" USING btree ("conversation_id","audience");--> statement-breakpoint
CREATE INDEX "ai_conversation_share_team_idx" ON "ai_conversation_share" USING btree ("team_id");--> statement-breakpoint
CREATE POLICY "ai_conversation_share_tenant_isolation" ON "ai_conversation_share" AS PERMISSIVE FOR ALL TO public USING ("ai_conversation_share"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("ai_conversation_share"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);