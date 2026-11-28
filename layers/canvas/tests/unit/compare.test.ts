import { describe, expect, it } from 'vitest'
import { compareContents, summarize } from '../../shared/compare'
import { emptyContent } from '../../shared/content'

describe('compareContents', () => {
  it('classifies every note of both states', () => {
    const before = emptyContent()
    before.customer_segments = [
      { id: 'a', text: 'Mieter:innen' },
      { id: 'b', text: 'Vermieter:innen' },
      { id: 'c', text: 'Baumärkte' },
    ]
    before.channels = [{ id: 'd', text: 'Messe' }]
    const after = emptyContent()
    after.customer_segments = [
      { id: 'a', text: 'Mieter:innen' },
      { id: 'b', text: 'Vermieter:innen in Städten' },
      { id: 'e', text: 'Hausverwaltungen' },
    ]
    after.key_partners = [{ id: 'c', text: 'Baumärkte' }]
    after.channels = [{ id: 'd', text: 'Fachmesse' }]

    const comparison = compareContents(before, after)
    const segments = comparison.find((entry) => entry.field === 'customer_segments')!
    expect(segments.changes).toEqual([
      { id: 'a', kind: 'unchanged', text: 'Mieter:innen' },
      {
        id: 'b',
        kind: 'changed',
        text: 'Vermieter:innen in Städten',
        previousText: 'Vermieter:innen',
      },
      { id: 'e', kind: 'added', text: 'Hausverwaltungen' },
    ])
    expect(comparison.find((entry) => entry.field === 'key_partners')!.changes).toEqual([
      { id: 'c', kind: 'moved', text: 'Baumärkte', previousField: 'customer_segments' },
    ])
    expect(summarize(comparison)).toEqual({ added: 1, removed: 0, changed: 2, moved: 1 })
    expect(comparison.map((entry) => entry.field)).toHaveLength(9)
  })

  it('lists removed notes in the field they were in', () => {
    const before = emptyContent()
    before.revenue_streams = [{ id: 'x', text: 'Abo' }]
    const comparison = compareContents(before, emptyContent())
    expect(comparison.find((entry) => entry.field === 'revenue_streams')!.changes).toEqual([
      { id: 'x', kind: 'removed', text: 'Abo' },
    ])
    expect(summarize(comparison).removed).toBe(1)
  })

  it('reports a moved note that was also edited with its old text', () => {
    const before = emptyContent()
    before.channels = [{ id: 'm', text: 'alt' }]
    const after = emptyContent()
    after.key_resources = [{ id: 'm', text: 'neu' }]
    const moved = compareContents(before, after).find((entry) => entry.field === 'key_resources')!
    expect(moved.changes[0]).toEqual({
      id: 'm',
      kind: 'moved',
      text: 'neu',
      previousText: 'alt',
      previousField: 'channels',
    })
  })
})
