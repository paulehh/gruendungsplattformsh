import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { modules } from '#gp/modules'
import { connectAsApp, connectAsOwner } from '../../../../tests/helpers/db'
import { withTenant } from '../../../core/server/db/client'
import { membership, organization, user } from '../../../core/server/db/schema'
import type { RequestContext } from '../../../core/server/services/context'
import { buildContext } from '../../../core/server/services/context'
import { ForbiddenError } from '../../../core/shared/policy'
import { knowledgeArticle, knowledgeChunk } from '../../server/db/schema'
import {
  createArticle,
  deleteArticle,
  getArticle,
  listArticles,
  updateArticle,
} from '../../server/services/articles'
import { createCategory, deleteCategory, listCategories } from '../../server/services/categories'
import { runImport } from '../../server/services/import'
import {
  findArticlesForReadiness,
  retrieveForQuestion,
  searchKnowledge,
} from '../../server/services/search'
import { articleCreateSchema, articleListQuerySchema } from '../../shared/schemas'

/**
 * Knowledge base against a real PostgreSQL with the unprivileged runtime
 * role: visibility for founders, German full-text retrieval, tenant
 * isolation and the import.
 */
const app = connectAsApp()
const owner = connectAsOwner()

const DRAFT = 'Vertriebskanäle für Hardware-Produkte'
const INTERNAL = 'Leitfaden Erstgespräch (intern)'
const INTERVIEWS = 'Kundeninterviews führen: Leitfaden'
/** Seeded cheat sheet entries (D9): advisory team only. */
const FAQ_ENTRIES = 5

let advisor: RequestContext
let founder: RequestContext
let southAdvisor: RequestContext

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
const listAll = (ctx: RequestContext, query: Record<string, unknown> = {}) =>
  run(ctx, (tx) => listArticles(tx, ctx, articleListQuerySchema.parse({ pageSize: 50, ...query })))

beforeAll(async () => {
  advisor = await contextFor('nordstadt', 'beratung')
  founder = await contextFor('nordstadt', 'team')
  southAdvisor = await contextFor('suedhafen', 'beratung')
})

afterAll(async () => {
  await app.close()
  await owner.close()
})

describe('visibility: founders only see published articles for everyone', () => {
  it('hides drafts and advisors-only articles in the list', async () => {
    const forAdvisor = await listAll(advisor)
    const forFounder = await listAll(founder)
    const titles = (list: typeof forAdvisor) => list.items.map((item) => item.title)

    expect(titles(forAdvisor)).toEqual(expect.arrayContaining([DRAFT, INTERNAL, INTERVIEWS]))
    expect(titles(forFounder)).toContain(INTERVIEWS)
    expect(titles(forFounder)).not.toContain(DRAFT)
    expect(titles(forFounder)).not.toContain(INTERNAL)
    // The draft, the internal guide and the five questions of the cheat sheet (D9).
    expect(forFounder.total).toBe(forAdvisor.total - 2 - FAQ_ENTRIES)
    expect(
      forFounder.items.every((item) => item.status === 'published' && item.audience === 'all'),
    ).toBe(true)
  })

  it('ignores the status filter for founders', async () => {
    const drafts = await listAll(founder, { status: 'draft' })
    expect(drafts.items.every((item) => item.status === 'published')).toBe(true)
    expect((await listAll(advisor, { status: 'draft' })).items.map((item) => item.title)).toEqual([
      DRAFT,
    ])
  })

  it('answers 404 for hidden articles, by slug and by id', async () => {
    const hidden = (await listAll(advisor)).items.filter((item) =>
      [DRAFT, INTERNAL].includes(item.title),
    )
    expect(hidden).toHaveLength(2)
    for (const article of hidden) {
      await expect(
        run(founder, (tx) => getArticle(tx, founder, article.slug)),
      ).rejects.toMatchObject({
        code: 'article_not_found',
      })
      await expect(run(founder, (tx) => getArticle(tx, founder, article.id))).rejects.toMatchObject(
        {
          code: 'article_not_found',
        },
      )
      expect((await run(advisor, (tx) => getArticle(tx, advisor, article.slug))).id).toBe(
        article.id,
      )
    }
  })

  it('keeps hidden articles out of every search and retrieval function', async () => {
    // Words that only occur in the draft / the internal guide.
    for (const query of ['Fachhandel Onlineshop', 'Erstgespräch Beratungsteam']) {
      expect(await run(founder, (tx) => searchKnowledge(tx, founder, { query }))).toEqual([])
      expect(
        await run(founder, (tx) => retrieveForQuestion(tx, founder, { question: query })),
      ).not.toContainEqual(
        expect.objectContaining({ title: expect.stringMatching(/Vertriebskanäle|Erstgespräch/) }),
      )
    }
    expect(
      (
        await run(advisor, (tx) => searchKnowledge(tx, advisor, { query: 'Fachhandel Onlineshop' }))
      ).map((h) => h.title),
    ).toEqual([DRAFT])
    expect(
      (
        await run(advisor, (tx) =>
          retrieveForQuestion(tx, advisor, { question: 'Leitfaden für das Erstgespräch' }),
        )
      )[0]?.title,
    ).toBe(INTERNAL)

    // The draft is linked to customer 4–6: nobody gets drafts as suggestions.
    for (const ctx of [founder, advisor]) {
      const hits = await run(ctx, (tx) =>
        findArticlesForReadiness(tx, ctx, { dimensionKey: 'customer', level: 5 }),
      )
      expect(hits.map((hit) => hit.title)).not.toContain(DRAFT)
    }
  })

  it('lets an advisor ask for the founders view (forFounders)', async () => {
    const question = 'Leitfaden für das Erstgespräch'
    const hits = await run(advisor, (tx) =>
      retrieveForQuestion(tx, advisor, { question, forFounders: true }),
    )
    expect(hits.map((hit) => hit.title)).not.toContain(INTERNAL)
  })

  it('counts only visible articles per category', async () => {
    const count = (list: Awaited<ReturnType<typeof listCategories>>) =>
      list.categories.reduce((sum, category) => sum + category.articleCount, 0) +
      list.uncategorizedCount
    const forAdvisor = await run(advisor, (tx) => listCategories(tx, advisor))
    const forFounder = await run(founder, (tx) => listCategories(tx, founder))
    expect(forAdvisor.categories).toHaveLength(6)
    expect(count(forFounder)).toBe(count(forAdvisor) - 2 - FAQ_ENTRIES)
  })
})

describe('search and retrieval (German full-text search)', () => {
  it('retrieves the right article for a natural-language question', async () => {
    const hits = await run(founder, (tx) =>
      retrieveForQuestion(tx, founder, {
        question: 'Wie führe ich gute Kundeninterviews mit meiner Zielgruppe?',
      }),
    )
    expect(hits[0]).toMatchObject({ title: INTERVIEWS, slug: 'kundeninterviews-fuehren-leitfaden' })
    expect(hits[0]!.excerpt.length).toBeGreaterThan(50)
    expect(hits[0]!.excerpt.length).toBeLessThanOrEqual(1250)
    expect(hits[0]!.score).toBeGreaterThan(0)
    // At most one hit per article, best first.
    expect(new Set(hits.map((hit) => hit.articleId)).size).toBe(hits.length)
    expect(hits.map((hit) => hit.score)).toEqual(
      [...hits.map((hit) => hit.score)].sort((a, b) => b - a),
    )
  })

  it('stems German words and respects the limit', async () => {
    const hits = await run(founder, (tx) =>
      retrieveForQuestion(tx, founder, {
        question: 'Welche Schutzrechte gibt es für eine Erfindung?',
        limit: 2,
      }),
    )
    expect(hits).toHaveLength(2)
    expect(hits.map((hit) => hit.categoryName)).toEqual([
      'Recht & Schutzrechte',
      'Recht & Schutzrechte',
    ])
  })

  it('returns nothing for questions without a match or without words', async () => {
    for (const question of ['Quantenchromodynamik Zwergplanet', '?!', '']) {
      expect(await run(founder, (tx) => retrieveForQuestion(tx, founder, { question }))).toEqual([])
    }
    expect(await run(founder, (tx) => searchKnowledge(tx, founder, { query: '   ' }))).toEqual([])
  })

  it('treats search input as data (no query syntax injection)', async () => {
    const nasty = `'); drop table knowledge_article; -- "unbalanced & | ! :* (`
    await expect(
      run(founder, (tx) => searchKnowledge(tx, founder, { query: nasty })),
    ).resolves.toBeInstanceOf(Array)
    await expect(
      run(founder, (tx) => retrieveForQuestion(tx, founder, { question: nasty })),
    ).resolves.toBeInstanceOf(Array)
    await expect(listAll(founder, { q: nasty.slice(0, 190) })).resolves.toMatchObject({ total: 0 })
    expect((await listAll(founder)).total).toBeGreaterThan(5)
  })

  it('requires all terms in the UI search and highlights matches in the list', async () => {
    const both = await run(founder, (tx) => searchKnowledge(tx, founder, { query: 'Preis Kosten' }))
    expect(both[0]?.title).toMatch(/^Preisfindung/)
    expect(
      await run(founder, (tx) => searchKnowledge(tx, founder, { query: 'Preis Zwergplanet' })),
    ).toEqual([])

    const list = await listAll(founder, { q: 'Vesting' })
    expect(list.items.map((item) => item.title)).toContain('Rollen und Anteile im Gründungsteam')
    expect(list.items[0]!.excerpt).toContain(String.fromCharCode(0xe000))
    // Part of a word still finds the article through its title.
    expect((await listAll(founder, { q: 'Kundeninterv' })).items.map((item) => item.title)).toEqual(
      [INTERVIEWS],
    )
  })

  it('finds articles for a readiness level, most specific range first', async () => {
    const hits = await run(founder, (tx) =>
      findArticlesForReadiness(tx, founder, { dimensionKey: 'technology', level: 3 }),
    )
    expect(hits.map((hit) => hit.title)).toEqual([
      'Vom Mock-up zum MVP',
      'Technologiereifegrade (TRL) verstehen',
    ])
    expect(hits[0]!.score).toBeGreaterThan(hits[1]!.score)
    expect(
      await run(founder, (tx) =>
        findArticlesForReadiness(tx, founder, { dimensionKey: 'technology', level: 8 }),
      ),
    ).toHaveLength(1)
    expect(
      await run(founder, (tx) =>
        findArticlesForReadiness(tx, founder, { dimensionKey: 'unknown', level: 1 }),
      ),
    ).toEqual([])
  })

  it('filters the list by category, type and tag', async () => {
    const categories = await run(founder, (tx) => listCategories(tx, founder))
    const funding = categories.categories.find(
      (category) => category.name === 'Finanzierung & Förderung',
    )!
    const inCategory = await listAll(founder, { categoryId: funding.id })
    expect(inCategory.total).toBe(funding.articleCount)
    expect((await listAll(founder, { type: 'checklist' })).items.map((item) => item.title)).toEqual(
      ['Checkliste Gesellschaftervereinbarung'],
    )
    expect((await listAll(founder, { tag: 'EXIST' })).total).toBe(2)
    const paged = await listAll(founder, { pageSize: 3, page: 2 })
    expect(paged.items).toHaveLength(3)
    expect(paged.page).toBe(2)
  })
})

describe('tenant isolation', () => {
  it('never returns content of another organization', async () => {
    const north = await listAll(advisor)
    const south = await listAll(southAdvisor)
    expect(south.total).toBe(3)
    expect(north.items.some((item) => item.title.includes('Hafenwirtschaft'))).toBe(false)
    expect(south.items.some((item) => item.title === INTERVIEWS)).toBe(false)

    // Each organization only finds its own articles, whatever is asked.
    expect(
      await run(advisor, (tx) =>
        retrieveForQuestion(tx, advisor, { question: 'Hafenwirtschaft Liegeplätze' }),
      ),
    ).toEqual([])
    expect(
      await run(southAdvisor, (tx) =>
        searchKnowledge(tx, southAdvisor, { query: 'Kundeninterviews' }),
      ),
    ).toEqual([])
    const southHits = await run(southAdvisor, (tx) =>
      retrieveForQuestion(tx, southAdvisor, {
        question: 'Wer entscheidet in der Hafenwirtschaft?',
      }),
    )
    expect(southHits[0]?.title).toMatch(/^Hafenwirtschaft verstehen/)

    const foreign = north.items[0]!
    await expect(
      run(southAdvisor, (tx) => getArticle(tx, southAdvisor, foreign.id)),
    ).rejects.toMatchObject({
      code: 'article_not_found',
    })
    await expect(
      run(southAdvisor, (tx) => updateArticle(tx, southAdvisor, foreign.id, { title: 'gekapert' })),
    ).rejects.toMatchObject({ code: 'article_not_found' })
  })

  it('has chunks for every article and none without tenant context', async () => {
    expect(await app.db.select().from(knowledgeChunk)).toHaveLength(0)
    expect(await app.db.select().from(knowledgeArticle)).toHaveLength(0)
    const articles = await owner.db.select({ id: knowledgeArticle.id }).from(knowledgeArticle)
    const chunked = await owner.db
      .selectDistinct({ id: knowledgeChunk.articleId })
      .from(knowledgeChunk)
    expect(chunked).toHaveLength(articles.length)
  })
})

describe('managing content', () => {
  const input = (overrides: Record<string, unknown> = {}) =>
    articleCreateSchema.parse({
      title: 'Testartikel Marktgröße',
      body: 'Erster Text über Marktgröße.',
      ...overrides,
    })

  it('forbids founders to create, change, delete or import', async () => {
    const existing = (await listAll(founder)).items[0]!
    await expect(run(founder, (tx) => createArticle(tx, founder, input()))).rejects.toBeInstanceOf(
      ForbiddenError,
    )
    await expect(
      run(founder, (tx) => updateArticle(tx, founder, existing.id, { title: 'x' })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      run(founder, (tx) => deleteArticle(tx, founder, existing.id)),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      run(founder, (tx) => createCategory(tx, founder, { name: 'X', description: '' })),
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      run(founder, (tx) =>
        runImport(tx, founder, {
          format: 'json',
          content: '[{"title":"x"}]',
          dryRun: true,
          defaultStatus: 'draft',
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('creates a draft, publishes it and keeps chunks and slug in sync', async () => {
    const created = await run(advisor, (tx) =>
      createArticle(
        tx,
        advisor,
        input({ links: [{ dimensionKey: 'customer', levelMin: 7, levelMax: 7 }] }),
      ),
    )
    expect(created).toMatchObject({
      slug: 'testartikel-marktgroesse',
      status: 'draft',
      source: 'manual',
    })
    const second = await run(advisor, (tx) => createArticle(tx, advisor, input()))
    expect(second.slug).toBe('testartikel-marktgroesse-2')

    // Drafts are not retrievable – not even for the advisor who wrote them.
    const question = 'Testartikel Marktgröße'
    for (const ctx of [founder, advisor]) {
      const hits = await run(ctx, (tx) => retrieveForQuestion(tx, ctx, { question }))
      expect(hits.map((hit) => hit.articleId)).not.toContain(created.id)
    }

    const published = await run(advisor, (tx) =>
      updateArticle(tx, advisor, created.id, {
        status: 'published',
        body: 'Neuer Text über Zwergplaneten.',
      }),
    )
    // The slug is stable; the chunks follow the new text.
    expect(published).toMatchObject({ slug: created.slug, status: 'published' })
    expect(
      (
        await run(founder, (tx) => retrieveForQuestion(tx, founder, { question: 'Zwergplaneten' }))
      )[0]?.articleId,
    ).toBe(created.id)
    expect(
      (
        await run(founder, (tx) =>
          findArticlesForReadiness(tx, founder, { dimensionKey: 'customer', level: 7 }),
        )
      ).map((hit) => hit.articleId),
    ).toEqual([created.id])

    await run(advisor, (tx) => deleteArticle(tx, advisor, created.id))
    await run(advisor, (tx) => deleteArticle(tx, advisor, second.id))
    expect(
      await run(founder, (tx) => retrieveForQuestion(tx, founder, { question: 'Zwergplaneten' })),
    ).toEqual([])
  })

  it('validates references and link articles', async () => {
    const foreignCategory = (await run(southAdvisor, (tx) => listCategories(tx, southAdvisor)))
      .categories[0]!
    await expect(
      run(advisor, (tx) => createArticle(tx, advisor, input({ categoryId: foreignCategory.id }))),
    ).rejects.toMatchObject({ code: 'category_not_found' })
    await expect(
      run(advisor, (tx) => createArticle(tx, advisor, input({ type: 'link' }))),
    ).rejects.toMatchObject({
      code: 'url_required',
    })
    expect(() => input({ url: 'javascript:alert(1)' })).toThrow()
  })

  it('refuses to delete a category that still has articles', async () => {
    const used = (await run(advisor, (tx) => listCategories(tx, advisor))).categories[0]!
    await expect(run(advisor, (tx) => deleteCategory(tx, advisor, used.id))).rejects.toMatchObject({
      code: 'category_not_empty',
    })
    await expect(
      run(advisor, (tx) =>
        createCategory(tx, advisor, { name: used.name.toUpperCase(), description: '' }),
      ),
    ).rejects.toMatchObject({ code: 'category_exists' })
  })
})

describe('import', () => {
  const rows = [
    {
      externalId: 'gp-1',
      title: 'Importiert Eins',
      body: 'Text über Zollabwicklung.',
      category: 'Neu importiert',
      dimension: 'funding',
      levelMin: 2,
      levelMax: 3,
    },
    {
      externalId: 'gp-2',
      title: 'Importiert Zwei',
      category: 'Kunden & Markt',
      status: 'published',
    },
    { title: '' },
  ]
  const request = (content: unknown, dryRun: boolean) => ({
    format: 'json' as const,
    content: JSON.stringify(content),
    dryRun,
    defaultStatus: 'draft' as const,
  })

  it('previews without writing', async () => {
    const before = (await listAll(advisor)).total
    const preview = await run(advisor, (tx) => runImport(tx, advisor, request(rows, true)))
    expect(preview).toMatchObject({
      dryRun: true,
      fileError: null,
      created: 2,
      updated: 0,
      skipped: 1,
    })
    expect(preview.rows.map((row) => row.action)).toEqual(['create', 'create', 'skip'])
    expect(preview.rows[0]).toMatchObject({ category: 'Neu importiert', categoryIsNew: true })
    expect(preview.rows[1]).toMatchObject({ categoryIsNew: false })
    expect(preview.rows[2]!.errors).toEqual(['title_required'])
    expect((await listAll(advisor)).total).toBe(before)
    expect((await run(advisor, (tx) => listCategories(tx, advisor))).categories).toHaveLength(6)
  })

  it('creates on the first run and updates by externalId on the second', async () => {
    const first = await run(advisor, (tx) => runImport(tx, advisor, request(rows, false)))
    expect(first).toMatchObject({ created: 2, updated: 0, skipped: 1 })

    const imported = (await listAll(advisor, { q: 'Importiert' })).items
    expect(imported).toHaveLength(2)
    const one = await run(advisor, (tx) => getArticle(tx, advisor, 'importiert-eins'))
    expect(one).toMatchObject({
      source: 'import',
      externalId: 'gp-1',
      status: 'draft',
      categoryName: 'Neu importiert',
      links: [{ dimensionKey: 'funding', levelMin: 2, levelMax: 3 }],
    })
    // Imported drafts are not visible to founders, the explicitly published row is.
    expect((await listAll(founder, { q: 'Importiert' })).items.map((item) => item.title)).toEqual([
      'Importiert Zwei',
    ])

    const changed = [
      { ...rows[0], title: 'Importiert Eins (neu)', body: 'Jetzt mit Frachtbrief.' },
      rows[1],
    ]
    const second = await run(advisor, (tx) => runImport(tx, advisor, request(changed, false)))
    expect(second).toMatchObject({ created: 0, updated: 2, skipped: 0 })
    expect((await listAll(advisor, { q: 'Importiert' })).total).toBe(2)
    const updated = await run(advisor, (tx) => getArticle(tx, advisor, one.id))
    // Same article, same slug and status; new content is searchable.
    expect(updated).toMatchObject({
      slug: 'importiert-eins',
      title: 'Importiert Eins (neu)',
      status: 'draft',
    })
    expect(
      (await run(advisor, (tx) => searchKnowledge(tx, advisor, { query: 'Frachtbrief' }))).map(
        (h) => h.articleId,
      ),
    ).toEqual([one.id])
    expect((await run(advisor, (tx) => listCategories(tx, advisor))).categories).toHaveLength(7)
  })

  it('reports file errors and duplicate external ids', async () => {
    const broken = await run(advisor, (tx) =>
      runImport(tx, advisor, {
        format: 'csv',
        content: 'summary\nx',
        dryRun: false,
        defaultStatus: 'draft',
      }),
    )
    expect(broken).toMatchObject({ fileError: 'missing_title_column', created: 0, rows: [] })

    const duplicate = [
      { externalId: 'dup', title: 'A' },
      { externalId: 'dup', title: 'B' },
    ]
    const preview = await run(advisor, (tx) => runImport(tx, advisor, request(duplicate, true)))
    expect(preview.rows.map((row) => row.errors)).toEqual([[], ['duplicate_external_id']])
    expect(preview).toMatchObject({ created: 1, skipped: 1 })
  })

  it('does not see or touch articles of another organization with the same externalId', async () => {
    const result = await run(southAdvisor, (tx) =>
      runImport(
        tx,
        southAdvisor,
        request([{ externalId: 'gp-1', title: 'Südhafen Import' }], false),
      ),
    )
    expect(result).toMatchObject({ created: 1, updated: 0 })
    expect((await run(advisor, (tx) => getArticle(tx, advisor, 'importiert-eins'))).title).toBe(
      'Importiert Eins (neu)',
    )
  })
})
