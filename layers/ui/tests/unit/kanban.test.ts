import { describe, expect, it } from 'vitest'
import { insertAt, keyboardTarget, locateCard, moveCard, planColumns } from '../../shared/kanban'

const ID_A = '00000000-0000-4000-8000-00000000000a'
const ID_B = '00000000-0000-4000-8000-00000000000b'
const ID_C = '00000000-0000-4000-8000-00000000000c'

const card = (id: string) => ({ id })
const board = () => [
  { id: 'none', items: [card('x')] },
  { id: 'idea', items: [card('a'), card('b'), card('c')] },
  { id: 'concept', items: [card('d')] },
  { id: 'founded', items: [] },
]
const ids = (columns: Array<{ id: string; items: Array<{ id: string }> }>) =>
  Object.fromEntries(columns.map((column) => [column.id, column.items.map((item) => item.id)]))

describe('insertAt', () => {
  it('inserts at the given index', () => {
    expect(insertAt(['a', 'b', 'c'], 'x', 1)).toEqual(['a', 'x', 'b', 'c'])
  })

  it('moves an item that is already in the list instead of duplicating it', () => {
    expect(insertAt(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
    expect(insertAt(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b'])
  })

  it('clamps positions outside the list', () => {
    expect(insertAt(['a', 'b'], 'x', 99)).toEqual(['a', 'b', 'x'])
    expect(insertAt(['a', 'b'], 'x', -5)).toEqual(['x', 'a', 'b'])
    expect(insertAt([], 'x', 3)).toEqual(['x'])
  })

  it('does not mutate the input', () => {
    const list = ['a', 'b']
    insertAt(list, 'x', 0)
    expect(list).toEqual(['a', 'b'])
  })
})

describe('moveCard', () => {
  it('reorders inside a column', () => {
    expect(ids(moveCard(board(), 'a', 'idea', 2)).idea).toEqual(['b', 'c', 'a'])
  })

  it('moves a card to another column at a position', () => {
    const moved = ids(moveCard(board(), 'b', 'concept', 0))
    expect(moved.idea).toEqual(['a', 'c'])
    expect(moved.concept).toEqual(['b', 'd'])
  })

  it('appends when the position is past the end', () => {
    expect(ids(moveCard(board(), 'a', 'founded', 7)).founded).toEqual(['a'])
  })

  it('leaves the board untouched for unknown cards or columns', () => {
    const original = board()
    expect(ids(moveCard(original, 'nope', 'idea', 0))).toEqual(ids(original))
    expect(ids(moveCard(original, 'a', 'nope', 0))).toEqual(ids(original))
  })

  it('does not mutate the input columns', () => {
    const original = board()
    moveCard(original, 'a', 'concept', 0)
    expect(ids(original).idea).toEqual(['a', 'b', 'c'])
  })
})

describe('keyboard moves', () => {
  it('locates a card', () => {
    expect(locateCard(board(), 'c')).toEqual({ columnId: 'idea', columnIndex: 1, index: 2 })
    expect(locateCard(board(), 'nope')).toBeNull()
  })

  it('moves up and down inside a column and stops at the edges', () => {
    expect(keyboardTarget(board(), 'b', 'up')).toEqual({ columnId: 'idea', index: 0 })
    expect(keyboardTarget(board(), 'b', 'down')).toEqual({ columnId: 'idea', index: 2 })
    expect(keyboardTarget(board(), 'a', 'up')).toBeNull()
    expect(keyboardTarget(board(), 'c', 'down')).toBeNull()
  })

  it('moves to the neighbouring column, keeping the row where possible', () => {
    expect(keyboardTarget(board(), 'c', 'right')).toEqual({ columnId: 'concept', index: 1 })
    expect(keyboardTarget(board(), 'd', 'left')).toEqual({ columnId: 'idea', index: 0 })
    expect(keyboardTarget(board(), 'd', 'right')).toEqual({ columnId: 'founded', index: 0 })
  })

  it('skips columns that cannot receive cards and stops at the board edge', () => {
    expect(keyboardTarget(board(), 'a', 'left', ['none'])).toBeNull()
    expect(keyboardTarget(board(), 'x', 'right', ['none'])).toEqual({ columnId: 'idea', index: 0 })
    expect(keyboardTarget(board(), 'x', 'down', ['none'])).toBeNull()
  })
})

describe('planColumns', () => {
  it('creates every stage of a new pipeline in order', () => {
    expect(planColumns([], [{ name: 'Erstkontakt' }, { name: 'Angebot' }])).toEqual({
      update: [],
      create: [
        { name: 'Erstkontakt', position: 0 },
        { name: 'Angebot', position: 1 },
      ],
      remove: [],
      unknown: [],
    })
  })

  it('renames, reorders, adds and removes in one go', () => {
    const plan = planColumns(
      [{ id: ID_A }, { id: ID_B }, { id: ID_C }],
      [{ id: ID_C, name: 'Gewonnen' }, { name: 'Neu' }, { id: ID_A, name: 'Recherche' }],
    )
    expect(plan.update).toEqual([
      { id: ID_C, name: 'Gewonnen', position: 0 },
      { id: ID_A, name: 'Recherche', position: 2 },
    ])
    expect(plan.create).toEqual([{ name: 'Neu', position: 1 }])
    expect(plan.remove).toEqual([ID_B])
    expect(plan.unknown).toEqual([])
  })

  it('reports ids that are not stages of the team', () => {
    expect(planColumns([{ id: ID_A }], [{ id: ID_B, name: 'Fremd' }]).unknown).toEqual([ID_B])
  })
})
