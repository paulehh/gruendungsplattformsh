import { and, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { crmNote } from '../../../crm/server/db/schema'
import { ipDocument, ipRight } from '../../../ip/server/db/schema'
import { teamFileKeys } from '../../../ip/server/services/rights'
import type { Tx } from '../../server/db/client'
import { withTenant } from '../../server/db/client'
import { auditLog, membership, organization, task, team, user } from '../../server/db/schema'
import type { RequestContext } from '../../server/services/context'
import { buildContext } from '../../server/services/context'
import {
  clearTeamFileSources,
  deleteTeam,
  registerTeamFileSource,
  TEAM_DELETED_ACTION,
} from '../../server/services/team-deletion'
import { DomainError } from '../../shared/errors'
import { ForbiddenError } from '../../shared/policy'

/**
 * Deleting a founding team (M3, T14) against a real PostgreSQL with the
 * runtime role: admins only, archived teams only, everything of all modules
 * goes with it and the file keys come back for the storage.
 */
const app = connectAsApp()
const owner = connectAsOwner()

let nordId: string
let teamId: string
let solarSenseId: string
const users: Record<string, string> = {}

async function contextFor(email: string, orgId: string): Promise<RequestContext> {
  const [row] = await owner.db.select().from(user).where(eq(user.email, email))
  const result = await buildContext(app.db, modules, row!, orgId)
  if (result === 'no_membership') throw new Error(`no membership for ${email}`)
  return result
}

const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)

let admin: RequestContext
let advisor: RequestContext
let suedAdmin: RequestContext

beforeAll(async () => {
  const [nord] = await owner.db
    .select()
    .from(organization)
    .where(eq(organization.slug, 'nordstadt'))
  const [sued] = await owner.db
    .select()
    .from(organization)
    .where(eq(organization.slug, 'suedhafen'))
  nordId = nord!.id
  admin = await contextFor('admin@nordstadt.example', nordId)
  advisor = await contextFor('beratung@nordstadt.example', nordId)
  suedAdmin = await contextFor('admin@suedhafen.example', sued!.id)
  for (const row of await owner.db
    .select({ id: user.id, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, nordId))) {
    users[row.email] = row.id
  }
  const [solar] = await owner.db
    .select()
    .from(team)
    .where(and(eq(team.organizationId, nordId), eq(team.name, 'SolarSense')))
  solarSenseId = solar!.id

  const [created] = await owner.db
    .insert(team)
    .values({ organizationId: nordId, name: 'Löschtest', status: 'archived' })
    .returning()
  teamId = created!.id
  await owner.db.insert(task).values({ organizationId: nordId, teamId, title: 'Aufgabe' })
  await owner.db.insert(crmNote).values({
    organizationId: nordId,
    teamId,
    authorId: users['beratung@nordstadt.example']!,
    body: 'Notiz',
  })
  const [right] = await owner.db
    .insert(ipRight)
    .values({ organizationId: nordId, teamId, kind: 'patent', title: 'Erfindung' })
    .returning()
  await owner.db.insert(ipDocument).values({
    organizationId: nordId,
    rightId: right!.id,
    name: 'anmeldung.pdf',
    fileKey: 'ip/loeschtest/anmeldung.pdf',
    mime: 'application/pdf',
    sizeBytes: 10,
  })
  clearTeamFileSources()
  registerTeamFileSource(teamFileKeys)
})

afterAll(async () => {
  await owner.db.delete(team).where(eq(team.id, teamId))
  await owner.db.delete(auditLog).where(eq(auditLog.action, TEAM_DELETED_ACTION))
  clearTeamFileSources()
  await app.close()
  await owner.close()
})

async function expectDomainError(promise: Promise<unknown>, code: string, status: number) {
  const error = await promise.catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(DomainError)
  expect((error as DomainError).code).toBe(code)
  expect((error as DomainError).status).toBe(status)
}

describe('team deletion', () => {
  it('is for admins of the own organization only', async () => {
    await expect(as(advisor, (db) => deleteTeam(db, advisor, teamId))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expectDomainError(
      as(suedAdmin, (db) => deleteTeam(db, suedAdmin, teamId)),
      'team_not_found',
      404,
    )
  })

  it('refuses teams that are not archived', async () => {
    await expectDomainError(
      as(admin, (db) => deleteTeam(db, admin, solarSenseId)),
      'team_not_archived',
      409,
    )
  })

  it('deletes the team with the data of all modules and returns its files', async () => {
    const files = await as(admin, (db) => deleteTeam(db, admin, teamId))
    expect(files).toEqual(['ip/loeschtest/anmeldung.pdf'])
    expect(await owner.db.select().from(team).where(eq(team.id, teamId))).toEqual([])
    expect(await owner.db.select().from(task).where(eq(task.teamId, teamId))).toEqual([])
    expect(await owner.db.select().from(crmNote).where(eq(crmNote.teamId, teamId))).toEqual([])
    expect(await owner.db.select().from(ipRight).where(eq(ipRight.teamId, teamId))).toEqual([])

    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, TEAM_DELETED_ACTION), eq(auditLog.entityId, teamId)))
    expect(entry?.actorId).toBe(users['admin@nordstadt.example'])
    expect(entry?.meta).toEqual({ files: 1 })
  })
})
