import { describe, expect, it } from 'vitest'
import { DEFAULT_STAGE_KEYS, planStages } from '../../shared/pipeline'
import {
  contactCreateSchema,
  contactListQuerySchema,
  contactUpdateSchema,
  LEADS_MAX_STAGES,
  stagesUpdateSchema,
} from '../../shared/schemas'

const ID_A = '00000000-0000-4000-8000-00000000000a'
const ID_B = '00000000-0000-4000-8000-00000000000b'
const ID_C = '00000000-0000-4000-8000-00000000000c'

describe('planStages', () => {
  it('creates every stage of a new pipeline in order', () => {
    expect(planStages([], [{ name: 'Erstkontakt' }, { name: 'Angebot' }])).toEqual({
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
    const plan = planStages(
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
    expect(planStages([{ id: ID_A }], [{ id: ID_B, name: 'Fremd' }]).unknown).toEqual([ID_B])
  })

  it('suggests a handful of default stages', () => {
    expect(DEFAULT_STAGE_KEYS.length).toBeGreaterThan(2)
    expect(DEFAULT_STAGE_KEYS.length).toBeLessThanOrEqual(LEADS_MAX_STAGES)
  })
})

describe('contact schemas', () => {
  it('fills defaults and trims the e-mail address', () => {
    expect(contactCreateSchema.parse({ name: ' Miriam Engel ', email: ' m@x.example ' })).toEqual({
      name: 'Miriam Engel',
      company: '',
      role: '',
      email: 'm@x.example',
      phone: '',
      kind: 'customer',
      stageId: null,
      notes: '',
      nextStep: '',
      nextStepOn: null,
    })
  })

  it('rejects invalid addresses, phone numbers and dates', () => {
    expect(contactCreateSchema.safeParse({ name: 'A', email: 'kein-at' }).success).toBe(false)
    expect(contactCreateSchema.safeParse({ name: 'A', phone: '0431 <script>' }).success).toBe(false)
    expect(contactCreateSchema.safeParse({ name: 'A', phone: '+49 (431) 555-01/7' }).success).toBe(
      true,
    )
    expect(contactCreateSchema.safeParse({ name: 'A', nextStepOn: '2027-02-30' }).success).toBe(
      false,
    )
    expect(contactCreateSchema.safeParse({ name: '  ' }).success).toBe(false)
  })

  it('treats cleared fields as "not set" when editing', () => {
    expect(contactUpdateSchema.parse({ stageId: '', nextStepOn: '', email: '' })).toEqual({
      stageId: null,
      nextStepOn: null,
      email: '',
    })
    expect(contactUpdateSchema.parse({})).toEqual({})
  })

  it('reads list queries from the URL', () => {
    expect(contactListQuerySchema.parse({ page: '2', stage: 'none', kind: '' })).toEqual({
      page: 2,
      stage: 'none',
      sort: 'name',
    })
    expect(contactListQuerySchema.safeParse({ stage: 'alle' }).success).toBe(false)
  })
})

describe('stage schema', () => {
  it('refuses duplicate names (case-insensitive) and duplicate ids', () => {
    expect(
      stagesUpdateSchema.safeParse({ stages: [{ name: 'Angebot' }, { name: 'angebot ' }] }).success,
    ).toBe(false)
    expect(
      stagesUpdateSchema.safeParse({
        stages: [
          { id: ID_A, name: 'Eins' },
          { id: ID_A, name: 'Zwei' },
        ],
      }).success,
    ).toBe(false)
  })

  it('limits the number of stages and allows an empty pipeline', () => {
    const many = Array.from({ length: LEADS_MAX_STAGES + 1 }, (_, i) => ({ name: `Phase ${i}` }))
    expect(stagesUpdateSchema.safeParse({ stages: many }).success).toBe(false)
    expect(stagesUpdateSchema.parse({ stages: [] })).toEqual({ stages: [] })
  })
})
