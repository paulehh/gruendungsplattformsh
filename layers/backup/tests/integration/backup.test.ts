import { eq, like } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { organization, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { backupRun } from '../../server/db/schema'
import { getBackupOverview } from '../../server/services/runs'

/**
 * Backup overview (K3) against a real PostgreSQL with the runtime role: the
 * platform runs are visible to the admins of every organization, to nobody else.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const MARK = 'test-backup'

async function contextFor(email: string, slug: string): Promise<RequestContext> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const [row] = await owner.db.select().from(user).where(eq(user.email, email))
  const result = await buildContext(app.db, modules, row!, org!.id)
  if (result === 'no_membership') throw new Error(`no membership for ${email}`)
  return result
}
const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)

let nordAdmin: RequestContext
let suedAdmin: RequestContext
let advisor: RequestContext
let founder: RequestContext

beforeAll(async () => {
  nordAdmin = await contextFor('admin@nordstadt.example', 'nordstadt')
  suedAdmin = await contextFor('admin@suedhafen.example', 'suedhafen')
  advisor = await contextFor('beratung@nordstadt.example', 'nordstadt')
  founder = await contextFor('team@nordstadt.example', 'nordstadt')
  // Newer than every seeded run, so it is the latest.
  await owner.db.insert(backupRun).values({
    name: `${MARK}-failed`,
    status: 'failed',
    errorCode: 'pg_dump',
    startedAt: new Date(Date.now() + 60_000),
    finishedAt: new Date(Date.now() + 61_000),
  })
})

afterAll(async () => {
  await owner.db.delete(backupRun).where(like(backupRun.name, `${MARK}%`))
  await app.close()
  await owner.close()
})

describe('backup overview', () => {
  it('shows the platform runs to the admins of every organization', async () => {
    const nord = await as(nordAdmin, (db) => getBackupOverview(db, nordAdmin))
    const sued = await as(suedAdmin, (db) => getBackupOverview(db, suedAdmin))
    expect(nord.runs[0]?.name).toBe(`${MARK}-failed`)
    expect(nord.state).toBe('failed')
    expect(sued.runs.map((run) => run.id)).toEqual(nord.runs.map((run) => run.id))
  })

  it('is for admins only', async () => {
    for (const ctx of [advisor, founder]) {
      await expect(as(ctx, (db) => getBackupOverview(db, ctx))).rejects.toBeInstanceOf(
        ForbiddenError,
      )
    }
  })
})
