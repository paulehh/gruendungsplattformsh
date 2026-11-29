CREATE TABLE "platform_operator" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform_operator" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform_audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"target_organization_id" uuid,
	"meta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "platform_operator" ADD CONSTRAINT "platform_operator_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_audit_log" ADD CONSTRAINT "platform_audit_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "platform_audit_log_created_idx" ON "platform_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE POLICY "platform_operator_self" ON "platform_operator" AS PERMISSIVE FOR SELECT TO public USING ("platform_operator"."user_id" = nullif(current_setting('app.user_id', true), '')::uuid);--> statement-breakpoint
-- Organizations for the platform operators (I8, ADR 0024). Row level security
-- confines the runtime role to one organization; operators need the list of
-- all of them with a few counts – never names of people or content. The
-- function (owned by the migration role) answers only when the person in
-- `app.user_id` is a platform operator. EXECUTE is granted to the runtime role
-- by scripts/lib/migrate.ts.
CREATE OR REPLACE FUNCTION app_platform_organizations()
  RETURNS TABLE (
    id uuid,
    slug text,
    name text,
    created_at timestamptz,
    members integer,
    admins integer,
    teams integer,
    open_admin_invitations integer
  )
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT
      o.id,
      o.slug,
      o.name,
      o.created_at,
      (SELECT count(*)::int FROM membership m
        WHERE m.organization_id = o.id AND m.status = 'active'),
      (SELECT count(*)::int FROM membership m
        WHERE m.organization_id = o.id AND m.status = 'active' AND m.role = 'admin'),
      (SELECT count(*)::int FROM team t WHERE t.organization_id = o.id),
      (SELECT count(*)::int FROM invitation i
        WHERE i.organization_id = o.id AND i.role = 'admin'
          AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now())
    FROM organization o
    WHERE EXISTS (
      SELECT 1 FROM platform_operator p
      WHERE p.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
    ORDER BY o.name, o.id
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_platform_organizations() FROM PUBLIC;
