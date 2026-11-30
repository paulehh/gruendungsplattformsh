import { describe, expect, it } from 'vitest'
import { toSourceDto } from '../../shared/types'

describe('sources under an answer', () => {
  it('keeps answers stored before search sources linked to the knowledge base', () => {
    expect(toSourceDto({ articleId: 'a1', slug: 'pitch-deck', title: 'Pitch-Deck' })).toEqual({
      key: 'knowledge_article:a1',
      title: 'Pitch-Deck',
      href: '/wissen/pitch-deck',
      external: false,
    })
  })

  it('passes current sources through unchanged', () => {
    const source = {
      key: 'news_item:n1',
      title: 'Förderhinweis: Stipendium',
      href: 'https://foerderung.example/stipendium',
      external: true,
    }
    expect(toSourceDto(source)).toBe(source)
  })
})
