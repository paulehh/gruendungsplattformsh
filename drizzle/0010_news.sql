CREATE TYPE "public"."news_item_status" AS ENUM('new', 'curated', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."news_source_kind" AS ENUM('rss', 'web');--> statement-breakpoint
CREATE TABLE "news_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"source_id" uuid,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"summarized_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"deadline" date,
	"status" "news_item_status" DEFAULT 'new' NOT NULL,
	"curated_by" uuid,
	"curated_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_item_url_unique" UNIQUE("organization_id","url")
);
--> statement-breakpoint
ALTER TABLE "news_item" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "news_share" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"shared_by" uuid,
	"shared_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_share_unique" UNIQUE("item_id","team_id")
);
--> statement-breakpoint
ALTER TABLE "news_share" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "news_source" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"kind" "news_source_kind" DEFAULT 'rss' NOT NULL,
	"link_filter" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"etag" text,
	"last_modified" text,
	"known_links" text[] DEFAULT '{}'::text[] NOT NULL,
	"last_fetched_at" timestamp with time zone,
	"last_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_source_url_unique" UNIQUE("organization_id","url")
);
--> statement-breakpoint
ALTER TABLE "news_source" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "news_item" ADD CONSTRAINT "news_item_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_item" ADD CONSTRAINT "news_item_source_id_news_source_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."news_source"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_item" ADD CONSTRAINT "news_item_curated_by_user_id_fk" FOREIGN KEY ("curated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_item" ADD CONSTRAINT "news_item_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_share" ADD CONSTRAINT "news_share_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_share" ADD CONSTRAINT "news_share_item_id_news_item_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."news_item"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_share" ADD CONSTRAINT "news_share_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_share" ADD CONSTRAINT "news_share_shared_by_user_id_fk" FOREIGN KEY ("shared_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_source" ADD CONSTRAINT "news_source_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_source" ADD CONSTRAINT "news_source_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "news_item_status_idx" ON "news_item" USING btree ("organization_id","status","created_at");--> statement-breakpoint
CREATE INDEX "news_share_team_idx" ON "news_share" USING btree ("team_id","shared_at");--> statement-breakpoint
CREATE POLICY "news_item_tenant_isolation" ON "news_item" AS PERMISSIVE FOR ALL TO public USING ("news_item"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("news_item"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "news_share_tenant_isolation" ON "news_share" AS PERMISSIVE FOR ALL TO public USING ("news_share"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("news_share"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "news_source_tenant_isolation" ON "news_source" AS PERMISSIVE FOR ALL TO public USING ("news_source"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("news_source"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);