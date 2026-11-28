import { desc, eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant } from '../../../core/server/db/client'
import { user } from '../../../core/server/db/schema'
import { loadEnv } from '../../../core/server/env'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { aiAuditLog } from '../../server/db/schema'
import { createMockProvider } from '../../server/providers/mock'
import type { AiProvider } from '../../server/providers/types'
import { chat, getConversation } from '../../server/services/chat'

/**
 * Streamed answers (H6) against a real PostgreSQL: the text arrives in
 * pieces, a cancel keeps what was written and is audited as such, refusals
 * are marked.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({ ...process.env, AI_DEFAULT_PROVIDER: 'mock', AI_MOCK_STREAM_DELAY_MS: '0' })

let founder: RequestContext // Lena Hoffmann, SolarSense

const question = (text: string) => ({ conversationId: null, teamId: null, message: text })

async function lastChatAudit() {
  const [row] = await owner.db
    .select()
    .from(aiAuditLog)
    .where(eq(aiAuditLog.purpose, 'chat'))
    .orderBy(desc(aiAuditLog.createdAt))
    .limit(1)
  return row!
}

beforeAll(async () => {
  const [row] = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.email, 'team@nordstadt.example'))
  const ctx = await buildContext(app.db, modules, row!)
  if (ctx === 'no_membership') throw new Error('no membership')
  founder = ctx
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('streamed chat answers', () => {
  it('hands out the answer in pieces after the question is stored', async () => {
    const events: string[] = []
    let text = ''
    const result = await chat(
      app.db,
      founder,
      env,
      question('Wie bereite ich Kundeninterviews vor?'),
      {
        onStart: ({ conversationId, user }) => {
          events.push('start')
          expect(user).toMatchObject({
            role: 'user',
            content: 'Wie bereite ich Kundeninterviews vor?',
          })
          expect(conversationId).toMatch(/^[0-9a-f-]{36}$/)
        },
        onText: (delta) => {
          if (!events.includes('delta')) events.push('delta')
          text += delta
        },
      },
    )
    expect(events).toEqual(['start', 'delta'])
    expect(text).toBe(result.assistant.content)
    expect(result.assistant.status).toBe('complete')
    expect(result.assistant.sources.length).toBeGreaterThan(0)
    expect(await lastChatAudit()).toMatchObject({ status: 'ok', userId: founder.user.id })
  })

  it('keeps the partial answer of a cancel and audits it as cancelled', async () => {
    const controller = new AbortController()
    let text = ''
    let pieces = 0
    const result = await chat(
      app.db,
      founder,
      env,
      question('Welche Finanzierungsformen gibt es für uns?'),
      {
        provider: createMockProvider({ delayMs: 5 }),
        signal: controller.signal,
        onText: (delta) => {
          text += delta
          if (++pieces === 3) controller.abort()
        },
      },
    )
    expect(result.assistant.status).toBe('cancelled')
    expect(result.assistant.content).toBe(text)
    // What was sent is still named, so the partial text can cite its sources.
    expect(result.assistant.sources.length).toBeGreaterThan(0)
    expect(await lastChatAudit()).toMatchObject({ status: 'cancelled', outputTokens: null })

    const stored = await withTenant(app.db, founder.scope, (tx) =>
      getConversation(tx, founder, result.conversationId),
    )
    expect(stored.messages.at(-1)).toMatchObject({ status: 'cancelled', content: text })
  })

  it('marks refused answers', async () => {
    const refusing: AiProvider = {
      info: { id: 'local', model: 'careful', external: false, configured: true },
      generate: async () => ({
        text: 'Teil',
        model: 'careful',
        inputTokens: 5,
        outputTokens: 1,
        refused: true,
      }),
    }
    const pieces: string[] = []
    const result = await chat(app.db, founder, env, question('Wie finde ich Pilotkunden?'), {
      provider: refusing,
      onText: (delta) => pieces.push(delta),
    })
    expect(pieces).toEqual([])
    expect(result.assistant).toMatchObject({ status: 'refused', content: '' })
    expect(await lastChatAudit()).toMatchObject({ status: 'refused' })
  })

  it('delivers the answer of a provider without streaming as one piece', async () => {
    const plain: AiProvider = {
      info: { id: 'local', model: 'plain', external: false, configured: true },
      generate: async () => ({
        text: 'Eine ganze Antwort.',
        model: 'plain',
        inputTokens: 5,
        outputTokens: 4,
        refused: false,
      }),
    }
    const pieces: string[] = []
    const result = await chat(app.db, founder, env, question('Was ist ein Lean Canvas?'), {
      provider: plain,
      onText: (delta) => pieces.push(delta),
    })
    expect(pieces).toEqual(['Eine ganze Antwort.'])
    expect(result.assistant.content).toBe('Eine ganze Antwort.')
  })
})
