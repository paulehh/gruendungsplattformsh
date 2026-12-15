import { and, eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import type { Tx } from '../../../core/server/db/client'
import { withTenant } from '../../../core/server/db/client'
import { auditLog, organization, team, teamModule, user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { aiConversation, aiMessage } from '../../server/db/schema'
import type { AiProvider, AiRequest } from '../../server/providers/types'
import { registerBuiltinSources } from '../../server/services/builtin-sources'
import { chat, getConversation, listConversations } from '../../server/services/chat'
import { listSharedWithMe, setConversationShares } from '../../server/services/conversation-shares'

/**
 * Shared conversations (H18, ADR 0026) against a real PostgreSQL: only the
 * circle a share names may read it, only the owner writes, a conversation
 * that used data a recipient may not see cannot be shared with them, and
 * while it is shared the assistant leaves such data out.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock' })

let nordId: string
let solarsense: string
let founder: RequestContext // SolarSense
let teammate: RequestContext // SolarSense
let otherFounder: RequestContext // MediTrack
let advisor: RequestContext
let admin: RequestContext
let foreignAdmin: RequestContext // Südhafen
const created: string[] = []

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
const ask = (text: string, patch: { conversationId?: string; teamId?: string } = {}) => ({
  conversationId: patch.conversationId ?? null,
  teamId: patch.teamId ?? null,
  message: text,
})

/** Model on the operator's infrastructure that records what it was sent. */
function recordingProvider(): AiProvider & { requests: AiRequest[] } {
  const requests: AiRequest[] = []
  return {
    requests,
    info: { id: 'local', model: 'test-model', external: false, configured: true },
    async generate(request) {
      requests.push(request)
      return {
        text: 'Antwort.',
        model: 'test-model',
        inputTokens: 1,
        outputTokens: 1,
        refused: false,
      }
    },
  }
}

async function startConversation(ctx: RequestContext, text: string, teamId?: string) {
  const provider = recordingProvider()
  const result = await chat(app.db, ctx, env, ask(text, { teamId }), { provider })
  created.push(result.conversationId)
  return { id: result.conversationId, provider, answer: result.assistant }
}

beforeAll(async () => {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, 'nordstadt'))
  nordId = org!.id
  const [row] = await owner.db
    .select({ id: team.id })
    .from(team)
    .where(and(eq(team.organizationId, nordId), eq(team.name, 'SolarSense')))
  solarsense = row!.id
  founder = await contextOf('team@nordstadt.example')
  teammate = await contextOf('tarek@nordstadt.example')
  otherFounder = await contextOf('team2@nordstadt.example')
  advisor = await contextOf('beratung@nordstadt.example')
  admin = await contextOf('admin@nordstadt.example')
  foreignAdmin = await contextOf('admin@suedhafen.example')
  // Nitro plugins do not run here: register the sources the assistant brings itself.
  registerBuiltinSources()
})

afterAll(async () => {
  if (created.length) {
    await owner.db.delete(auditLog).where(inArray(auditLog.entityId, created))
    await owner.db.delete(aiConversation).where(inArray(aiConversation.id, created))
  }
  await app.close()
  await owner.close()
})

describe('sharing a conversation', () => {
  it('lets only the circle of a share read it – and only the owner write', async () => {
    const { id } = await startConversation(founder, 'Wie bereite ich Kundeninterviews vor?')
    const own = await as(founder, (tx) => getConversation(tx, founder, id))
    expect(own.owner).toBeNull()
    expect(own.conversation.sharedWith).toEqual([])
    expect(own.shareable).toEqual(['team', 'advisory'])

    // Private until shared.
    await expect(as(teammate, (tx) => getConversation(tx, teammate, id))).rejects.toMatchObject({
      status: 404,
    })

    expect(await as(founder, (tx) => setConversationShares(tx, founder, id, ['team']))).toEqual([
      'team',
    ])
    const read = await as(teammate, (tx) => getConversation(tx, teammate, id))
    expect(read.owner).toEqual({ name: founder.user.name })
    expect(read.shareable).toEqual([])
    expect(read.messages.map((m) => m.role)).toEqual(['user', 'assistant'])
    expect((await as(teammate, (tx) => listSharedWithMe(tx, teammate))).map((c) => c.id)).toContain(
      id,
    )
    expect(
      (await as(founder, (tx) => listConversations(tx, founder))).find((c) => c.id === id),
    ).toMatchObject({ sharedWith: ['team'] })

    // Not the other team, not the advisory team, not another organization.
    for (const ctx of [otherFounder, advisor, foreignAdmin]) {
      await expect(as(ctx, (tx) => getConversation(tx, ctx, id))).rejects.toMatchObject({
        status: 404,
      })
      expect((await as(ctx, (tx) => listSharedWithMe(tx, ctx))).map((c) => c.id)).not.toContain(id)
    }

    // Recipients read only: they can neither continue nor change the share.
    await expect(
      chat(app.db, teammate, env, ask('Und weiter?', { conversationId: id })),
    ).rejects.toMatchObject({ status: 404 })
    await expect(
      as(teammate, (tx) => setConversationShares(tx, teammate, id, ['team', 'advisory'])),
    ).rejects.toMatchObject({ status: 404 })

    // The share belongs to the conversation: later messages are shared too.
    await chat(
      app.db,
      founder,
      env,
      ask('Wie viele Interviews brauche ich?', { conversationId: id }),
    )
    expect((await as(teammate, (tx) => getConversation(tx, teammate, id))).messages).toHaveLength(4)

    // The advisory team as well, then revoke both.
    await as(founder, (tx) => setConversationShares(tx, founder, id, ['team', 'advisory']))
    for (const ctx of [advisor, admin]) {
      expect((await as(ctx, (tx) => getConversation(tx, ctx, id))).owner).toEqual({
        name: founder.user.name,
      })
    }
    expect(await as(founder, (tx) => setConversationShares(tx, founder, id, []))).toEqual([])
    for (const ctx of [teammate, advisor]) {
      await expect(as(ctx, (tx) => getConversation(tx, ctx, id))).rejects.toMatchObject({
        status: 404,
      })
    }

    const logged = await owner.db
      .select({ action: auditLog.action, meta: auditLog.meta })
      .from(auditLog)
      .where(eq(auditLog.entityId, id))
    expect(logged.filter((row) => row.action === 'assistant.conversation.shared')).toHaveLength(2)
    expect(logged.filter((row) => row.action === 'assistant.conversation.unshared')).toHaveLength(2)
  })

  it('shows a conversation shared with the team only while the team has the assistant (M15)', async () => {
    const { id } = await startConversation(founder, 'Welche Förderprogramme passen zu uns?')
    await as(founder, (tx) => setConversationShares(tx, founder, id, ['team']))
    const where = and(eq(teamModule.teamId, solarsense), eq(teamModule.moduleId, 'assistant'))
    const [row] = await owner.db.delete(teamModule).where(where).returning()
    try {
      const tarek = await contextOf('tarek@nordstadt.example')
      expect(tarek.isModuleEnabled('assistant')).toBe(false)
      expect((await as(tarek, (tx) => listSharedWithMe(tx, tarek))).map((c) => c.id)).not.toContain(
        id,
      )
      await expect(as(tarek, (tx) => getConversation(tx, tarek, id))).rejects.toMatchObject({
        status: 404,
      })
      // Founders talk only about teams that have the assistant.
      await expect(
        chat(app.db, tarek, env, ask('Und jetzt?', { teamId: solarsense }), {
          provider: recordingProvider(),
        }),
      ).rejects.toBeInstanceOf(ForbiddenError)
    } finally {
      await owner.db.insert(teamModule).values(row!)
    }
    expect((await as(teammate, (tx) => getConversation(tx, teammate, id))).owner).toEqual({
      name: founder.user.name,
    })
  })

  it('refuses to share with the team what used internal notes of the advisory team', async () => {
    const { id, provider } = await startConversation(
      advisor,
      'Was haben wir mit dem Team zuletzt besprochen?',
      solarsense,
    )
    // The model on the operator's infrastructure got the internal notes (O4) …
    expect(provider.requests[0]!.messages.at(-1)!.content).toContain('Beratungsnotiz')
    const [answer] = await owner.db
      .select({ meta: aiMessage.meta })
      .from(aiMessage)
      .where(and(eq(aiMessage.conversationId, id), eq(aiMessage.role, 'assistant')))
    expect(answer!.meta.visibleTo).toEqual(['advisory'])

    // … so the team may not read the conversation; colleagues may.
    expect((await as(advisor, (tx) => getConversation(tx, advisor, id))).shareable).toEqual([
      'advisory',
    ])
    await expect(
      as(advisor, (tx) => setConversationShares(tx, advisor, id, ['team'])),
    ).rejects.toMatchObject({ status: 409, code: 'conversation_not_shareable' })
    await as(advisor, (tx) => setConversationShares(tx, advisor, id, ['advisory']))
    expect((await as(admin, (tx) => getConversation(tx, admin, id))).owner).toEqual({
      name: advisor.user.name,
    })
  })

  it('leaves out what the team may not see while the conversation is shared with it', async () => {
    // A fresh conversation about the team, shared before the first question.
    const [row] = await as(advisor, (tx) =>
      tx
        .insert(aiConversation)
        .values({
          organizationId: nordId,
          userId: advisor.user.id,
          teamId: solarsense,
          title: 'Vorbereitung',
        })
        .returning(),
    )
    created.push(row!.id)
    await as(advisor, (tx) => setConversationShares(tx, advisor, row!.id, ['team']))

    const provider = recordingProvider()
    const result = await chat(
      app.db,
      advisor,
      env,
      ask('Was haben wir mit dem Team zuletzt besprochen?', { conversationId: row!.id }),
      { provider },
    )
    const sent = provider.requests[0]!.messages.at(-1)!.content
    expect(sent).not.toContain('Beratungsnotiz')
    expect(result.assistant.limitedByShare).toBe(true)
    // The team reads the answer – it holds nothing the team may not see.
    const read = await as(founder, (tx) => getConversation(tx, founder, row!.id))
    expect(read.messages.at(-1)!.limitedByShare).toBe(true)
  })

  it('shares with a team only a conversation about that team', async () => {
    const { id } = await startConversation(advisor, 'Wie unterstütze ich ein Team beim Pitch?')
    expect((await as(advisor, (tx) => getConversation(tx, advisor, id))).shareable).toEqual([
      'advisory',
    ])
    await expect(
      as(advisor, (tx) => setConversationShares(tx, advisor, id, ['team'])),
    ).rejects.toMatchObject({ status: 409 })
  })
})
