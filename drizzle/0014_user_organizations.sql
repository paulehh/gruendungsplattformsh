-- Organizations of the signed-in person, for switching between them (I7).
-- Row level security lets a person read their own memberships in every
-- organization, but not the names of those organizations. This function
-- (owned by the migration role) returns exactly that – and only for the
-- person in `app.user_id`, i.e. inside withUser/withTenant for that person.
-- EXECUTE is granted to the runtime role by scripts/lib/migrate.ts.
CREATE OR REPLACE FUNCTION app_user_organizations()
  RETURNS TABLE (id uuid, slug text, name text, role member_role)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT o.id, o.slug, o.name, m.role
    FROM membership m
    JOIN organization o ON o.id = m.organization_id
    WHERE m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
      AND m.status = 'active'
    ORDER BY o.name, o.id
  $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION app_user_organizations() FROM PUBLIC;
