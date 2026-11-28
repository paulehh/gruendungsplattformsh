import { and, eq, notInArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { auditLog, organization, team, teamPhase, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { listPhases, replacePhases } from '../../server/services/phases'
import { phasesUpdateSchema } from '../../shared/schemas'

/**
 * Support phases (B8): only admins change them, teams keep their phase when
 * it is renamed or moved, a phase with teams cannot be removed, nothing
 * crosses organizations.
 */
const app = connectAsApp()
const owner = connectAsOwner()

async function contextFor(email: string, slug: string): Promise<RequestContext> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const [person] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const result = await buildContext(app.db, modules, person!, org!.id)
  if (result === 'no_membership') throw new Error(`no membership for ${email}`)
  return result
}

const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)
const update = (phases: Array<{ id?: string; name: string }>) =>
  phasesUpdateSchema.parse({ phases })

let admin: RequestContext
let advisor: RequestContext
let suedAdmin: RequestContext
let original: Array<{ id: string; name: string; position: number }>

beforeAll(async () => {
  admin = await contextFor('admin@nordstadt.example', 'nordstadt')
  advisor = await contextFor('beratung@nordstadt.example', 'nordstadt')
  suedAdmin = await contextFor('admin@suedhafen.example', 'suedhafen')
  original = await owner.db
    .select({ id: teamPhase.id, name: teamPhase.name, position: teamPhase.position })
    .from(teamPhase)
    .where(eq(teamPhase.organizationId, admin.organization.id))
})

afterAll(async () => {
  const ids = original.map((phase) => phase.id)
  await owner.db
    .delete(teamPhase)
    .where(and(eq(teamPhase.organizationId, admin.organization.id), notInArray(teamPhase.id, ids)))
  for (const phase of original) {
    await owner.db
      .update(teamPhase)
      .set({ name: phase.name, position: phase.position })
      .where(eq(teamPhase.id, phase.id))
  }
  await app.close()
  await owner.close()
})

describe('support phases', () => {
  it('are managed by admins only', async () => {
    await expect(as(advisor, (tx) => listPhases(tx, advisor))).rejects.toThrow(ForbiddenError)
    await expect(
      as(advisor, (tx) => replacePhases(tx, advisor, update([{ name: 'Neu' }]))),
    ).rejects.toThrow(ForbiddenError)
  })

  it('lists the phases in order with their teams', async () => {
    const phases = await as(admin, (tx) => listPhases(tx, admin))
    expect(phases.map((phase) => phase.position)).toEqual(
      [...phases.map((phase) => phase.position)].sort((a, b) => a - b),
    )
    const teams = await owner.db
      .select({ id: team.id })
      .from(team)
      .where(eq(team.organizationId, admin.organization.id))
    const assigned = phases.reduce((sum, phase) => sum + phase.teamCount, 0)
    expect(assigned).toBeGreaterThan(0)
    expect(assigned).toBeLessThanOrEqual(teams.length)
    // Another organization sees only its own phases.
    const sued = await as(suedAdmin, (tx) => listPhases(tx, suedAdmin))
    expect(sued.some((phase) => phases.some((own) => own.id === phase.id))).toBe(false)
  })

  it('renames, reorders and adds while teams keep their phase', async () => {
    const before = await as(admin, (tx) => listPhases(tx, admin))
    const [first, second, ...rest] = before
    const teamsBefore = await owner.db
      .select({ id: team.id, phaseId: team.phaseId })
      .from(team)
      .where(eq(team.organizationId, admin.organization.id))

    const after = await as(admin, (tx) =>
      replacePhases(
        tx,
        admin,
        update([
          { id: second!.id, name: second!.name },
          { id: first!.id, name: `${first!.name} (neu)` },
          ...rest.map((phase) => ({ id: phase.id, name: phase.name })),
          { name: 'Nachbetreuung' },
        ]),
      ),
    )
    expect(after.map((phase) => phase.name)).toEqual([
      second!.name,
      `${first!.name} (neu)`,
      ...rest.map((phase) => phase.name),
      'Nachbetreuung',
    ])
    expect(after.map((phase) => phase.position)).toEqual(after.map((_, index) => index))
    const teamsAfter = await owner.db
      .select({ id: team.id, phaseId: team.phaseId })
      .from(team)
      .where(eq(team.organizationId, admin.organization.id))
    expect(teamsAfter).toEqual(expect.arrayContaining(teamsBefore))

    const [entry] = await owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, admin.organization.id),
          eq(auditLog.action, 'admin.phase.updated'),
        ),
      )
    expect(entry?.meta).toMatchObject({ created: 1, renamed: 1, removed: 0 })
  })

  it('removes empty phases and refuses phases with teams or of other organizations', async () => {
    const phases = await as(admin, (tx) => listPhases(tx, admin))
    const used = phases.find((phase) => phase.teamCount > 0)!
    const empty = phases.find((phase) => phase.name === 'Nachbetreuung')!

    await expect(
      as(admin, (tx) =>
        replacePhases(tx, admin, update(phases.filter((phase) => phase.id !== used.id))),
      ),
    ).rejects.toThrow('team_phase_in_use')

    const trimmed = await as(admin, (tx) =>
      replacePhases(tx, admin, update(phases.filter((phase) => phase.id !== empty.id))),
    )
    expect(trimmed.some((phase) => phase.id === empty.id)).toBe(false)

    await expect(
      as(suedAdmin, (tx) =>
        replacePhases(tx, suedAdmin, update([{ id: used.id, name: 'Übernommen' }])),
      ),
    ).rejects.toThrow('team_phase_invalid')
  })
})
