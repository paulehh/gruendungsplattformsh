import { describe, expect, it } from 'vitest'
import { DEFAULT_DIMENSIONS } from '../../shared/default-model'
import {
  DEFAULT_DIMENSIONS_EN,
  DEFAULT_MODEL_DESCRIPTION_EN,
  DEFAULT_MODEL_NAME_EN,
} from '../../shared/default-model-en'

describe('English default model', () => {
  it('has the same dimension keys in the same order', () => {
    expect(DEFAULT_DIMENSIONS_EN.map((d) => d.key)).toEqual(DEFAULT_DIMENSIONS.map((d) => d.key))
  })

  it('has nine levels per dimension', () => {
    for (const d of DEFAULT_DIMENSIONS_EN) expect(d.levels).toHaveLength(9)
  })

  it('has the same number of criteria per level', () => {
    DEFAULT_DIMENSIONS_EN.forEach((d, i) => {
      expect(d.levels.map((l) => l.criteria.length)).toEqual(
        DEFAULT_DIMENSIONS[i]!.levels.map((l) => l.criteria.length),
      )
    })
  })

  it('has no empty strings', () => {
    const texts: string[] = [DEFAULT_MODEL_NAME_EN, DEFAULT_MODEL_DESCRIPTION_EN]
    for (const d of DEFAULT_DIMENSIONS_EN) {
      texts.push(d.key, d.name, d.shortName, d.description)
      for (const l of d.levels) texts.push(l.title, l.description, ...l.criteria)
    }
    for (const t of texts) expect(t.trim()).not.toBe('')
  })
})
