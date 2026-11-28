import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { DomainError } from '../../../core/shared/errors'
import { normalizeContent } from '../../shared/content'
import {
  applyOperation,
  applyOperations,
  createDoc,
  encodeDoc,
  notesMap,
  readContent,
  replaceContent,
  validateDoc,
} from '../../shared/doc'
import type { FieldKey } from '../../shared/fields'
import { MAX_NOTES_PER_FIELD } from '../../shared/fields'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const texts = (doc: Y.Doc, field: FieldKey) => readContent(doc)[field].map((note) => note.text)

/** Exchanges all missing updates between two documents (what the server relays). */
function sync(a: Y.Doc, b: Y.Doc) {
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a, Y.encodeStateVector(b)))
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)))
}

function seeded() {
  const doc = createDoc()
  applyOperations(doc, [
    { type: 'add', id: id(1), field: 'customer_segments', text: 'Mieter:innen' },
    { type: 'add', id: id(2), field: 'customer_segments', text: 'Vermieter:innen' },
    { type: 'add', id: id(3), field: 'channels', text: 'Baumarkt' },
  ])
  return doc
}

describe('canvas document operations', () => {
  it('adds notes at the end or at a given position', () => {
    const doc = seeded()
    applyOperation(doc, {
      type: 'add',
      id: id(4),
      field: 'customer_segments',
      text: 'Hausverwaltungen',
      index: 1,
    })
    expect(texts(doc, 'customer_segments')).toEqual([
      'Mieter:innen',
      'Hausverwaltungen',
      'Vermieter:innen',
    ])
    expect(texts(doc, 'channels')).toEqual(['Baumarkt'])
  })

  it('is idempotent: repeating an add or touching a deleted note changes nothing', () => {
    const doc = seeded()
    expect(
      applyOperation(doc, { type: 'add', id: id(1), field: 'channels', text: 'Doppelt' }),
    ).toBe(false)
    expect(applyOperation(doc, { type: 'remove', id: id(9) })).toBe(false)
    expect(applyOperation(doc, { type: 'update', id: id(9), text: 'x' })).toBe(false)
    expect(applyOperation(doc, { type: 'update', id: id(1), text: 'Mieter:innen' })).toBe(false)
    expect(
      applyOperation(doc, { type: 'move', id: id(1), field: 'customer_segments', index: 0 }),
    ).toBe(false)
  })

  it('updates, moves and removes notes', () => {
    const doc = seeded()
    applyOperations(doc, [
      { type: 'update', id: id(1), text: 'Mieter:innen mit Balkon' },
      { type: 'move', id: id(2), field: 'customer_segments', index: 0 },
      { type: 'move', id: id(3), field: 'customer_segments', index: 1 },
    ])
    expect(texts(doc, 'customer_segments')).toEqual([
      'Vermieter:innen',
      'Baumarkt',
      'Mieter:innen mit Balkon',
    ])
    expect(texts(doc, 'channels')).toEqual([])
    applyOperation(doc, { type: 'remove', id: id(3) })
    expect(texts(doc, 'customer_segments')).toEqual(['Vermieter:innen', 'Mieter:innen mit Balkon'])
  })

  it('refuses more notes than a field may hold', () => {
    const doc = createDoc()
    applyOperations(
      doc,
      Array.from({ length: MAX_NOTES_PER_FIELD }, (_, n) => ({
        type: 'add' as const,
        id: id(n + 1),
        field: 'channels' as const,
        text: `Kanal ${n + 1}`,
      })),
    )
    const full = () =>
      applyOperation(doc, { type: 'add', id: id(999), field: 'channels', text: 'Zu viel' })
    expect(full).toThrow(DomainError)
    expect(full).toThrow('canvas_field_full')
  })

  it('survives the round trip through the stored state', () => {
    const doc = seeded()
    expect(readContent(createDoc(encodeDoc(doc)))).toEqual(readContent(doc))
  })
})

describe('concurrent editing', () => {
  it('keeps both a move and a concurrent edit of the same note', () => {
    const a = seeded()
    const b = createDoc(encodeDoc(a))
    applyOperation(a, { type: 'move', id: id(1), field: 'value_propositions', index: 0 })
    applyOperation(b, { type: 'update', id: id(1), text: 'Mieter:innen in Städten' })
    sync(a, b)
    expect(readContent(a)).toEqual(readContent(b))
    expect(readContent(a).value_propositions).toEqual([
      { id: id(1), text: 'Mieter:innen in Städten' },
    ])
    expect(texts(a, 'customer_segments')).toEqual(['Vermieter:innen'])
  })

  it('never duplicates a note that two people move at the same time', () => {
    const a = seeded()
    const b = createDoc(encodeDoc(a))
    applyOperation(a, { type: 'move', id: id(3), field: 'key_partners', index: 0 })
    applyOperation(b, { type: 'move', id: id(3), field: 'revenue_streams', index: 0 })
    sync(a, b)
    const content = readContent(a)
    expect(content).toEqual(readContent(b))
    const all = Object.values(content).flat()
    expect(all.filter((note) => note.id === id(3))).toHaveLength(1)
  })

  it('orders notes inserted at the same spot and can insert between them later', () => {
    const a = seeded()
    const b = createDoc(encodeDoc(a))
    applyOperation(a, { type: 'add', id: id(10), field: 'channels', text: 'Online-Shop' })
    applyOperation(b, { type: 'add', id: id(11), field: 'channels', text: 'Messe' })
    sync(a, b)
    expect(readContent(a).channels).toEqual(readContent(b).channels)
    expect(readContent(a).channels).toHaveLength(3)
    // Both new notes got the same position; inserting between them renumbers the field.
    applyOperation(a, { type: 'add', id: id(12), field: 'channels', text: 'Dazwischen', index: 2 })
    expect(texts(a, 'channels')[2]).toBe('Dazwischen')
    expect(readContent(a).channels).toHaveLength(4)
  })
})

describe('replaceContent', () => {
  it('restores a snapshot exactly and keeps note ids', () => {
    const doc = seeded()
    const snapshot = readContent(doc)
    applyOperations(doc, [
      { type: 'remove', id: id(1) },
      { type: 'update', id: id(2), text: 'geändert' },
      { type: 'add', id: id(5), field: 'cost_structure', text: 'Neu' },
      { type: 'move', id: id(3), field: 'key_partners', index: 0 },
    ])
    replaceContent(doc, snapshot)
    expect(readContent(doc)).toEqual(snapshot)
  })
})

describe('validateDoc and malformed data', () => {
  it('accepts documents written by the operations', () => {
    expect(validateDoc(seeded())).toBeNull()
  })

  it('rejects unknown top-level types, invalid notes and overfull fields', () => {
    const foreign = seeded()
    foreign.getMap('other').set('x', 1)
    expect(validateDoc(foreign)).toBe('canvas_invalid_document')
    // …also after the update has travelled to another document (what the server sees).
    expect(validateDoc(createDoc(encodeDoc(foreign)))).toBe('canvas_invalid_document')

    const invalid = seeded()
    notesMap(invalid).get(id(1))!.set('field', 'nonsense')
    expect(validateDoc(invalid)).toBe('canvas_invalid_document')
    // The reader skips what it cannot show.
    expect(texts(invalid, 'customer_segments')).toEqual(['Vermieter:innen'])

    const tooLong = seeded()
    notesMap(tooLong).get(id(1))!.set('text', 'x'.repeat(1000))
    expect(validateDoc(tooLong)).toBe('canvas_invalid_document')

    const overfull = createDoc()
    overfull.transact(() => {
      for (let n = 0; n <= MAX_NOTES_PER_FIELD; n++) {
        const note = new Y.Map<string>()
        note.set('field', 'channels')
        note.set('position', 'a0')
        note.set('text', 'x')
        notesMap(overfull).set(id(n + 1), note)
      }
    })
    expect(validateDoc(overfull)).toBe('canvas_field_full')
  })

  it('normalizes stored snapshots', () => {
    const content = normalizeContent({
      channels: [{ id: id(1), text: 'ok' }, { id: id(1), text: 'doppelt' }, { text: 'ohne id' }],
      unknown_field: [{ id: id(2), text: 'weg' }],
      customer_segments: 'kein Array',
    })
    expect(content.channels).toEqual([{ id: id(1), text: 'ok' }])
    expect(content.customer_segments).toEqual([])
    expect(Object.keys(content)).toHaveLength(9)
  })
})
