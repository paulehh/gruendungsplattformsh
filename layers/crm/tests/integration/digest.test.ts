import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { organization, task, team, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { addDays, fromZonedInput, todayKey } from '../../../core/shared/time'
import { ipCalendarSource, ipDigestSource } from '../../../ip/server/services/integrations'
import { readinessDigestSource } from '../../../readiness/server/services/digest'
import { crmAppointment, crmDigestDelivery, crmNote } from '../../server/db/schema'
import { registerCalendarSource } from '../../server/services/calendar-sources'
import {
  buildDigest,
  registerDigestSource,
  setDigestSubscription,
} from '../../server/services/digest'
import { runWeeklyDigest } from '../../server/services/digest-job'

/**
 * Weekly digest (H8) against a real PostgreSQL: content per person and
 * rights, sources of other modules, opt-out, and the job that sends each
 * digest exactly once.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const today = todayKey()

let nordId: string
let teams: Record<string, string>
let quietTeamId: string
// Restored in afterAll: other test files share the seeded database.
let restoreTask: (() => Promise<unknown>) | undefined
const created: { note?: string; appointment?: string } = {}
let admin: RequestContext
let advisor: RequestContext
let advisor2: RequestContext
let founder: RequestContext
let foreignAdvisor: RequestContext

async function contextOf(email: string): Promise<RequestContext> {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, email))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error(`no membership: ${email}`)
  return ctx
}
const as = <T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) => withTenant(app.db, ctx.scope, fn)

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  nordId = org!.id
  const rows = await owner.db.select().from(team).where(eq(team.organizationId, nordId))
  teams = Object.fromEntries(rows.map((row) => [row.name, row.id]))
  admin = await contextOf('admin@nordstadt.example')
  advisor = await contextOf('beratung@nordstadt.example')
  advisor2 = await contextOf('miriam@nordstadt.example')
  founder = await contextOf('team@nordstadt.example')
  foreignAdvisor = await contextOf('beratung@suedhafen.example')

  // Nitro plugins do not run here: register the sources the way the plugins do.
  registerDigestSource(readinessDigestSource)
  registerDigestSource(ipDigestSource)
  registerCalendarSource(ipCalendarSource)

  // Progress this week: a task done and a note for SolarSense, a consultation in three days.
  const [someTask] = await owner.db
    .select({ id: task.id, status: task.status, completedAt: task.completedAt })
    .from(task)
    .where(eq(task.teamId, teams.SolarSense!))
    .orderBy(task.id)
    .limit(1)
  restoreTask = () =>
    owner.db
      .update(task)
      .set({ status: someTask!.status, completedAt: someTask!.completedAt })
      .where(eq(task.id, someTask!.id))
  await owner.db
    .update(task)
    .set({ status: 'done', completedAt: new Date() })
    .where(eq(task.id, someTask!.id))
  const [note] = await owner.db
    .insert(crmNote)
    .values({
      organizationId: nordId,
      teamId: teams.SolarSense!,
      authorId: advisor.user.id,
      body: 'Feldtest besprochen.',
    })
    .returning({ id: crmNote.id })
  created.note = note!.id
  const [appointment] = await owner.db
    .insert(crmAppointment)
    .values({
      organizationId: nordId,
      teamId: teams.SolarSense!,
      title: 'Digest-Termin',
      kind: 'consultation',
      startsAt: fromZonedInput(`${addDays(today, 3)}T10:00`),
    })
    .returning({ id: crmAppointment.id })
  created.appointment = appointment!.id
  // A team that joined two months ago and has done nothing since.
  const [quiet] = await owner.db
    .insert(team)
    .values({
      organizationId: nordId,
      name: 'Stilles Team',
      createdAt: fromZonedInput(addDays(today, -60)),
    })
    .returning({ id: team.id })
  quietTeamId = quiet!.id
})

afterAll(async () => {
  await restoreTask?.()
  if (created.note) await owner.db.delete(crmNote).where(eq(crmNote.id, created.note))
  if (created.appointment) {
    await owner.db.delete(crmAppointment).where(eq(crmAppointment.id, created.appointment))
  }
  if (quietTeamId) await owner.db.delete(team).where(eq(team.id, quietTeamId))
  await owner.db.delete(crmDigestDelivery).where(eq(crmDigestDelivery.organizationId, nordId))
  await app.close()
  await owner.close()
})

describe('weekly digest', () => {
  it('shows progress, standstill, open requests and what is coming up', async () => {
    const digest = await as(advisor, (tx) => buildDigest(tx, advisor))
    expect(digest.since).toBe(addDays(today, -7))

    const solar = digest.progress.find((entry) => entry.teamId === teams.SolarSense)
    const kinds = new Map(solar?.items.map((item) => [item.kind, item.count]))
    // Seed note of six days ago plus the one above; the task done today.
    expect(kinds.get('notes')).toBeGreaterThanOrEqual(2)
    expect(kinds.get('tasks_done')).toBeGreaterThanOrEqual(1)
    // Reported by another module through the extension point (rights recorded by the seed).
    expect(kinds.get('ip_rights')).toBeGreaterThanOrEqual(1)
    expect(digest.standstill).toContainEqual({
      teamId: quietTeamId,
      teamName: 'Stilles Team',
      lastActivity: null,
      days: null,
    })
    // Teams of the seed were created just now: not standing still.
    expect(digest.standstill.map((entry) => entry.teamId)).not.toContain(teams.SolarSense)
    expect(digest.requests.every((request) => ['open', 'scheduled'].includes(request.status))).toBe(
      true,
    )
    expect(digest.upcoming).toContainEqual(
      expect.objectContaining({
        kind: 'appointment',
        title: 'Digest-Termin',
        teamId: teams.SolarSense,
        day: addDays(today, 3),
      }),
    )
    expect(digest.subscribed).toBe(true)
  })

  it('is for the advisory team of the own organization only', async () => {
    await expect(as(founder, (tx) => buildDigest(tx, founder))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    const foreign = await as(foreignAdvisor, (tx) => buildDigest(tx, foreignAdvisor))
    const nordTeams = new Set(Object.values(teams))
    const seen = [
      ...foreign.progress,
      ...foreign.standstill,
      ...foreign.requests,
      ...foreign.upcoming,
    ].map((entry) => entry.teamId)
    expect(seen.some((teamId) => nordTeams.has(teamId) || teamId === quietTeamId)).toBe(false)
  })

  it('sends each digest once, retries failed mails and respects the opt-out', async () => {
    await as(advisor2, (tx) => setDigestSubscription(tx, advisor2, false))
    expect((await as(advisor2, (tx) => buildDigest(tx, advisor2))).subscribed).toBe(false)

    const sent: Array<{ to: string; subject: string; text: string }> = []
    const failing = new Set(['admin@nordstadt.example'])
    const run = () =>
      runWeeklyDigest({
        db: app.db,
        modules,
        today,
        appUrl: 'https://gruendung.example',
        send: async (mail) => {
          if (failing.has(mail.to)) throw new Error('smtp down')
          sent.push(mail)
        },
      })

    const first = await run()
    expect(first.failedMails).toBe(1)
    const nordMails = sent.filter((mail) => mail.to.endsWith('@nordstadt.example'))
    expect(nordMails.map((mail) => mail.to)).toEqual(['beratung@nordstadt.example'])
    // Founders never get it, the opted-out advisor neither.
    expect(sent.some((mail) => mail.to === 'team@nordstadt.example')).toBe(false)
    expect(sent.some((mail) => mail.to === 'miriam@nordstadt.example')).toBe(false)
    // Only numbers and a link.
    expect(nordMails[0]!.text).toContain('https://gruendung.example/wochenueberblick')
    expect(nordMails[0]!.text).not.toContain('SolarSense')
    expect(nordMails[0]!.text).not.toContain('Stilles Team')

    // The retry delivers the failed mail – and nothing twice.
    failing.clear()
    const before = sent.length
    const second = await run()
    expect(second.failedMails).toBe(0)
    expect(sent.slice(before).map((mail) => mail.to)).toEqual(['admin@nordstadt.example'])

    const deliveries = await owner.db
      .select({ userId: crmDigestDelivery.userId })
      .from(crmDigestDelivery)
      .where(eq(crmDigestDelivery.organizationId, nordId))
    expect(deliveries.map((row) => row.userId).sort()).toEqual(
      [admin.user.id, advisor.user.id].sort(),
    )

    await as(advisor2, (tx) => setDigestSubscription(tx, advisor2, true))
  })
})
