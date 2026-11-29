import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { installJobSchema, JOB_SCHEMA } from '../../layers/core/server/services/jobs'
import { parseCredentials, withClient } from './db'

/**
 * Brings a database to the current schema:
 *  1. extensions (pgvector),
 *  2. the unprivileged runtime role taken from the app connection string,
 *  3. drizzle migrations (as owner),
 *  4. the schema of the background job queue (pg-boss, as owner),
 *  5. grants for the runtime role.
 * Idempotent – the same path is used for dev, tests, CI and production.
 */
export async function migrateDatabase(options: {
  adminUrl: string
  appUrl: string
  migrationsFolder?: string
  log?: (message: string) => void
}) {
  const log = options.log ?? (() => {})
  const app = parseCredentials(options.appUrl)
  const admin = parseCredentials(options.adminUrl)
  if (app.user === admin.user) {
    throw new Error(
      'DATABASE_URL and DATABASE_ADMIN_URL use the same role. The runtime role must not own the tables, otherwise row level security is bypassed.',
    )
  }

  await withClient(options.adminUrl, async (client) => {
    await client.query('create extension if not exists vector')
    await client.query('create extension if not exists pgcrypto')

    const role = client.escapeIdentifier(app.user)
    const password = client.escapeLiteral(app.password)
    const existing = await client.query('select 1 from pg_roles where rolname = $1', [app.user])
    if (existing.rowCount === 0) {
      await client.query(`create role ${role} login password ${password} nosuperuser nobypassrls`)
      log(`created runtime role ${app.user}`)
    } else {
      await client.query(`alter role ${role} login password ${password} nosuperuser nobypassrls`)
    }

    await migrate(drizzle(client), { migrationsFolder: options.migrationsFolder ?? './drizzle' })
    log('migrations applied')

    await client.query(`grant usage on schema public to ${role}`)
    await client.query(
      `grant select, insert, update, delete on all tables in schema public to ${role}`,
    )
    await client.query(`grant usage, select on all sequences in schema public to ${role}`)
    await client.query(
      `alter default privileges in schema public grant select, insert, update, delete on tables to ${role}`,
    )
    await client.query(
      `alter default privileges in schema public grant usage, select on sequences to ${role}`,
    )
    // Organization ids for background jobs that run for every tenant (see 0002_jobs.sql).
    await client.query(`grant execute on function app_organization_ids() to ${role}`)
    // Organizations of the signed-in person, for switching (see 0014_user_organizations.sql).
    await client.query(`grant execute on function app_user_organizations() to ${role}`)
    // Organizations for platform operators (see 0016_platform.sql).
    await client.query(`grant execute on function app_platform_organizations() to ${role}`)
    // Platform operators are granted only by the owner (`pnpm platform:operator`).
    await client.query(`revoke insert, update, delete on platform_operator from ${role}`)

    // Background jobs: pg-boss owns its schema; the runtime role only reads and writes.
    await installJobSchema(options.adminUrl)
    const jobs = client.escapeIdentifier(JOB_SCHEMA)
    await client.query(`grant usage on schema ${jobs} to ${role}`)
    await client.query(
      `grant select, insert, update, delete on all tables in schema ${jobs} to ${role}`,
    )
    await client.query(`grant usage, select on all sequences in schema ${jobs} to ${role}`)
    await client.query(`grant execute on all functions in schema ${jobs} to ${role}`)
    log('job queue ready')

    // Safety net: every table with organization_id must have RLS enabled.
    const unprotected = await client.query<{ table_name: string }>(`
      select c.table_name
      from information_schema.columns c
      join pg_class t on t.relname = c.table_name and t.relnamespace = 'public'::regnamespace
      where c.table_schema = 'public' and c.column_name = 'organization_id' and not t.relrowsecurity
    `)
    if (unprotected.rowCount) {
      throw new Error(
        `Tables without row level security: ${unprotected.rows.map((r) => r.table_name).join(', ')}`,
      )
    }
  })
}
