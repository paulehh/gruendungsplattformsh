import type { CanvasContent } from './content'
import type { FieldKey } from './fields'
import { FIELD_KEYS } from './fields'

/**
 * Comparison of two states of a canvas (two versions, or a version and the
 * current state). Notes are matched by id; restoring a version keeps ids,
 * so the comparison stays meaningful across restores.
 */
export type ChangeKind = 'added' | 'removed' | 'changed' | 'moved' | 'unchanged'

export interface NoteChange {
  id: string
  kind: ChangeKind
  text: string
  /** Text in the older state when it differs (`changed`, or `moved` with a new text). */
  previousText?: string
  /** Field in the older state (`moved`). */
  previousField?: FieldKey
}

export interface FieldComparison {
  field: FieldKey
  changes: NoteChange[]
}

export interface ComparisonSummary {
  added: number
  removed: number
  changed: number
  moved: number
}

export function compareContents(before: CanvasContent, after: CanvasContent): FieldComparison[] {
  const old = new Map<string, { field: FieldKey; text: string }>()
  for (const field of FIELD_KEYS) {
    for (const note of before[field]) old.set(note.id, { field, text: note.text })
  }
  const kept = new Set<string>()

  const fields = FIELD_KEYS.map((field) => {
    const changes: NoteChange[] = after[field].map((note) => {
      const previous = old.get(note.id)
      if (!previous) return { id: note.id, kind: 'added' as const, text: note.text }
      kept.add(note.id)
      const previousText = previous.text !== note.text ? previous.text : undefined
      if (previous.field !== field) {
        return {
          id: note.id,
          kind: 'moved' as const,
          text: note.text,
          previousField: previous.field,
          ...(previousText === undefined ? {} : { previousText }),
        }
      }
      if (previousText !== undefined) {
        return { id: note.id, kind: 'changed' as const, text: note.text, previousText }
      }
      return { id: note.id, kind: 'unchanged' as const, text: note.text }
    })
    return { field, changes }
  })

  // Removed notes are listed at the end of the field they were in.
  for (const [id, previous] of old) {
    if (kept.has(id)) continue
    fields
      .find((entry) => entry.field === previous.field)!
      .changes.push({ id, kind: 'removed', text: previous.text })
  }
  return fields
}

export function summarize(comparison: readonly FieldComparison[]): ComparisonSummary {
  const summary: ComparisonSummary = { added: 0, removed: 0, changed: 0, moved: 0 }
  for (const { changes } of comparison) {
    for (const change of changes) if (change.kind !== 'unchanged') summary[change.kind]++
  }
  return summary
}
