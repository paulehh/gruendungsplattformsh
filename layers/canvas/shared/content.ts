import type { FieldKey } from './fields'
import { FIELD_KEYS, MAX_NOTE_LENGTH, isFieldKey } from './fields'

/**
 * Plain JSON view of a canvas: field → notes in display order. This is what
 * the API returns, what versions store and what the comparison works on.
 * The editable source of truth is the Yjs document (see doc.ts).
 */
export interface CanvasNote {
  id: string
  text: string
}

export type CanvasContent = Record<FieldKey, CanvasNote[]>

export function emptyContent(): CanvasContent {
  return Object.fromEntries(FIELD_KEYS.map((field) => [field, []])) as unknown as CanvasContent
}

/**
 * Reads untrusted JSON (stored snapshots) into a complete content object:
 * unknown fields and malformed notes are dropped, texts are capped, an id
 * appears at most once.
 */
export function normalizeContent(value: unknown): CanvasContent {
  const content = emptyContent()
  if (!value || typeof value !== 'object') return content
  const seen = new Set<string>()
  for (const [field, notes] of Object.entries(value)) {
    if (!isFieldKey(field) || !Array.isArray(notes)) continue
    for (const note of notes as unknown[]) {
      if (!note || typeof note !== 'object') continue
      const { id, text } = note as Record<string, unknown>
      if (typeof id !== 'string' || typeof text !== 'string' || seen.has(id)) continue
      seen.add(id)
      content[field].push({ id, text: text.slice(0, MAX_NOTE_LENGTH) })
    }
  }
  return content
}

export function countNotes(content: CanvasContent): number {
  return FIELD_KEYS.reduce((sum, field) => sum + content[field].length, 0)
}

/** Number of fields that contain at least one note. */
export function countFilledFields(content: CanvasContent): number {
  return FIELD_KEYS.filter((field) => content[field].length > 0).length
}
