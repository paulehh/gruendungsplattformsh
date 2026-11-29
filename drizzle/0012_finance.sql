CREATE TYPE "public"."finance_line_kind" AS ENUM('revenue', 'cost', 'investment', 'funding');--> statement-breakpoint
CREATE TYPE "public"."finance_pricing_method" AS ENUM('markup', 'margin', 'price');--> statement-breakpoint
CREATE TABLE "finance_line" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"kind" "finance_line_kind" NOT NULL,
	"label" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"source" jsonb NOT NULL,
	"price_model_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_line" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "finance_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"start_month" text NOT NULL,
	"months" integer DEFAULT 36 NOT NULL,
	"opening_balance_cents" bigint DEFAULT 0 NOT NULL,
	"scenarios" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_plan" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "finance_price_model" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"unit" text DEFAULT '' NOT NULL,
	"cost_items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"method" "finance_pricing_method" DEFAULT 'markup' NOT NULL,
	"rate_bp" integer DEFAULT 0 NOT NULL,
	"price_cents" bigint,
	"vat_bp" integer DEFAULT 1900 NOT NULL,
	"fixed_costs_cents" bigint,
	"assumptions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_price_model" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "finance_line" ADD CONSTRAINT "finance_line_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_line" ADD CONSTRAINT "finance_line_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_line" ADD CONSTRAINT "finance_line_plan_id_finance_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."finance_plan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_line" ADD CONSTRAINT "finance_line_price_model_id_finance_price_model_id_fk" FOREIGN KEY ("price_model_id") REFERENCES "public"."finance_price_model"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_plan" ADD CONSTRAINT "finance_plan_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_plan" ADD CONSTRAINT "finance_plan_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_plan" ADD CONSTRAINT "finance_plan_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_price_model" ADD CONSTRAINT "finance_price_model_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_price_model" ADD CONSTRAINT "finance_price_model_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_price_model" ADD CONSTRAINT "finance_price_model_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "finance_line_plan_idx" ON "finance_line" USING btree ("plan_id","kind","position");--> statement-breakpoint
CREATE INDEX "finance_line_price_model_idx" ON "finance_line" USING btree ("price_model_id");--> statement-breakpoint
CREATE UNIQUE INDEX "finance_plan_team_key" ON "finance_plan" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "finance_price_model_team_idx" ON "finance_price_model" USING btree ("team_id");--> statement-breakpoint
CREATE POLICY "finance_line_tenant_isolation" ON "finance_line" AS PERMISSIVE FOR ALL TO public USING ("finance_line"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("finance_line"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "finance_plan_tenant_isolation" ON "finance_plan" AS PERMISSIVE FOR ALL TO public USING ("finance_plan"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("finance_plan"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);--> statement-breakpoint
CREATE POLICY "finance_price_model_tenant_isolation" ON "finance_price_model" AS PERMISSIVE FOR ALL TO public USING ("finance_price_model"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid) WITH CHECK ("finance_price_model"."organization_id" = nullif(current_setting('app.org_id', true), '')::uuid);