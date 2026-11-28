import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'
import * as Y from 'yjs'
import { conflict } from '../../core/shared/errors'
import type { CanvasContent } from './content'
import { emptyContent } from './content'
import type { FieldKey } from './fields'
import { FIELD_KEYS, MAX_NOTES_PER_FIELD, MAX_NOTE_LENGTH, isFieldKey } from './fields'
import type { CanvasOperation } from './schemas'

/**
 * The canvas as a Yjs document – the same code runs in the browser and on
 * the server.
 *
 * Structure: one top-level map `notes` (note id → map with `field`,
 * `position`, `text`). The order inside a field comes from a fractional
 * index (`position`) instead of an array: moving a note only changes two
 * values, so a move and a concurrent edit of the same note both survive, and
 * two people moving the same note can never duplicate it.
 */

const NOTES = 'notes'
type NoteMap = Y.Map<string>

interface Entry {
  id: string
  field: FieldKey
  position: string
  text: string
}

export function notesMap(doc: Y.Doc): Y.Map<NoteMap> {
  return doc.getMap<NoteMap>(NOTES)
}

export function createDoc(state?: Uint8Array | null): Y.Doc {
  const doc = new Y.Doc()
  if (state?.length) Y.applyUpdate(doc, state)
  return doc
}

export function encodeDoc(doc: Y.Doc): Uint8Array {
  return Y.encodeStateAsUpdate(doc)
}

// Fractional index keys compare by code unit, not by locale.
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const byPosition = (a: Entry, b: Entry) => compare(a.position, b.position) || compare(a.id, b.id)

/** Raw notes of the document, valid or not. */
function rawNotes(
  doc: Y.Doc,
): Array<{ id: string; field: unknown; position: unknown; text: unknown }> {
  const list: Array<{ id: string; field: unknown; position: unknown; text: unknown }> = []
  notesMap(doc).forEach((note, id) => {
    if (!(note instanceof Y.Map)) {
      list.push({ id, field: undefined, position: undefined, text: undefined })
      return
    }
    list.push({
      id,
      field: note.get('field'),
      position: note.get('position'),
      text: note.get('text'),
    })
  })
  return list
}

/** Valid notes in display order; anything malformed is skipped. */
function entries(doc: Y.Doc): Entry[] {
  const list: Entry[] = []
  for (const note of rawNotes(doc)) {
    const { id, field, position, text } = note
    if (!isFieldKey(field) || typeof position !== 'string' || typeof text !== 'string') continue
    list.push({ id, field, position, text: text.slice(0, MAX_NOTE_LENGTH) })
  }
  return list.sort(byPosition)
}

export function readContent(doc: Y.Doc): CanvasContent {
  const content = emptyContent()
  for (const entry of entries(doc)) content[entry.field].push({ id: entry.id, text: entry.text })
  return content
}

/**
 * Checks a document received from a client against the rules that the
 * operations below enforce. Returns an error code, or `null` if it is fine.
 * The server runs this on a copy before it accepts a realtime update; it
 * passes a higher `maxPerField` there because two people adding the last
 * free note at the same moment legitimately end up above the limit.
 */
export function validateDoc(doc: Y.Doc, maxPerField = MAX_NOTES_PER_FIELD): string | null {
  for (const name of doc.share.keys()) if (name !== NOTES) return 'canvas_invalid_document'
  const perField = new Map<FieldKey, number>()
  for (const { field, position, text } of rawNotes(doc)) {
    if (!isFieldKey(field) || typeof position !== 'string' || typeof text !== 'string') {
      return 'canvas_invalid_document'
    }
    if (text.length > MAX_NOTE_LENGTH || position.length > 200) return 'canvas_invalid_document'
    const count = (perField.get(field) ?? 0) + 1
    if (count > maxPerField) return 'canvas_field_full'
    perField.set(field, count)
  }
  return null
}

/** Renumbers a field, leaving a gap at `at`; returns the key of the gap. */
function renumber(notes: Y.Map<NoteMap>, list: Entry[], at: number): string {
  const keys = generateNKeysBetween(null, null, list.length + 1)
  list.forEach((entry, i) => notes.get(entry.id)!.set('position', keys[i < at ? i : i + 1]!))
  return keys[at]!
}

/** Position key for inserting at `index` of `field` (without the note `exclude`). */
function positionAt(
  doc: Y.Doc,
  field: FieldKey,
  index: number,
  exclude?: string,
): { position: string; list: Entry[]; at: number } {
  const notes = notesMap(doc)
  const list = entries(doc).filter((entry) => entry.field === field && entry.id !== exclude)
  const at = Math.max(0, Math.min(Math.trunc(index), list.length))
  const before = list[at - 1]?.position ?? null
  const after = list[at]?.position ?? null
  try {
    if (before === null || after === null || before < after) {
      return { position: generateKeyBetween(before, after), list, at }
    }
  } catch {
    // Not a valid key (only a faulty client could write one) – renumber below.
  }
  // Concurrent inserts can leave two notes on the same position: renumber the field.
  return { position: renumber(notes, list, at), list, at }
}

function ensureRoom(doc: Y.Doc, field: FieldKey, exclude?: string) {
  const count = entries(doc).filter((entry) => entry.field === field && entry.id !== exclude).length
  if (count >= MAX_NOTES_PER_FIELD) throw conflict('canvas_field_full')
}

/**
 * Applies one operation. Returns `false` if it changed nothing (e.g. the
 * note was deleted by someone else in the meantime) – operations are
 * idempotent so that retries and concurrent edits are harmless.
 */
export function applyOperation(doc: Y.Doc, operation: CanvasOperation): boolean {
  const notes = notesMap(doc)
  switch (operation.type) {
    case 'add': {
      if (notes.has(operation.id)) return false
      ensureRoom(doc, operation.field)
      const { position } = positionAt(doc, operation.field, operation.index ?? Infinity)
      const note = new Y.Map<string>()
      note.set('field', operation.field)
      note.set('position', position)
      note.set('text', operation.text.slice(0, MAX_NOTE_LENGTH))
      notes.set(operation.id, note)
      return true
    }
    case 'update': {
      const note = notes.get(operation.id)
      const text = operation.text.slice(0, MAX_NOTE_LENGTH)
      if (!note || note.get('text') === text) return false
      note.set('text', text)
      return true
    }
    case 'move': {
      const note = notes.get(operation.id)
      if (!note) return false
      const from = entries(doc)
        .filter((entry) => entry.field === note.get('field'))
        .findIndex((entry) => entry.id === operation.id)
      const sameField = note.get('field') === operation.field
      if (sameField && from === operation.index) return false
      if (!sameField) ensureRoom(doc, operation.field, operation.id)
      const { position } = positionAt(doc, operation.field, operation.index, operation.id)
      if (!sameField) note.set('field', operation.field)
      note.set('position', position)
      return true
    }
    case 'remove': {
      if (!notes.has(operation.id)) return false
      notes.delete(operation.id)
      return true
    }
  }
}

/** Applies several operations as one change; returns how many changed something. */
export function applyOperations(
  doc: Y.Doc,
  operations: readonly CanvasOperation[],
  origin?: unknown,
): number {
  let changed = 0
  doc.transact(() => {
    for (const operation of operations) if (applyOperation(doc, operation)) changed++
  }, origin)
  return changed
}

/**
 * Makes the document show exactly `content` (restoring a version). Notes
 * keep their ids, so a later comparison recognises them.
 */
export function replaceContent(doc: Y.Doc, content: CanvasContent, origin?: unknown): void {
  const notes = notesMap(doc)
  const wanted = new Set(FIELD_KEYS.flatMap((field) => content[field].map((note) => note.id)))
  doc.transact(() => {
    for (const id of [...notes.keys()]) if (!wanted.has(id)) notes.delete(id)
    for (const field of FIELD_KEYS) {
      const keys = generateNKeysBetween(null, null, content[field].length)
      content[field].forEach((item, index) => {
        const text = item.text.slice(0, MAX_NOTE_LENGTH)
        const existing = notes.get(item.id)
        const note = existing instanceof Y.Map ? existing : new Y.Map<string>()
        if (note.get('field') !== field) note.set('field', field)
        if (note.get('position') !== keys[index]) note.set('position', keys[index]!)
        if (note.get('text') !== text) note.set('text', text)
        if (note !== existing) notes.set(item.id, note)
      })
    }
  }, origin)
}
