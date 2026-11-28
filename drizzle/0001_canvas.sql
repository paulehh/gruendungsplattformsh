CREATE TYPE "public"."canvas_kind" AS ENUM('business_model', 'lean', 'value_proposition');--> statement-breakpoint
CREATE TYPE "public"."canvas_version_source" AS ENUM('manual', 'before_restore');--> statement-breakpoint
CREATE TABLE "canvas_board" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"kind" "canvas_kind" DEFAULT 'business_model' NOT NULL,
	"state" "bytea" NOT NULL,
	"content" jsonb NOT NULL,
	"note_count" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid
);
--> statement-breakpoint
ALTER TABLE "canvas_board" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "canvas_comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"board_id" uuid NOT NULL,
	"field" text NOT NULL,
	"body" text NOT NULL,
	"author_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid
);
--> statement-breakpoint
ALTER TABLE "canvas_comment" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "canvas_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"board_id" uuid NOT NULL,
	"name" text NOT NULL,
	"source" "canvas_version_source" DEFAULT 'manual' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"note_count" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "canvas_version" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "canvas_board" ADD CONSTRAINT "canvas_board_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_board" ADD CONSTRAINT "canvas_board_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_board" ADD CONSTRAINT "canvas_board_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_comment" ADD CONSTRAINT "canvas_comment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_comment" ADD CONSTRAINT "canvas_comment_board_id_canvas_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "public"."canvas_board"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_comment" ADD CONSTRAINT "canvas_comment_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_comment" ADD CONSTRAINT "canvas_comment_resolved_by_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_version" ADD CONSTRAINT "canvas_version_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_version" ADD CONSTRAINT "canvas_version_board_id_canvas_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "public"."canvas_board"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canvas_version" ADD CONSTRAINT "canvas_version_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canvas_board_team_kind_idx" ON "canvas_board" USING btree ("team_id","kind");--> statement-breakpoint
CREATE INDEX "canvas_comment_board_idx" ON "canvas_comment" USING btree ("board_id","created_at");--> statement-breakpoint
CREATE INDEX "canvas_version_board_idx" ON "canvas_version" USING btree ("board_id","created_at");--> statement-breakpoint
CREATE POLICY "canvas_board_tenant_isolation" ON "canvas_board" AS PERMISSIVE FOR ALL TO public USING ("canvas_board"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("canvas_board"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "canvas_comment_tenant_isolation" ON "canvas_comment" AS PERMISSIVE FOR ALL TO public USING ("canvas_comment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("canvas_comment"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "canvas_version_tenant_isolation" ON "canvas_version" AS PERMISSIVE FOR ALL TO public USING ("canvas_version"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("canvas_version"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);