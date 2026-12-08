import { and, desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { organization, task, team, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { listTasks } from '../../../core/server/services/tasks'
import { ForbiddenError } from '../../../core/shared/policy'
import { crmConsultationRequest } from '../../../crm/server/db/schema'
import { createAiSuggester } from '../../../readiness/server/services/ai-suggester'
import { getActiveModel } from '../../../readiness/server/services/model'
import { aiAuditLog, aiConversation } from '../../server/db/schema'
import type { AiProvider, AiRequest } from '../../server/providers/types'
import { AiProviderError } from '../../server/providers/types'
import { chat, getConversation, listConversations } from '../../server/services/chat'
import { registerAiContextSource } from '../../server/services/context-sources'
import { releaseClasses } from './matrix-fixture'
import {
  getAssistantStatus,
  listAiAudit,
  updateAiSettings,
  updateTeamConsent,
} from '../../server/services/settings'

/**
 * The assistant against a real PostgreSQL: it acts for one user, the data
 * class matrix and the team opt-in decide what reaches the model, every call
 * is audited, and escalation creates a consultation request for the advisors.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock' })

let nordId: string
let teams: Record<string, string>
let founder: RequestContext // SolarSense, has opted in (seed)
let founderNoConsent: RequestContext // MediTrack, has not
let advisor: RequestContext
let admin: RequestContext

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
const message = (text: string, patch: Record<string, unknown> = {}) => ({
  conversationId: null,
  teamId: null,
  message: text,
  ...patch,
})

async function lastAudit() {
  const [row] = await owner.db
    .select()
    .from(aiAuditLog)
    .orderBy(desc(aiAuditLog.createdAt))
    .limit(1)
  return row!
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
        text: 'Antwort.',
        model: 'test-model',
        inputTokens: 10,
        outputTokens: 3,
        refused: false,
      }
    },
  }
}

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  nordId = org!.id
  const rows = await owner.db.select().from(team).where(eq(team.organizationId, nordId))
  teams = Object.fromEntries(rows.map((row) => [row.name, row.id]))
  founder = await contextOf('team@nordstadt.example')
  founderNoConsent = await contextOf('team2@nordstadt.example')
  advisor = await contextOf('beratung@nordstadt.example')
  admin = await contextOf('admin@nordstadt.example')

  // Nitro plugins do not run here: register the task source the way the plugin does.
  registerAiContextSource({
    id: 'core.tasks',
    moduleId: 'core',
    area: 'tasks',
    dataClass: 'team_internal',
    visibleTo: ['team', 'advisory'],
    async load(db, ctx, teamId) {
      const tasks = await listTasks(db, ctx, { teamId, open: true })
      return tasks.map((entry) => ({
        ref: { type: 'task', id: entry.id },
        title: 'Offene Aufgabe',
        text: entry.title,
      }))
    },
  })
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('chat with retrieval and audit log', () => {
  it('answers from the knowledge base, cites sources and writes an audit entry', async () => {
    const result = await chat(
      app.db,
      founder,
      env,
      message('Wie bereite ich Kundeninterviews vor?'),
    )
    expect(result.assistant.sources.length).toBeGreaterThan(0)
    expect(result.assistant.sources.some((source) => /interview/i.test(source.title))).toBe(true)
    expect(result.assistant.content).toContain('[1]')
    expect(result.assistant.escalation).toBeNull()

    const audit = await lastAudit()
    expect(audit).toMatchObject({
      organizationId: nordId,
      userId: founder.user.id,
      purpose: 'chat',
      providerId: 'mock',
      external: false,
      status: 'ok',
      promptId: 'team-advisor',
      escalated: false,
    })
    expect(audit.dataClasses).toContain('knowledge')
    expect(audit.recordRefs.some((ref) => ref.type === 'knowledge_article')).toBe(true)
  })

  it('uses team data only with the team opt-in', async () => {
    const local = recordingProvider(false)
    await chat(app.db, founder, env, message('Was sind unsere nächsten Aufgaben beim Vertrieb?'), {
      provider: local,
    })
    expect(local.requests[0]!.messages.at(-1)!.content).toContain('Zum Vorhaben')
    expect((await lastAudit()).dataClasses).toContain('team_internal')

    const second = recordingProvider(false)
    const result = await chat(
      app.db,
      founderNoConsent,
      env,
      message('Was sind unsere nächsten Aufgaben beim Vertrieb?'),
      {
        provider: second,
      },
    )
    expect(second.requests[0]!.messages.at(-1)!.content).not.toContain('Zum Vorhaben')
    expect(result.assistant.blockedClasses).toEqual(['team_internal'])
    const audit = await lastAudit()
    expect(audit.dataClasses).not.toContain('team_internal')
    expect(audit.blockedDataClasses).toEqual(['team_internal'])
  })

  it('withholds team data from external providers by default, opt-in or not', async () => {
    const external = recordingProvider(true)
    const result = await chat(
      app.db,
      founder,
      env,
      message('Wie bereite ich Kundeninterviews vor?'),
      { provider: external },
    )
    const sent = external.requests[0]!.messages.at(-1)!.content
    expect(sent).toContain('<kontext>')
    expect(sent).toContain('<fragende_person>Gründer:in</fragende_person>')
    expect(sent).not.toContain('Zum Vorhaben')
    expect(result.assistant.blockedClasses).toEqual(['team_internal'])
    expect(await lastAudit()).toMatchObject({
      external: true,
      providerId: 'mistral',
      blockedDataClasses: ['team_internal'],
    })
  })

  it('tells the model that a member of the advisory team asks – by role, not by name', async () => {
    const provider = recordingProvider(false)
    await chat(
      app.db,
      advisor,
      env,
      message('Wie unterstütze ich ein Team bei der Preisfindung?'),
      {
        provider,
      },
    )
    const sent = provider.requests[0]!.messages.at(-1)!.content
    expect(sent).toContain('<fragende_person>Berater:in der Gründungsberatung</fragende_person>')
    expect(sent).not.toContain(advisor.user.name)
    expect(await lastAudit()).toMatchObject({ promptId: 'team-advisor', promptVersion: 4 })
  })

  it('lets the team withdraw its opt-in – and only the team', async () => {
    await expect(
      as(advisor, (tx) =>
        updateTeamConsent(tx, advisor, teams.SolarSense!, { areas: { readiness: true } }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      as(founderNoConsent, (tx) =>
        updateTeamConsent(tx, founderNoConsent, teams.SolarSense!, { areas: { tasks: true } }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)

    await as(founder, (tx) =>
      updateTeamConsent(tx, founder, teams.SolarSense!, { areas: { tasks: false } }),
    )
    const status = await as(founder, (tx) => getAssistantStatus(tx, founder, env))
    expect(status.teams[0]!.consent).toEqual({
      readiness: true,
      tasks: false,
      ip: false,
      advisory: true,
    })
    const local = recordingProvider(false)
    await chat(app.db, founder, env, message('Was steht bei uns als Nächstes an?'), {
      provider: local,
    })
    expect(local.requests[0]!.messages.at(-1)!.content).not.toContain('Zum Vorhaben')
    await as(founder, (tx) =>
      updateTeamConsent(tx, founder, teams.SolarSense!, { areas: { tasks: true } }),
    )
  })

  it('audits failed calls as well', async () => {
    const failing: AiProvider = {
      info: { id: 'local', model: 'down', external: false, configured: true },
      generate: async () => {
        throw new AiProviderError('ai_unavailable', 'connection refused')
      },
    }
    await expect(
      chat(app.db, founder, env, message('Wie fülle ich ein Canvas aus?'), { provider: failing }),
    ).rejects.toMatchObject({
      code: 'ai_unavailable',
    })
    expect(await lastAudit()).toMatchObject({ status: 'error', model: 'down' })
  })
})

describe('escalation to the advisory team', () => {
  it('creates a consultation request and an internal task, and says so', async () => {
    const result = await chat(
      app.db,
      founder,
      env,
      message('Müssen wir im ersten Jahr schon Umsatzsteuer abführen?'),
    )
    expect(result.assistant.escalation).toEqual({ reason: 'legal_tax', requestCreated: true })

    const [request] = await owner.db
      .select()
      .from(crmConsultationRequest)
      .where(
        and(
          eq(crmConsultationRequest.teamId, teams.SolarSense!),
          eq(crmConsultationRequest.source, 'assistant'),
        ),
      )
      .orderBy(desc(crmConsultationRequest.createdAt))
      .limit(1)
    expect(request).toMatchObject({
      reason: 'legal_tax',
      status: 'open',
      requestedBy: founder.user.id,
    })
    expect(request!.summary).toContain('Umsatzsteuer')
    const [linked] = await owner.db.select().from(task).where(eq(task.id, request!.taskId!))
    expect(linked).toMatchObject({
      kind: 'consultation',
      audience: 'advisors',
      sourceType: 'assistant_escalation',
    })
    expect((await lastAudit()).escalated).toBe(true)

    // The same reason in the same conversation does not create a second request.
    const again = await chat(
      app.db,
      founder,
      env,
      message('Und wie ist das mit der Gewerbesteuer?', { conversationId: result.conversationId }),
    )
    expect(again.assistant.escalation).toEqual({ reason: 'legal_tax', requestCreated: false })
  })

  it('still hands over when the model is down', async () => {
    const failing: AiProvider = {
      info: { id: 'local', model: 'down', external: false, configured: true },
      generate: async () => {
        throw new AiProviderError('ai_unavailable', 'down')
      },
    }
    const result = await chat(
      app.db,
      founder,
      env,
      message('Ich möchte bitte mit einer Beraterin sprechen.'),
      {
        provider: failing,
      },
    )
    expect(result.assistant.escalation).toEqual({
      reason: 'explicit_request',
      requestCreated: true,
    })
    expect(result.assistant.content).toBe('')
  })

  it('does not escalate questions of the advisory team itself', async () => {
    const result = await chat(
      app.db,
      advisor,
      env,
      message('Wie erkläre ich einem Team die Umsatzsteuer?'),
    )
    expect(result.assistant.escalation).toBeNull()
  })
})

describe('privacy and rights', () => {
  it('keeps conversations private to their owner', async () => {
    const mine = await chat(app.db, founder, env, message('Wie finde ich Pilotkund:innen?'))
    const own = await as(founder, (tx) => listConversations(tx, founder))
    expect(own.some((conversation) => conversation.id === mine.conversationId)).toBe(true)

    for (const other of [advisor, admin, founderNoConsent]) {
      const listed = await as(other, (tx) => listConversations(tx, other))
      expect(listed.some((conversation) => conversation.id === mine.conversationId)).toBe(false)
      await expect(
        as(other, (tx) => getConversation(tx, other, mine.conversationId)),
      ).rejects.toMatchObject({
        code: 'conversation_not_found',
      })
      await expect(
        chat(app.db, other, env, message('Weiter?', { conversationId: mine.conversationId })),
      ).rejects.toMatchObject({ code: 'conversation_not_found' })
    }
  })

  it('does not let a founder pull another team into the context', async () => {
    await expect(
      chat(
        app.db,
        founderNoConsent,
        env,
        message('Wie steht SolarSense da?', { teamId: teams.SolarSense! }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('never shows founders advisors-only knowledge', async () => {
    const result = await chat(
      app.db,
      founder,
      env,
      message('Leitfaden für das Erstgespräch in der Beratung'),
    )
    const [conversation] = await owner.db
      .select()
      .from(aiConversation)
      .where(eq(aiConversation.id, result.conversationId))
    expect(conversation!.userId).toBe(founder.user.id)
    expect(
      result.assistant.sources.every((source) => !/Beratungsleitfaden/i.test(source.title)),
    ).toBe(true)
  })

  it('reserves settings and the audit log for admins', async () => {
    await expect(
      as(advisor, (tx) => listAiAudit(tx, advisor, { page: 1, pageSize: 10 })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    const audit = await as(admin, (tx) => listAiAudit(tx, admin, { page: 1, pageSize: 10 }))
    expect(audit.total).toBeGreaterThan(0)
    expect(audit.items[0]).toHaveProperty('dataClasses')

    await expect(
      as(admin, (tx) => updateAiSettings(tx, admin, env, { providerId: 'anthropic', matrix: {} })),
    ).rejects.toMatchObject({ code: 'ai_provider_not_configured' })
    const updated = await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        matrix: { mistral: { team_internal: true } },
      }),
    )
    expect(updated.matrix.mistral.team_internal).toBe(true)
    expect(updated.matrix.anthropic.team_internal).toBe(false)
    await as(admin, (tx) =>
      updateAiSettings(tx, admin, env, {
        providerId: 'mock',
        matrix: { mistral: { team_internal: false } },
      }),
    )
  })

  it('keeps the audit log of another organization invisible', async () => {
    const foreignAdmin = await contextOf('admin@suedhafen.example')
    const audit = await as(foreignAdmin, (tx) =>
      listAiAudit(tx, foreignAdmin, { page: 1, pageSize: 10 }),
    )
    expect(audit.total).toBe(0)
  })
})

describe('AI suggestions for the next readiness level', () => {
  it('grounds suggestions in knowledge base articles and audits the call', async () => {
    const model = (await as(advisor, (tx) => getActiveModel(tx, nordId)))!
    const customer = model.dimensions.find((dimension) => dimension.key === 'customer')!
    const provider = recordingProvider(false)
    // The recording provider answers with a suggestion that cites source 1.
    provider.generate = async (request) => {
      provider.requests.push(request)
      return {
        text: JSON.stringify({
          suggestions: [
            {
              dimensionKey: 'customer',
              title: 'Interviews systematisch auswerten',
              description: 'x',
              sourceIds: [1],
            },
          ],
        }),
        model: 'test-model',
        inputTokens: 1,
        outputTokens: 1,
        refused: false,
      }
    }
    const suggest = createAiSuggester(app.db, advisor, env, { provider })
    const results = await suggest({
      teamId: teams.SolarSense!,
      teamName: 'SolarSense',
      dimensions: [
        {
          dimensionId: customer.id,
          key: 'customer',
          name: customer.name,
          currentLevel: 3,
          nextLevel: customer.levels[3]!,
          selfRationale: 'Zwölf Gespräche geführt.',
          externalRationale: '',
        },
      ],
    })
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ dimensionId: customer.id, targetLevel: 4 })
    expect(results[0]!.sources[0]!.slug.length).toBeGreaterThan(0)
    // SolarSense has opted in for readiness: the rationale is part of the request.
    expect(provider.requests[0]!.messages[0]!.content).toContain('Zwölf Gespräche geführt.')
    expect(await lastAudit()).toMatchObject({
      purpose: 'readiness_suggestions',
      promptId: 'readiness-next-level',
      status: 'ok',
    })

    // MediTrack has not opted in. A local model may still use the rationale
    // for the advisory team (O4) – the audit log says so.
    const meditrack = {
      teamId: teams.MediTrack!,
      teamName: 'MediTrack',
      dimensions: [
        {
          dimensionId: customer.id,
          key: 'customer',
          name: customer.name,
          currentLevel: 3,
          nextLevel: customer.levels[3]!,
          selfRationale: 'Vertrauliche Begründung.',
          externalRationale: '',
        },
      ],
    }
    const local = recordingProvider(false)
    await createAiSuggester(app.db, advisor, env, { provider: local })(meditrack).catch(
      () => undefined,
    )
    expect(local.requests[0]!.messages[0]!.content).toContain('Vertrauliche Begründung.')
    expect(await lastAudit()).toMatchObject({ consentWaived: true, blockedDataClasses: [] })

    // An external model never gets it without the opt-in – even if the
    // organization releases the data class to it.
    const restore = await releaseClasses(owner.db, advisor.organization.id, 'mistral', [
      'team_internal',
    ])
    try {
      const hidden = recordingProvider(true)
      await createAiSuggester(app.db, advisor, env, { provider: hidden })(meditrack).catch(
        () => undefined,
      )
      expect(hidden.requests[0]!.messages[0]!.content).not.toContain('Vertrauliche Begründung.')
      expect(await lastAudit()).toMatchObject({
        consentWaived: false,
        blockedDataClasses: ['team_internal'],
      })
    } finally {
      await restore()
    }
  })
})
