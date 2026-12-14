import { describe, expect, it } from 'vitest'
import {
  cleanFileName,
  deadlineState,
  detectDocumentType,
  dueReminderStage,
  normalizeReminderDays,
  suggestDeadlines,
} from '../../shared/rights'
import { buildReminderMail, fill } from '../../server/services/reminder-mail'
import { deadlineCreateSchema, rightUpdateSchema } from '../../shared/schemas'

describe('deadlineState', () => {
  const today = '2026-11-28'
  it('marks done, overdue, due soon and upcoming deadlines', () => {
    expect(deadlineState({ dueDate: '2026-11-01', done: true }, today)).toBe('done')
    expect(deadlineState({ dueDate: '2026-11-27', done: false }, today)).toBe('overdue')
    expect(deadlineState({ dueDate: '2026-11-28', done: false }, today)).toBe('due_soon')
    expect(deadlineState({ dueDate: '2026-12-28', done: false }, today)).toBe('due_soon')
    expect(deadlineState({ dueDate: '2026-12-29', done: false }, today)).toBe('upcoming')
  })
})

describe('dueReminderStage', () => {
  const base = { dueDate: '2026-12-31', reminderDays: [30, 7], sentDays: [], done: false }

  it('sends nothing before the first stage', () => {
    expect(dueReminderStage({ ...base, today: '2026-11-30' })).toBeNull()
  })

  it('sends a stage once it is reached', () => {
    expect(dueReminderStage({ ...base, today: '2026-12-01' })).toBe(30)
    expect(dueReminderStage({ ...base, today: '2026-12-10' })).toBe(30)
    expect(dueReminderStage({ ...base, today: '2026-12-24' })).toBe(7)
  })

  it('does not repeat a stage or send a less urgent one after a more urgent one', () => {
    expect(dueReminderStage({ ...base, today: '2026-12-02', sentDays: [30] })).toBeNull()
    expect(dueReminderStage({ ...base, today: '2026-12-25', sentDays: [30] })).toBe(7)
    expect(dueReminderStage({ ...base, today: '2026-12-26', sentDays: [7] })).toBeNull()
  })

  it('sends only the most urgent stage for a deadline entered late', () => {
    expect(dueReminderStage({ ...base, reminderDays: [60, 30, 7, 1], today: '2026-12-28' })).toBe(7)
  })

  it('handles the day itself and skips past or finished deadlines', () => {
    expect(dueReminderStage({ ...base, reminderDays: [0], today: '2026-12-31' })).toBe(0)
    expect(dueReminderStage({ ...base, today: '2027-01-01' })).toBeNull()
    expect(dueReminderStage({ ...base, today: '2026-12-24', done: true })).toBeNull()
    expect(dueReminderStage({ ...base, reminderDays: [], today: '2026-12-30' })).toBeNull()
  })
})

describe('normalizeReminderDays', () => {
  it('keeps allowed values, sorted from early to late and without duplicates', () => {
    expect(normalizeReminderDays([7, 30, 7, 5, 0])).toEqual([30, 7, 0])
  })
})

describe('suggestDeadlines', () => {
  it('suggests the priority year, PCT national phase and examination request for a patent', () => {
    const result = suggestDeadlines(
      { kind: 'patent', filingDate: '2026-03-15', priorityDate: null },
      '2026-11-28',
    )
    expect(result).toEqual([
      { code: 'priority_period', dueDate: '2027-03-15', basis: 'filing' },
      { code: 'pct_national_phase', dueDate: '2028-09-15', basis: 'filing' },
      { code: 'examination_request', dueDate: '2033-03-15', basis: 'filing' },
    ])
  })

  it('counts priority deadlines from the priority date if there is one', () => {
    const [first] = suggestDeadlines(
      { kind: 'patent', filingDate: '2026-09-01', priorityDate: '2026-02-10' },
      '2026-11-28',
    )
    expect(first).toEqual({ code: 'priority_period', dueDate: '2027-02-10', basis: 'priority' })
  })

  it('uses six months and the renewal for trademarks and designs', () => {
    expect(
      suggestDeadlines(
        { kind: 'trademark', filingDate: '2026-08-31', priorityDate: null },
        '2026-09-01',
      ),
    ).toEqual([
      // 31 August + 6 months does not exist: the last day of February.
      { code: 'priority_period', dueDate: '2027-02-28', basis: 'filing' },
      { code: 'renewal', dueDate: '2036-08-31', basis: 'filing' },
    ])
    expect(
      suggestDeadlines(
        { kind: 'design', filingDate: '2026-01-10', priorityDate: null },
        '2026-01-11',
      ).map((entry) => entry.code),
    ).toEqual(['priority_period', 'renewal'])
  })

  it('leaves out past deadlines and needs a date', () => {
    expect(
      suggestDeadlines(
        { kind: 'utility_model', filingDate: '2024-01-10', priorityDate: null },
        '2026-11-28',
      ),
    ).toEqual([])
    expect(
      suggestDeadlines({ kind: 'patent', filingDate: null, priorityDate: null }, '2026-11-28'),
    ).toEqual([])
  })
})

describe('detectDocumentType', () => {
  const bytes = (...values: number[]) => new Uint8Array(values)
  it('recognises PDF, PNG, JPEG and ZIP based office files by content', () => {
    expect(detectDocumentType(new TextEncoder().encode('%PDF-1.7 …'), 'a.txt')).toBe(
      'application/pdf',
    )
    expect(detectDocumentType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'x')).toBe(
      'image/png',
    )
    expect(detectDocumentType(bytes(0xff, 0xd8, 0xff, 0xe0), 'x')).toBe('image/jpeg')
    expect(detectDocumentType(bytes(0x50, 0x4b, 0x03, 0x04), 'Anmeldung.DOCX')).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    )
  })

  it('refuses HTML, scripts and unknown ZIP files', () => {
    expect(detectDocumentType(new TextEncoder().encode('<html><script>'), 'a.pdf')).toBeNull()
    expect(detectDocumentType(bytes(0x50, 0x4b, 0x03, 0x04), 'archiv.zip')).toBeNull()
    expect(detectDocumentType(new TextEncoder().encode('<svg onload=x>'), 'logo.png')).toBeNull()
  })
})

describe('cleanFileName', () => {
  it('keeps the base name and removes control characters and quotes', () => {
    expect(cleanFileName('C:\\Users\\lena\\Prüfbescheid "final".pdf')).toBe(
      'Prüfbescheid final.pdf',
    )
    expect(cleanFileName('../../etc/passwd')).toBe('passwd')
    expect(cleanFileName('a\u0000b\nc.pdf')).toBe('abc.pdf')
    expect(cleanFileName('')).toBe('dokument')
  })
})

describe('schemas', () => {
  it('normalizes reminder days and rejects invalid dates', () => {
    const parsed = deadlineCreateSchema.parse({
      title: ' Prüfungsantrag ',
      dueDate: '2027-02-28',
      reminderDays: [7, 60, 7],
    })
    expect(parsed).toMatchObject({ title: 'Prüfungsantrag', reminderDays: [60, 7], note: '' })
    expect(() => deadlineCreateSchema.parse({ title: 'x', dueDate: '2027-02-30' })).toThrow()
    expect(() =>
      deadlineCreateSchema.parse({ title: 'x', dueDate: '2027-02-01', reminderDays: [5] }),
    ).toThrow()
  })

  it('treats cleared dates and costs as "not set"', () => {
    expect(rightUpdateSchema.parse({ filingDate: '', costsTotal: '' })).toEqual({
      filingDate: null,
      costsTotal: null,
    })
    expect(() => rightUpdateSchema.parse({ costsTotal: -5 })).toThrow()
  })
})

describe('reminder mail', () => {
  it('fills placeholders and leaves unknown ones alone', () => {
    expect(fill('{a} und {b}', { a: 1 })).toBe('1 und {b}')
  })

  it('lists the deadlines without the title of the right', () => {
    const mail = buildReminderMail({
      to: 'lena@example.org',
      recipientName: 'Lena Hoffmann',
      teamName: 'SolarSense',
      entries: [
        { title: 'Prioritätsfrist', dueDate: '2026-12-05', kind: 'patent', daysLeft: 7 },
        { title: 'Verlängerung', dueDate: '2026-11-29', kind: 'trademark', daysLeft: 1 },
      ],
      link: 'https://plattform.example/schutzrechte/team-1',
      locale: 'de',
    })
    expect(mail.to).toBe('lena@example.org')
    expect(mail.subject).toBe('Erinnerung: Fristen bei Schutzrechten von SolarSense')
    expect(mail.text).toContain('Hallo Lena Hoffmann,')
    expect(mail.text).toContain('– 05.12.2026: Prioritätsfrist (Patent), fällig in 7 Tagen')
    expect(mail.text).toContain('– 29.11.2026: Verlängerung (Marke), morgen fällig')
    expect(mail.text).toContain('https://plattform.example/schutzrechte/team-1')
  })

  it('is written in the language of the recipient (M7)', () => {
    const mail = buildReminderMail({
      to: 'sam@example.org',
      recipientName: 'Sam Taylor',
      teamName: 'SolarSense',
      entries: [{ title: 'Prioritätsfrist', dueDate: '2026-12-05', kind: 'patent', daysLeft: 1 }],
      link: 'https://plattform.example/schutzrechte/team-1',
      locale: 'en',
    })
    expect(mail.text).toContain('Hello Sam Taylor,')
    // Contents stay as entered; date and kind follow the language.
    expect(mail.text).toContain('5 Dec 2026: Prioritätsfrist (Patent)')
    expect(mail.text).not.toMatch(/Hallo|fällig|\{\w+\}/)
  })
})
