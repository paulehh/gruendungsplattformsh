-- Background jobs that run for every tenant (e.g. deadline reminders) need the
-- list of organizations without seeing any of their data. Row level security
-- hides the organization table outside a tenant context, so this function
-- (owned by the migration role) returns the ids only. EXECUTE is granted to
-- the runtime role by scripts/lib/migrate.ts.
CREATE OR REPLACE FUNCTION app_organization_ids() RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT id FROM organization ORDER BY created_at, id $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_organization_ids() FROM PUBLIC;
