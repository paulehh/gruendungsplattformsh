/**
 * Templates of the canvas module. Only the Business Model Canvas is built so
 * far; Lean Canvas and Value Proposition Canvas (F5) get their own field list
 * here and reuse every component.
 *
 * Field order = reading order of the classic layout (top band column by
 * column, then the bottom band). The DOM follows this order, so focus and
 * screen readers move through the canvas the way it looks.
 */
export const CANVAS_KINDS = ['business_model', 'lean', 'value_proposition'] as const
export type CanvasKind = (typeof CANVAS_KINDS)[number]

export const BUSINESS_MODEL_FIELDS = [
  'key_partners',
  'key_activities',
  'key_resources',
  'value_propositions',
  'customer_relationships',
  'channels',
  'customer_segments',
  'cost_structure',
  'revenue_streams',
] as const
export type FieldKey = (typeof BUSINESS_MODEL_FIELDS)[number]

export const FIELD_KEYS: readonly FieldKey[] = BUSINESS_MODEL_FIELDS

export function isFieldKey(value: unknown): value is FieldKey {
  return typeof value === 'string' && (FIELD_KEYS as readonly string[]).includes(value)
}

/** Limits keep a board readable and bound the size of the shared document. */
export const MAX_NOTE_LENGTH = 500
export const MAX_NOTES_PER_FIELD = 40
export const MAX_VERSION_NAME_LENGTH = 120
export const MAX_COMMENT_LENGTH = 2000
