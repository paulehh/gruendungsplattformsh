import { describe, expect, it } from 'vitest'
import type { KnowledgeHit, SemanticHit } from '../../server/services/search'
import { fuseRankings } from '../../server/services/search'

const lexical = (id: string): KnowledgeHit => ({
  articleId: id,
  slug: id,
  title: `Artikel ${id}`,
  summary: '',
  excerpt: `Wörter ${id}`,
  score: 0.5,
  categoryName: null,
  audience: 'all',
  match: 'text',
})
const semantic = (id: string): SemanticHit => ({
  articleId: id,
  slug: id,
  title: `Artikel ${id}`,
  summary: '',
  categoryName: null,
  audience: 'all',
  content: `Bedeutung ${id}`,
  similarity: 0.8,
})

describe('relative score fusion', () => {
  it('ranks hits found by both channels first and marks how each was found', () => {
    const fused = fuseRankings([lexical('a'), lexical('b')], [semantic('b'), semantic('c')], 0.5)
    expect(fused.map((hit) => [hit.articleId, hit.match])).toEqual([
      ['b', 'both'],
      ['a', 'text'],
      ['c', 'meaning'],
    ])
    // The word-based excerpt is kept; meaning-only hits show their best chunk.
    expect(fused[0]!.excerpt).toBe('Wörter b')
    expect(fused[2]!.excerpt).toBe('Bedeutung c')
  })

  it('keeps the lexical order without vector hits', () => {
    expect(fuseRankings([lexical('a'), lexical('b')], [], 0.5).map((hit) => hit.articleId)).toEqual(
      ['a', 'b'],
    )
  })

  it('lets a clearly better vector hit beat weak word matches on common words', () => {
    const weak = (id: string, score: number) => ({ ...lexical(id), score })
    const close = (id: string, similarity: number) => ({ ...semantic(id), similarity })
    const fused = fuseRankings(
      [weak('mvp', 0.3), weak('pitch', 0.25), weak('roles', 0.2)],
      [close('interviews', 0.6), close('pricing', 0.59), close('mvp', 0.58), close('pitch', 0.51)],
      0.5,
    )
    // Rank fusion would put every "both" hit (mvp, pitch) before the best vector hit.
    expect(fused.slice(0, 3).map((hit) => hit.articleId)).toEqual(['mvp', 'interviews', 'pitch'])
    expect(fused.find((hit) => hit.articleId === 'roles')!.score).toBeLessThan(
      fused.find((hit) => hit.articleId === 'interviews')!.score,
    )
  })
})
