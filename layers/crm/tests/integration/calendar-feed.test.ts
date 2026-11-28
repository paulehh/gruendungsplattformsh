import { and, desc, eq, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import {
  auditLog,
  membership,
  organization,
  organizationModule,
  team,
  user,
} from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { hashToken } from '../../../core/server/services/users'
import { todayKey } from '../../../core/shared/time'
import { crmCalendarFeed } from '../../server/db/schema'
import {
  buildFeed,
  createFeed,
  findFeed,
  getFeedStatus,
  resolveFeed,
  revokeFeed,
  touchFeed,
} from '../../server/services/calendar-feed'
import { listCalendarEntries, registerCalendarSource } from '../../server/services/calendar-sources'

/**
 * Personal iCal feed against a real PostgreSQL with the runtime role: the
 * token is the only key, the feed carries exactly the owner's rights and
 * stops working with revocation, renewal or a deactivated membership.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const APP_URL = 'https://plattform.example'

interface Fixture {
  orgId: string
  teamIds: Record<string, string>
  users: Record<string, { id: string; name: string; email: string }>
}
let nord: Fixture
let sued: Fixture

async function loadFixture(slug: string): Promise<Fixture> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const teams = await owner.db.select().from(team).where(eq(team.organizationId, org!.id))
  const members = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, org!.id))
  return {
    orgId: org!.id,
    teamIds: Object.fromEntries(teams.map((t) => [t.name, t.id])),
    users: Object.fromEntries(members.map((m) => [m.email.split('@')[0]!, m])),
  }
}

async function contextFor(fixture: Fixture, key: string): Promise<RequestContext> {
  const result = await buildContext(app.db, modules, fixture.users[key]!, fixture.orgId)
  if (result === 'no_membership') throw new Error(`no membership for ${key}`)
  return result
}

function as<T>(ctx: RequestContext, fn: (tx: Tx) => Promise<T>) {
  return withTenant(app.db, ctx.scope, fn)
}

const tokenOf = (url: string) =>
  url
    .split('/')
    .pop()!
    .replace(/\.ics$/, '')
/** Unfolds continuation lines (RFC 5545 3.1) so assertions see whole lines. */
const unfold = (ics: string) => ics.replace(/\r\n /g, '')

async function feedText(ctx: RequestContext) {
  return unfold(
    await as(ctx, (tx) =>
      buildFeed(tx, ctx, {
        appUrl: APP_URL,
        today: todayKey(),
        now: new Date(),
        host: 'plattform.example',
      }),
    ),
  )
}

async function auditActions(orgId: string, actorId: string) {
  const rows = await owner.db
    .select({ action: auditLog.action })
    .from(auditLog)
    .where(and(eq(auditLog.organizationId, orgId), eq(auditLog.actorId, actorId)))
    .orderBy(desc(auditLog.createdAt))
  return rows.map((row) => row.action)
}

async function setMembershipStatus(
  fixture: Fixture,
  key: string,
  status: 'active' | 'deactivated',
) {
  await owner.db
    .update(membership)
    .set({ status })
    .where(
      and(
        eq(membership.organizationId, fixture.orgId),
        eq(membership.userId, fixture.users[key]!.id),
      ),
    )
}

async function setModule(fixture: Fixture, moduleId: string, enabled: boolean) {
  await owner.db
    .insert(organizationModule)
    .values({ organizationId: fixture.orgId, moduleId, enabled })
    .onConflictDoUpdate({
      target: [organizationModule.organizationId, organizationModule.moduleId],
      set: { enabled },
    })
}

let founder: RequestContext // Lena, SolarSense
let advisor: RequestContext
let suedAdvisor: RequestContext

beforeAll(async () => {
  nord = await loadFixture('nordstadt')
  sued = await loadFixture('suedhafen')
  founder = await contextFor(nord, 'team')
  advisor = await contextFor(nord, 'beratung')
  suedAdvisor = await contextFor(sued, 'beratung')

  // Nitro plugins do not run here: a source of another (switchable) module, as its plugin would add it.
  registerCalendarSource({
    id: 'test.entries',
    moduleId: 'knowledge',
    async list(_db, ctx, range) {
      if (!ctx.canAccess('crm.appointment.read')) return []
      return [
        {
          id: 'test-entry-1',
          sourceId: 'test.entries',
          date: range.from,
          title: 'Abgabe, Teil 1; Entwurf',
          labelKey: 'crm.calendar.entries',
          feedSummary: 'Frist: Abgabe, Teil 1; Entwurf',
          icon: 'event',
          teamId: null,
          teamName: null,
          to: '/kalender',
          done: false,
        },
      ]
    },
  })
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('creating, renewing and revoking', () => {
  it('creates a feed, stores only the hash and audits it', async () => {
    const created = await as(founder, (tx) => createFeed(tx, founder, APP_URL))
    expect(created.url).toMatch(/^https:\/\/plattform\.example\/api\/crm\/feed\/[\w-]{43}\.ics$/)
    const token = tokenOf(created.url)

    const [stored] = await owner.db
      .select()
      .from(crmCalendarFeed)
      .where(eq(crmCalendarFeed.userId, founder.user.id))
    expect(stored!.tokenHash).toBe(hashToken(token))
    expect(stored!.tokenHash).not.toContain(token)

    const status = await as(founder, (tx) => getFeedStatus(tx, founder))
    expect(status).toMatchObject({ active: true, lastUsedAt: null })
    expect(await auditActions(nord.orgId, founder.user.id)).toContain('crm.calendar_feed.created')

    const resolved = await resolveFeed(app.db, modules, token)
    expect(resolved?.ctx.user.id).toBe(founder.user.id)
    expect(resolved?.ctx.organization.id).toBe(nord.orgId)
  })

  it('invalidates the old link when the feed is renewed', async () => {
    const first = tokenOf((await as(advisor, (tx) => createFeed(tx, advisor, APP_URL))).url)
    const second = tokenOf((await as(advisor, (tx) => createFeed(tx, advisor, APP_URL))).url)
    expect(second).not.toBe(first)
    expect(await resolveFeed(app.db, modules, first)).toBeNull()
    expect((await resolveFeed(app.db, modules, second))?.ctx.user.id).toBe(advisor.user.id)
    const rows = await owner.db
      .select()
      .from(crmCalendarFeed)
      .where(eq(crmCalendarFeed.userId, advisor.user.id))
    expect(rows).toHaveLength(1)
  })

  it('stops working once revoked', async () => {
    const token = tokenOf((await as(suedAdvisor, (tx) => createFeed(tx, suedAdvisor, APP_URL))).url)
    await as(suedAdvisor, (tx) => revokeFeed(tx, suedAdvisor))
    expect(await resolveFeed(app.db, modules, token)).toBeNull()
    expect((await as(suedAdvisor, (tx) => getFeedStatus(tx, suedAdvisor))).active).toBe(false)
    expect(await auditActions(sued.orgId, suedAdvisor.user.id)).toEqual(
      expect.arrayContaining(['crm.calendar_feed.created', 'crm.calendar_feed.revoked']),
    )
  })
})

describe('resolving a token', () => {
  it('refuses malformed and unknown tokens', async () => {
    expect(await resolveFeed(app.db, modules, 'kurz')).toBeNull()
    expect(await resolveFeed(app.db, modules, "x' or '1'='1")).toBeNull()
    expect(await resolveFeed(app.db, modules, 'A'.repeat(43))).toBeNull()
  })

  it('reveals only the one matching row to the token lookup', async () => {
    const token = tokenOf((await as(founder, (tx) => createFeed(tx, founder, APP_URL))).url)
    await as(advisor, (tx) => createFeed(tx, advisor, APP_URL))
    // Without a where clause: the policy alone limits what the lookup sees.
    const visible = await app.db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('app.org_id', '', true), set_config('app.user_id', '', true), set_config('app.feed_token_hash', ${hashToken(token)}, true)`,
      )
      return tx.select({ userId: crmCalendarFeed.userId }).from(crmCalendarFeed)
    })
    expect(visible).toEqual([{ userId: founder.user.id }])
    // And no context at all: nothing.
    expect(await app.db.select().from(crmCalendarFeed)).toHaveLength(0)
    expect((await findFeed(app.db, hashToken(token)))?.userId).toBe(founder.user.id)
  })

  it('keeps feeds of other organizations out of a tenant transaction', async () => {
    await as(suedAdvisor, (tx) => createFeed(tx, suedAdvisor, APP_URL))
    const rows = await withTenant(app.db, { organizationId: nord.orgId }, (tx) =>
      tx.select({ organizationId: crmCalendarFeed.organizationId }).from(crmCalendarFeed),
    )
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.organizationId === nord.orgId)).toBe(true)
  })

  it('ends with a deactivated membership', async () => {
    const token = tokenOf((await as(founder, (tx) => createFeed(tx, founder, APP_URL))).url)
    await setMembershipStatus(nord, 'team', 'deactivated')
    try {
      expect(await resolveFeed(app.db, modules, token)).toBeNull()
    } finally {
      await setMembershipStatus(nord, 'team', 'active')
    }
    expect(await resolveFeed(app.db, modules, token)).not.toBeNull()
  })

  it('remembers the last fetch at most once an hour', async () => {
    const token = tokenOf((await as(founder, (tx) => createFeed(tx, founder, APP_URL))).url)
    const resolved = (await resolveFeed(app.db, modules, token))!
    const now = new Date()
    await withTenant(app.db, resolved.ctx.scope, (tx) => touchFeed(tx, resolved.feed, now))
    const again = (await resolveFeed(app.db, modules, token))!
    expect(again.feed.lastUsedAt?.getTime()).toBe(now.getTime())
    await withTenant(app.db, again.ctx.scope, (tx) =>
      touchFeed(tx, again.feed, new Date(now.getTime() + 60_000)),
    )
    expect((await resolveFeed(app.db, modules, token))!.feed.lastUsedAt?.getTime()).toBe(
      now.getTime(),
    )
  })
})

describe('feed content', () => {
  it('contains what the founder may see in the calendar – without descriptions', async () => {
    const ics = await feedText(founder)
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toContain('X-WR-CALNAME:Gründungszentrum Nordstadt – Gründungsplattform')
    expect(ics).toContain('SUMMARY:Beratungsgespräch: Ergebnisse der Kundeninterviews (SolarSense)')
    expect(ics).toContain('LOCATION:Gründungszentrum\\, Raum 2.14')
    // Not released to the team, another team's appointment, descriptions.
    expect(ics).not.toContain('Interne Fallbesprechung')
    expect(ics).not.toContain('Geschäftsmodell (MediTrack)')
    expect(ics).not.toContain('Interview-Notizen')
  })

  it('shows the advisory team its internal appointments and entries of other modules', async () => {
    const ics = await feedText(advisor)
    expect(ics).toContain('SUMMARY:Interne Fallbesprechung SolarSense (SolarSense)')
    expect(ics).toContain('SUMMARY:Pitch-Training (GreenLoop)')
    expect(ics).toContain('SUMMARY:Frist: Abgabe\\, Teil 1\\; Entwurf')
    expect(ics).toMatch(/DTSTART;VALUE=DATE:\d{8}/)
  })

  it('keeps other organizations out of the feed', async () => {
    const ics = await feedText(suedAdvisor)
    expect(ics).not.toContain('SolarSense')
    expect(ics).toContain('X-WR-CALNAME:')
  })

  it('leaves out entries of switched-off modules', async () => {
    const range = { from: todayKey(), to: todayKey() }
    expect(await as(advisor, (tx) => listCalendarEntries(tx, advisor, range))).toHaveLength(1)
    await setModule(nord, 'knowledge', false)
    try {
      const without = await contextFor(nord, 'beratung')
      expect(await as(without, (tx) => listCalendarEntries(tx, without, range))).toHaveLength(0)
    } finally {
      await setModule(nord, 'knowledge', true)
    }
  })
})
