import { and, count, desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant } from '../../../core/server/db/client'
import { organization, team, teamModule, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { aiAuditLog } from '../../server/db/schema'
import { createMockProvider } from '../../server/providers/mock'
import type { AiProvider, AiRequest } from '../../server/providers/types'
import { createTeamBriefing, getBriefingInfo } from '../../server/services/briefing'
import { updateTeamConsent } from '../../server/services/settings'
import { registerBuiltinSources } from '../../server/services/builtin-sources'
import { releaseClasses } from './matrix-fixture'

/**
 * Team briefing for the advisory team (H7) against a real PostgreSQL: built
 * from the team's released data only, audited, never for founders, never
 * across organizations.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock', AI_MOCK_STREAM_DELAY_MS: '0' })

let teams: Record<string, string>
let advisor: RequestContext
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

/** Provider that records what it was sent – stands in for an external API. */
function recordingProvider(external: boolean): AiProvider & { requests: AiRequest[] } {
  const requests: AiRequest[] = []
  return {
    requests,
    info: { id: external ? 'mistral' : 'local', model: 'test-model', external, configured: true },
    async generate(request) {
      requests.push(request)
      return {
        text: '## Stand des Vorhabens\n\nTest.',
        model: 'test-model',
        inputTokens: 9,
        outputTokens: 4,
        refused: false,
      }
    },
  }
}

const auditCount = async () => (await owner.db.select({ n: count() }).from(aiAuditLog))[0]!.n

async function lastAudit() {
  const [row] = await owner.db
    .select()
    .from(aiAuditLog)
    .orderBy(desc(aiAuditLog.createdAt))
    .limit(1)
  return row!
}

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  const rows = await owner.db.select().from(team).where(eq(team.organizationId, org!.id))
  teams = Object.fromEntries(rows.map((row) => [row.name, row.id]))
  advisor = await contextOf('beratung@nordstadt.example')
  founder = await contextOf('team@nordstadt.example')
  foreignAdvisor = await contextOf('beratung@suedhafen.example')
  // Nitro plugins do not run here: register the sources the way the plugin does.
  registerBuiltinSources()
  // Other test files change the opt-in of SolarSense: set it the way the seed does.
  await withTenant(app.db, founder.scope, (tx) =>
    updateTeamConsent(tx, founder, teams.SolarSense!, {
      areas: { readiness: true, tasks: true, ip: false, advisory: true },
    }),
  )
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('team briefing', () => {
  it('summarizes what the team has released and audits it without contents', async () => {
    // SolarSense has released readiness, tasks and the advisory area (seed).
    const local = recordingProvider(false)
    const briefing = await createTeamBriefing(app.db, advisor, env, teams.SolarSense!, {
      provider: local,
    })
    expect(briefing.status).toBe('complete')
    expect(briefing.text).toContain('## Stand des Vorhabens')
    expect(briefing.usedClasses).toEqual(expect.arrayContaining(['team_internal', 'personal']))

    const prompt = local.requests[0]!.messages.at(-1)!.content
    expect(prompt).toContain('Aus der Beratung:')
    expect(prompt).toContain('Kundeninterviews') // from the first advisory note
    expect(prompt).toContain('Aufgaben und Meilensteine:')
    // No names of people: neither members nor authors of notes.
    expect(prompt).not.toMatch(/Lena|Hoffmann/)

    const audit = await lastAudit()
    expect(audit).toMatchObject({
      purpose: 'team_briefing',
      userId: advisor.user.id,
      promptId: 'team-briefing',
      status: 'ok',
    })
    const types = new Set(audit.recordRefs.map((ref) => ref.type))
    expect([...types]).toEqual(expect.arrayContaining(['team', 'task', 'crm_note']))
  })

  it('uses unreleased areas on a local model for the advisory team and records it (O4)', async () => {
    // MediTrack has not opted in to any area.
    const local = recordingProvider(false)
    const briefing = await createTeamBriefing(app.db, advisor, env, teams.MediTrack!, {
      provider: local,
    })
    expect(briefing.status).toBe('complete')
    expect(briefing.withheldAreas).toEqual([])
    expect(briefing.waivedAreas).toEqual(expect.arrayContaining(['tasks', 'advisory']))
    expect(local.requests).toHaveLength(1)
    expect(await lastAudit()).toMatchObject({ purpose: 'team_briefing', consentWaived: true })
  })

  it('asks no external model when the team has released nothing', async () => {
    // The organization releases team data to Mistral – the opt-in of MediTrack still applies.
    const external = recordingProvider(true)
    const restore = await releaseClasses(owner.db, advisor.organization.id, 'mistral', [
      'team_internal',
      'personal',
    ])
    try {
      const before = await auditCount()
      const briefing = await createTeamBriefing(app.db, advisor, env, teams.MediTrack!, {
        provider: external,
      })
      expect(briefing).toMatchObject({ status: 'no_data', text: '', waivedAreas: [] })
      expect(briefing.withheldAreas).toEqual(expect.arrayContaining(['tasks', 'advisory']))
      expect(external.requests).toHaveLength(0)
      expect(await auditCount()).toBe(before)
    } finally {
      await restore()
    }
  })

  it('treats the opt-in of a team without the assistant as not given (M15)', async () => {
    // SolarSense released readiness, tasks and the advisory area – but cannot
    // review or withdraw that while it does not see the assistant.
    const external = recordingProvider(true)
    const restore = await releaseClasses(owner.db, advisor.organization.id, 'mistral', [
      'team_internal',
      'personal',
    ])
    const where = and(
      eq(teamModule.teamId, teams.SolarSense!),
      eq(teamModule.moduleId, 'assistant'),
    )
    const [row] = await owner.db.delete(teamModule).where(where).returning()
    try {
      const info = await withTenant(app.db, advisor.scope, (tx) =>
        getBriefingInfo(tx, advisor, env, teams.SolarSense!),
      )
      expect(info.consent).toEqual({ readiness: false, tasks: false, ip: false, advisory: false })
      const briefing = await createTeamBriefing(app.db, advisor, env, teams.SolarSense!, {
        provider: external,
      })
      expect(briefing.status).toBe('no_data')
      expect(briefing.withheldAreas).toEqual(expect.arrayContaining(['tasks', 'advisory']))
      expect(external.requests).toHaveLength(0)
    } finally {
      await owner.db.insert(teamModule).values(row!)
      await restore()
    }
    // Switched on again, the stored opt-in applies again.
    const info = await withTenant(app.db, advisor.scope, (tx) =>
      getBriefingInfo(tx, advisor, env, teams.SolarSense!),
    )
    expect(info.consent.tasks).toBe(true)
  })

  it('keeps notes away from external models unless the organization releases them', async () => {
    const external = recordingProvider(true)
    const briefing = await createTeamBriefing(app.db, advisor, env, teams.SolarSense!, {
      provider: external,
    })
    // Default matrix for external models: knowledge only – team data is withheld as well.
    expect(briefing.status).toBe('no_data')
    expect(briefing.blockedClasses).toEqual(expect.arrayContaining(['team_internal', 'personal']))
    expect(external.requests).toHaveLength(0)
  })

  it('streams and keeps the partial text of a cancel', async () => {
    const controller = new AbortController()
    let text = ''
    let pieces = 0
    const briefing = await createTeamBriefing(app.db, advisor, env, teams.SolarSense!, {
      provider: createMockProvider({ delayMs: 5 }),
      signal: controller.signal,
      onText: (delta) => {
        text += delta
        if (++pieces === 4) controller.abort()
      },
    })
    expect(briefing).toMatchObject({ status: 'cancelled', text })
    expect(await lastAudit()).toMatchObject({ purpose: 'team_briefing', status: 'cancelled' })
  })

  it('shows advisors what a briefing may draw on', async () => {
    const info = await withTenant(app.db, advisor.scope, (tx) =>
      getBriefingInfo(tx, advisor, env, teams.SolarSense!),
    )
    expect(info.provider).toEqual({ id: 'mock', external: false })
    expect(info.waivesConsent).toBe(true)
    expect(info.consent).toEqual({ readiness: true, tasks: true, ip: false, advisory: true })
  })

  it('is for the advisory team only, and only in its own organization', async () => {
    await expect(
      createTeamBriefing(app.db, founder, env, teams.SolarSense!),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      withTenant(app.db, founder.scope, (tx) =>
        getBriefingInfo(tx, founder, env, teams.SolarSense!),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      createTeamBriefing(app.db, foreignAdvisor, env, teams.SolarSense!),
    ).rejects.toMatchObject({ code: 'team_not_found', status: 404 })
  })
})
