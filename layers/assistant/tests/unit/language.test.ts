import { describe, expect, it } from 'vitest'
import { answerLanguageNote } from '../../server/prompts/language'

describe('answer language (M7)', () => {
  it('adds no note for German – the prompts are German', () => {
    expect(answerLanguageNote('de')).toBe('')
  })

  it('asks for British English and keeps sources as they are', () => {
    const note = answerLanguageNote('en')
    expect(note).toContain('British English')
    expect(note).toContain('as they are')
  })
})
