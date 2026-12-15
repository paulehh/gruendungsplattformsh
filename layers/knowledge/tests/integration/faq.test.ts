import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { knowledgeArticle } from '../../server/db/schema'
import {
  createArticle,
  getArticle,
  listArticles,
  updateArticle,
} from '../../server/services/articles'
import { listFaq } from '../../server/services/faq'
import { runImport } from '../../server/services/import'
import { retrieveForQuestion } from '../../server/services/search'
import { articleCreateSchema, articleListQuerySchema } from '../../shared/schemas'

/**
 * Cheat sheet of the advisory team (D9) against a real PostgreSQL: entries
 * are articles of type `faq`, always for the advisory team only – in the
 * list, the article page, the retrieval of the assistant and the database.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const NEXTCLOUD = 'Wer bekommt Zugriff auf den gemeinsamen Team-Ordner in der Nextcloud?'
const INVENTIONS = 'Wer ist an der Hochschule für Erfindungsmeldungen zuständig?'

let advisor: RequestContext
let founder: RequestContext
let southAdvisor: RequestContext
const created: string[] = []

async function contextFor(slug: string, emailLocalPart: string): Promise<RequestContext> {
  const [org] = await owner.db.select().from(organization).where(eq(organization.slug, slug))
  const members = await owner.db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(membership)
    .innerJoin(user, eq(user.id, membership.userId))
    .where(eq(membership.organizationId, org!.id))
  const account = members.find((member) => member.email.startsWith(`${emailLocalPart}@`))
  const result = await buildContext(app.db, modules, account!)
  if (result === 'no_membership') throw new Error(`no membership for ${emailLocalPart}`)
  return result
}

const run = <T>(ctx: RequestContext, fn: Parameters<typeof withTenant<T>>[2]) =>
  withTenant(app.db, ctx.scope, fn)

beforeAll(async () => {
  advisor = await contextFor('nordstadt', 'beratung')
  founder = await contextFor('nordstadt', 'team')
  southAdvisor = await contextFor('suedhafen', 'beratung')
})

afterAll(async () => {
  if (created.length) {
    await owner.db.delete(knowledgeArticle).where(inArray(knowledgeArticle.id, created))
  }
  await app.close()
  await owner.close()
})

describe('cheat sheet', () => {
  it('lists the questions of the advisory team by category and searches them', async () => {
    const all = await run(advisor, (tx) => listFaq(tx, advisor, {}))
    expect(all.total).toBe(5)
    const questions = all.groups.flatMap((group) => group.entries.map((entry) => entry.question))
    expect(questions).toContain(NEXTCLOUD)
    // Entries without a category come last.
    expect(all.groups.at(-1)!.categoryId).toBeNull()

    const hits = await run(advisor, (tx) => listFaq(tx, advisor, { q: 'Nextcloud' }))
    expect(hits.total).toBe(1)
    expect(hits.groups[0]!.entries[0]).toMatchObject({ question: NEXTCLOUD, status: 'published' })
    // Words of the answer are found as well.
    const inAnswer = await run(advisor, (tx) => listFaq(tx, advisor, { q: 'Buchungssystem' }))
    expect(inAnswer.total).toBe(1)
  })

  it('is closed to founders everywhere', async () => {
    await expect(run(founder, (tx) => listFaq(tx, founder, {}))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    const list = await run(founder, (tx) =>
      listArticles(tx, founder, articleListQuerySchema.parse({ pageSize: 50, type: 'faq' })),
    )
    expect(list.total).toBe(0)
    const [entry] = await owner.db
      .select()
      .from(knowledgeArticle)
      .where(eq(knowledgeArticle.title, NEXTCLOUD))
    await expect(run(founder, (tx) => getArticle(tx, founder, entry!.slug))).rejects.toMatchObject({
      code: 'article_not_found',
    })
  })

  it('is found by the assistant for the advisory team only', async () => {
    const question = 'Wer ist für Erfindungsmeldungen an der Hochschule zuständig?'
    const forAdvisor = await run(advisor, (tx) => retrieveForQuestion(tx, advisor, { question }))
    const hit = forAdvisor.find((row) => row.title === INVENTIONS)
    expect(hit).toMatchObject({ audience: 'advisors' })
    const forFounder = await run(founder, (tx) => retrieveForQuestion(tx, founder, { question }))
    expect(forFounder.map((row) => row.title)).not.toContain(INVENTIONS)
  })

  it('never crosses organizations', async () => {
    expect((await run(southAdvisor, (tx) => listFaq(tx, southAdvisor, {}))).total).toBe(0)
  })
})

describe('entries stay with the advisory team', () => {
  it('forces the audience when creating, changing and importing', async () => {
    const entry = await run(advisor, (tx) =>
      createArticle(
        tx,
        advisor,
        articleCreateSchema.parse({
          title: 'Testfrage für alle?',
          body: 'Nein.',
          type: 'faq',
          status: 'published',
          audience: 'all',
        }),
      ),
    )
    created.push(entry.id)
    expect(entry.audience).toBe('advisors')
    const reopened = await run(advisor, (tx) =>
      updateArticle(tx, advisor, entry.id, { audience: 'all' }),
    )
    expect(reopened.audience).toBe('advisors')

    const article = await run(advisor, (tx) =>
      createArticle(
        tx,
        advisor,
        articleCreateSchema.parse({ title: 'Wird zur Frage', status: 'published' }),
      ),
    )
    created.push(article.id)
    expect(article.audience).toBe('all')
    const changed = await run(advisor, (tx) =>
      updateArticle(tx, advisor, article.id, { type: 'faq' }),
    )
    expect(changed.audience).toBe('advisors')

    await run(advisor, (tx) =>
      runImport(tx, advisor, {
        format: 'json',
        content: JSON.stringify([
          { title: 'Importierte Frage', type: 'Spickzettel', audience: 'alle', body: 'Antwort' },
        ]),
        dryRun: false,
        defaultStatus: 'published',
      }),
    )
    const [imported] = await owner.db
      .select()
      .from(knowledgeArticle)
      .where(eq(knowledgeArticle.title, 'Importierte Frage'))
    created.push(imported!.id)
    expect(imported).toMatchObject({ type: 'faq', audience: 'advisors' })
  })

  it('is enforced by the database as well', async () => {
    const [org] = await owner.db
      .select()
      .from(organization)
      .where(eq(organization.slug, 'nordstadt'))
    await expect(
      owner.db.insert(knowledgeArticle).values({
        organizationId: org!.id,
        title: 'Frage für alle',
        slug: 'frage-fuer-alle-test',
        type: 'faq',
        audience: 'all',
      }),
    ).rejects.toThrow()
  })
})
