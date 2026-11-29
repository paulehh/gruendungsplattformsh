// Relative imports on purpose: drizzle-kit does not resolve the `#layers` alias.
import { bigint, boolean, index, integer, pgEnum, pgTable, text } from 'drizzle-orm/pg-core'
import { id, timestamptz } from '../../../core/server/db/helpers'

export const backupStatus = pgEnum('backup_status', ['running', 'ok', 'failed'])

/**
 * Runs of the platform backup (K2). Written by `scripts/backup.sh` as database
 * owner, read by the app for the overview of the admins (K3). Platform-wide:
 * one backup covers every organization, so the table has no organization and
 * no row level security – it holds no personal data and no file locations.
 */
export const backupRun = pgTable(
  'backup_run',
  {
    id: id(),
    /** Name of the backup directory, e.g. `20261129-033000`. */
    name: text('name').notNull(),
    status: backupStatus('status').notNull().default('running'),
    databaseBytes: bigint('database_bytes', { mode: 'number' }),
    filesBytes: bigint('files_bytes', { mode: 'number' }),
    encrypted: boolean('encrypted').notNull().default(false),
    /** Days the backups are kept before the script deletes them. */
    keepDays: integer('keep_days'),
    /** Short machine-readable reason of a failure (e.g. `pg_dump`), never output. */
    errorCode: text('error_code'),
    startedAt: timestamptz('started_at').notNull().defaultNow(),
    finishedAt: timestamptz('finished_at'),
  },
  (t) => [index('backup_run_started_idx').on(t.startedAt)],
)
