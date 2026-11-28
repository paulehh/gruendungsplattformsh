/** Pure helpers for moving cards on a Kanban board (`UiKanban`; client and server). */

/** Inserts `item` at `index` (clamped), removing an earlier occurrence first. */
export function insertAt<T>(list: readonly T[], item: T, index: number): T[] {
  const without = list.filter((entry) => entry !== item)
  const position = Math.max(0, Math.min(Math.trunc(index), without.length))
  return [...without.slice(0, position), item, ...without.slice(position)]
}

export interface KanbanColumn<T extends { id: string }> {
  id: string
  items: T[]
}

/** Column as `UiKanban` shows it: a heading and cards that have a name. */
export interface BoardColumn<T extends { id: string; name: string }> extends KanbanColumn<T> {
  name: string
}

export interface CardLocation {
  columnId: string
  columnIndex: number
  index: number
}

export function locateCard<T extends { id: string }>(
  columns: ReadonlyArray<KanbanColumn<T>>,
  cardId: string,
): CardLocation | null {
  for (const [columnIndex, column] of columns.entries()) {
    const index = column.items.findIndex((item) => item.id === cardId)
    if (index !== -1) return { columnId: column.id, columnIndex, index }
  }
  return null
}

/**
 * Moves a card to `index` of column `toColumnId`. Returns new column objects
 * (the input is not mutated); unknown cards or columns leave the board as is.
 */
export function moveCard<T extends { id: string }, C extends KanbanColumn<T>>(
  columns: readonly C[],
  cardId: string,
  toColumnId: string,
  index: number,
): C[] {
  const from = locateCard(columns, cardId)
  if (!from || !columns.some((column) => column.id === toColumnId)) return [...columns]
  const card = columns[from.columnIndex]!.items[from.index]!
  return columns.map((column) => {
    if (column.id === toColumnId) return { ...column, items: insertAt(column.items, card, index) }
    if (column.id === from.columnId) {
      return { ...column, items: column.items.filter((item) => item.id !== cardId) }
    }
    return column
  })
}

export type KeyboardMove = 'left' | 'right' | 'up' | 'down'

/**
 * Target of a one-step keyboard move, or `null` at the edge of the board.
 * `skip` lists columns that cannot receive cards (e.g. "without phase").
 */
export function keyboardTarget<T extends { id: string }>(
  columns: ReadonlyArray<KanbanColumn<T>>,
  cardId: string,
  direction: KeyboardMove,
  skip: readonly string[] = [],
): { columnId: string; index: number } | null {
  const from = locateCard(columns, cardId)
  if (!from) return null
  const column = columns[from.columnIndex]!

  if (direction === 'up' || direction === 'down') {
    if (skip.includes(column.id)) return null
    const index = from.index + (direction === 'up' ? -1 : 1)
    if (index < 0 || index >= column.items.length) return null
    return { columnId: column.id, index }
  }

  const step = direction === 'left' ? -1 : 1
  for (let i = from.columnIndex + step; i >= 0 && i < columns.length; i += step) {
    const target = columns[i]!
    if (skip.includes(target.id)) continue
    return { columnId: target.id, index: Math.min(from.index, target.items.length) }
  }
  return null
}

/** A column (stage, phase) while its list is being edited (`UiListEditor`). */
export interface EditableColumn {
  /** Stable key for rendering; the id for stored columns. */
  key: string
  /** Set for stored columns, missing for new ones. */
  id?: string
  name: string
  error: string | null
}

export interface ColumnPlan {
  update: Array<{ id: string; name: string; position: number }>
  create: Array<{ name: string; position: number }>
  remove: string[]
  /** Ids in the input that are not stored columns (of this team or organization). */
  unknown: string[]
}

/**
 * What to change so that the stored columns become `wanted` (in this order):
 * entries with a known id are renamed and moved, the others are created,
 * stored columns missing from `wanted` are removed.
 */
export function planColumns(
  existing: ReadonlyArray<{ id: string }>,
  wanted: ReadonlyArray<{ id?: string; name: string }>,
): ColumnPlan {
  const known = new Set(existing.map((column) => column.id))
  const plan: ColumnPlan = { update: [], create: [], remove: [], unknown: [] }
  for (const [position, column] of wanted.entries()) {
    if (!column.id) plan.create.push({ name: column.name, position })
    else if (known.has(column.id)) plan.update.push({ id: column.id, name: column.name, position })
    else plan.unknown.push(column.id)
  }
  const kept = new Set(plan.update.map((column) => column.id))
  plan.remove = existing.map((column) => column.id).filter((id) => !kept.has(id))
  return plan
}
