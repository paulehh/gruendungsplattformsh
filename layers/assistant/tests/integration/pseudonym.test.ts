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
import type { EmbeddingProvider } from '../../server/providers/embeddings'
import type { AiProvider, AiRequest } from '../../server/providers/types'
import { chat } from '../../server/services/chat'
import { runEmbedding } from '../../server/services/embeddings'
import { getAiSettings, updateAiSettings } from '../../server/services/settings'

/**
 * Pseudonymization before external calls (H10) against a real PostgreSQL:
 * names of the organization's people and contact data leave as placeholders,
 * answers come back with the real values, the audit log says so – and the
 * organization can switch it off.
 */
const app = connectAsApp()
const owner = connectAsOwner()
const env = loadEnv({
  ...process.env,
  AI_DEFAULT_PROVIDER: 'mock',
  AI_DEFAULT_EMBEDDING_PROVIDER: 'none',
})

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

/** External model that answers with the placeholder it was given, in small pieces. */
function externalProvider(): AiProvider & { requests: AiRequest[] } {
  const requests: AiRequest[] = []
  const answer = (request: AiRequest) => {
    const placeholder = request.messages.at(-1)!.content.match(/\[Person \d+\]/)?.[0] ?? 'niemandem'
    return `Sprechen Sie zuerst mit ${placeholder}.`
  }
  return {
    requests,
    info: { id: 'mistral', model: 'test-model', external: true, configured: true },
    async generate(request) {
      requests.push(request)
      return {
        text: answer(request),
        model: 'test-model',
        inputTokens: 5,
        outputTokens: 5,
        refused: false,
      }
    },
    async stream(request, { onText }) {
      requests.push(request)
      const text = answer(request)
      for (let i = 0; i < text.length; i += 4) onText(text.slice(i, i + 4))
      return { text, model: 'test-model', inputTokens: 5, outputTokens: 5, refused: false }
    },
  }
}

async function lastAudit() {
  const [row] = await owner.db
    .select()
    .from(aiAuditLog)
    .orderBy(desc(aiAuditLog.createdAt))
    .limit(1)
  return row!
}

const question = {
  conversationId: null,
  teamId: null,
  message:
    'Wie bereite ich das Gespräch mit Sophie Brandt vor? Sie ist unter sophie.brandt@meditrack.example und 0171 2345678 erreichbar.',
}

beforeAll(async () => {
  advisor = await contextOf('beratung@nordstadt.example')
  admin = await contextOf('admin@nordstadt.example')
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('pseudonymization before external calls', () => {
  it('sends placeholders and shows the real names in the answer', async () => {
    const external = externalProvider()
    const result = await chat(app.db, advisor, env, question, { provider: external })

    const sent = external.requests[0]!
    const content = sent.messages.at(-1)!.content
    expect(content).toContain('[Person 1]')
    expect(content).toContain('[E-Mail 1]')
    expect(content).toContain('[Telefon 1]')
    expect(content).not.toMatch(/Sophie|Brandt|meditrack|2345678/)
    expect(sent.system).toContain('Platzhalter wie [Person 1]')

    expect(result.assistant.content).toBe('Sprechen Sie zuerst mit Sophie Brandt.')
    expect(await lastAudit()).toMatchObject({
      purpose: 'chat',
      external: true,
      pseudonymized: true,
    })
  })

  it('asks for an answer in the language of the person (M7)', async () => {
    const german = externalProvider()
    await chat(app.db, advisor, env, question, { provider: german })
    expect(german.requests[0]!.system).not.toContain('British English')
    expect(german.requests[0]!.locale).toBe('de')

    const english = externalProvider()
    await chat(app.db, { ...advisor, locale: 'en' }, env, question, { provider: english })
    expect(english.requests[0]!.system).toContain('Answer in British English')
    expect(english.requests[0]!.locale).toBe('en')
  })

  it('maps placeholders back while the answer streams', async () => {
    let streamed = ''
    const result = await chat(app.db, advisor, env, question, {
      provider: externalProvider(),
      onText: (delta) => {
        streamed += delta
      },
    })
    expect(streamed).toBe('Sprechen Sie zuerst mit Sophie Brandt.')
    expect(result.assistant.content).toBe(streamed)
  })

  it('also applies to external embeddings', async () => {
    const texts: string[] = []
    const embedder: EmbeddingProvider = {
      info: { id: 'mistral', model: 'test-embed', external: true, configured: true },
      minSimilarity: 0.5,
      async embed(input) {
        texts.push(...input)
        return { vectors: input.map(() => [1, 0]), inputTokens: 1 }
      },
    }
    await runEmbedding(app.db, advisor, embedder, {
      purpose: 'search',
      items: [{ text: 'Notizen von Lena Hoffmann', dataClass: null }],
    })
    expect(texts).toEqual(['Notizen von [Person 1]'])
    expect(await lastAudit()).toMatchObject({ purpose: 'search', pseudonymized: true })
  })

  it('can be switched off by the organization', async () => {
    await withTenant(app.db, admin.scope, (tx) =>
      updateAiSettings(tx, admin, env, { providerId: 'mock', pseudonymize: false, matrix: {} }),
    )
    try {
      const external = externalProvider()
      await chat(app.db, advisor, env, question, { provider: external })
      expect(external.requests[0]!.messages.at(-1)!.content).toContain('Sophie Brandt')
      expect(await lastAudit()).toMatchObject({ pseudonymized: false })
    } finally {
      const settings = await withTenant(app.db, admin.scope, (tx) =>
        updateAiSettings(tx, admin, env, { providerId: 'mock', pseudonymize: true, matrix: {} }),
      )
      expect(settings.pseudonymize).toBe(true)
    }
    const settings = await withTenant(app.db, admin.scope, (tx) => getAiSettings(tx, admin, env))
    expect(settings.pseudonymize).toBe(true)
  })

  it('leaves local models alone', async () => {
    const local = {
      ...externalProvider(),
      info: { id: 'local' as const, model: 'm', external: false, configured: true },
    }
    await chat(app.db, advisor, env, question, { provider: local })
    expect(local.requests[0]!.messages.at(-1)!.content).toContain('Sophie Brandt')
    expect(await lastAudit()).toMatchObject({ external: false, pseudonymized: false })
  })
})
