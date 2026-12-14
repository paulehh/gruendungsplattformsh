import { describe, expect, it } from 'vitest'
import { buildDigestMail } from '../../server/services/digest-mail'
import {
  digestPeriod,
  findStandstill,
  isDigestEmpty,
  mergeProgress,
  STANDSTILL_DAYS,
} from '../../shared/digest'

const TODAY = '2026-11-30' // a Monday

describe('weekly digest logic', () => {
  it('looks back a week and two weeks ahead', () => {
    expect(digestPeriod(TODAY)).toEqual({ since: '2026-11-23', until: '2026-12-14' })
  })

  it('sums progress per team and kind, without empty rows', () => {
    const merged = mergeProgress([
      { teamId: 'a', kind: 'tasks_done', count: 2 },
      { teamId: 'a', kind: 'notes', count: 1 },
      { teamId: 'a', kind: 'tasks_done', count: 1 },
      { teamId: 'b', kind: 'notes', count: 0 },
    ])
    expect([...merged]).toEqual([
      [
        'a',
        [
          { kind: 'notes', count: 1 },
          { kind: 'tasks_done', count: 3 },
        ],
      ],
    ])
  })

  it('finds teams standing still, but not teams that have just started', () => {
    const teams = [
      { id: 'quiet', name: 'Quiet', since: '2026-08-01' },
      { id: 'never', name: 'Never', since: '2026-09-01' },
      { id: 'busy', name: 'Busy', since: '2026-08-01' },
      { id: 'new', name: 'New', since: '2026-11-20' },
    ]
    const activity = [
      { teamId: 'quiet', day: '2026-10-01' },
      { teamId: 'quiet', day: '2026-10-20' },
      { teamId: 'busy', day: '2026-10-01' },
      { teamId: 'busy', day: '2026-11-25' },
    ]
    expect(findStandstill(teams, activity, TODAY)).toEqual([
      { teamId: 'never', teamName: 'Never', lastActivity: null, days: null },
      { teamId: 'quiet', teamName: 'Quiet', lastActivity: '2026-10-20', days: 41 },
    ])
  })

  it('counts a team as standing still from exactly three weeks without activity', () => {
    const teams = [{ id: 't', name: 'T', since: '2026-01-01' }]
    const atLimit = [{ teamId: 't', day: '2026-11-09' }] // TODAY − 21 days
    const dayAfter = [{ teamId: 't', day: '2026-11-10' }]
    expect(STANDSTILL_DAYS).toBe(21)
    expect(findStandstill(teams, atLimit, TODAY)).toHaveLength(1)
    expect(findStandstill(teams, dayAfter, TODAY)).toHaveLength(0)
  })

  it('knows when there is nothing to report', () => {
    const empty = { progress: [], standstill: [], requests: [], upcoming: [] }
    expect(isDigestEmpty(empty)).toBe(true)
    expect(
      isDigestEmpty({
        ...empty,
        standstill: [{ teamId: 't', teamName: 'T', lastActivity: null, days: null }],
      }),
    ).toBe(false)
  })
})

describe('digest e-mail', () => {
  it('only holds numbers and the link – no team names or contents', () => {
    const mail = buildDigestMail({
      to: 'miriam@nordstadt.example',
      recipientName: 'Miriam',
      organizationName: 'Gründungsberatung Nordstadt',
      digest: {
        progress: [{ teamId: 'a', teamName: 'GeheimesTeam', items: [{ kind: 'notes', count: 1 }] }],
        standstill: [],
        requests: [
          {
            id: 'r',
            teamId: 'a',
            teamName: 'GeheimesTeam',
            reason: 'funding',
            status: 'open',
            createdAt: '2026-11-28T10:00:00.000Z',
            days: 2,
          },
        ],
        upcoming: [],
      },
      link: 'https://gruendung.example/wochenueberblick',
      locale: 'de',
    })
    expect(mail.subject).toBe('Wochenüberblick der Gründungsberatung')
    expect(mail.text).toContain('Guten Morgen Miriam,')
    expect(mail.text).toContain('Teams mit Fortschritt: 1')
    expect(mail.text).toContain('Offene Gesprächsanfragen: 1')
    expect(mail.text).toContain('Teams ohne Aktivität seit drei Wochen: 0')
    expect(mail.text).toContain('https://gruendung.example/wochenueberblick')
    expect(mail.text).not.toContain('GeheimesTeam')
    expect(mail.text).not.toMatch(/\{\w+\}/)
  })

  it('is written in the language of the recipient (M7)', () => {
    const mail = buildDigestMail({
      to: 'sam@nordstadt.example',
      recipientName: 'Sam',
      organizationName: 'Gründungsberatung Nordstadt',
      digest: { progress: [], standstill: [], requests: [], upcoming: [] },
      link: 'https://gruendung.example/wochenueberblick',
      locale: 'en',
    })
    expect(mail.text).toContain('Sam,')
    expect(mail.text).toContain('Gründungsberatung Nordstadt')
    expect(mail.text).not.toMatch(/Guten Morgen|Fortschritt|\{\w+\}/)
  })
})
