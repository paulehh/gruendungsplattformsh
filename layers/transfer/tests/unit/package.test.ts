import { describe, expect, it } from 'vitest'
import { readZip, readZipRaw } from '../../../../tests/helpers/zip'
import {
  buildPackage,
  csvCell,
  germanDateTime,
  germanDay,
  jsonValue,
  localDateTime,
  PACKAGE_FORMAT,
  summarize,
  uniqueSheetNames,
  xlsxCell,
} from '../../server/services/package'
import type { ExportPart } from '../../server/services/sources'
import { labelOf } from '../../server/services/sources'

const part: ExportPart = {
  tables: [
    {
      id: 'core.account',
      title: 'Konto',
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'verified', label: 'E-Mail bestätigt', type: 'boolean' },
        { key: 'createdAt', label: 'Angelegt am', type: 'datetime' },
      ],
      rows: [{ name: '=Lea; "Test"', verified: true, createdAt: '2026-07-01T10:30:00.000Z' }],
    },
    {
      id: 'finance.prices',
      title: 'Kalkulationen',
      columns: [
        { key: 'name', label: 'Produkt' },
        { key: 'price', label: 'Preis', type: 'money' },
        { key: 'since', label: 'Seit', type: 'date' },
      ],
      rows: [{ name: 'Sensor', price: 123_456, since: '2027-01-15' }],
    },
    { id: 'crm.notes', title: 'Notizen', columns: [{ key: 'body', label: 'Notiz' }], rows: [] },
  ],
  attachments: [{ path: 'finanzen/plan.xlsx', data: Buffer.from('xlsx') }],
}

const input = {
  kind: 'subject' as const,
  about: { id: 'u1', name: 'Lea Müller', email: 'lea@example.org' },
  organization: { id: 'o1', name: 'Gründungszentrum Nord' },
  createdBy: { id: 'u2', name: 'Admin Nord' },
  createdAt: new Date('2026-11-29T09:15:00.000Z'),
  locale: 'de' as const,
  part,
  documents: [{ path: 'datenschutzerklaerung.md', text: '# Datenschutz' }],
}

describe('values', () => {
  it('writes dates and times in German and in Europe/Berlin', () => {
    expect(germanDay('2027-01-15')).toBe('15.01.2027')
    expect(germanDateTime('2026-07-01T10:30:00.000Z')).toBe('01.07.2026 12:30')
    expect(germanDateTime('2026-12-01T10:30:00.000Z')).toBe('01.12.2026 11:30')
  })

  it('writes the dates of the package texts in the caller’s language', () => {
    expect(localDateTime('2026-07-01T10:30:00.000Z', 'de')).toBe('01.07.2026 12:30')
    expect(localDateTime('2026-07-01T10:30:00.000Z', 'en')).toBe('01/07/2026 12:30')
  })

  it('types cells for the workbook', () => {
    expect(xlsxCell(123_456, { key: 'a', label: 'a', type: 'money' })).toEqual({
      value: 1234.56,
      style: 'money',
    })
    expect(xlsxCell('2027-01-15', { key: 'a', label: 'a', type: 'date' })).toEqual({
      value: 46402,
      style: 'date',
    })
    expect(xlsxCell(true, { key: 'a', label: 'a', type: 'boolean' })).toBe('ja')
    expect(xlsxCell(null, { key: 'a', label: 'a' })).toBeNull()
    expect(xlsxCell('', { key: 'a', label: 'a' })).toBeNull()
  })

  it('protects CSV cells and uses German formats', () => {
    expect(csvCell('=SUMME(A1)', { key: 'a', label: 'a' })).toBe("'=SUMME(A1)")
    expect(csvCell(-5, { key: 'a', label: 'a', type: 'money' })).toBe('-0,05')
    expect(csvCell(1.5, { key: 'a', label: 'a', type: 'number' })).toBe('1,5')
    expect(csvCell(false, { key: 'a', label: 'a', type: 'boolean' })).toBe('nein')
    expect(csvCell(undefined, { key: 'a', label: 'a' })).toBe('')
  })

  it('writes yes and no in the caller’s language, numbers and dates in CSV stay German', () => {
    expect(xlsxCell(true, { key: 'a', label: 'a', type: 'boolean' }, 'en')).toBe('yes')
    expect(csvCell(false, { key: 'a', label: 'a', type: 'boolean' }, 'en')).toBe('no')
    expect(csvCell(-5, { key: 'a', label: 'a', type: 'money' }, 'en')).toBe('-0,05')
    expect(csvCell('2027-01-15', { key: 'a', label: 'a', type: 'date' }, 'en')).toBe('15.01.2027')
  })

  it('writes amounts in euros to JSON', () => {
    expect(jsonValue(123_456, { key: 'a', label: 'a', type: 'money' })).toBe(1234.56)
    expect(jsonValue(undefined, { key: 'a', label: 'a' })).toBeNull()
  })

  it('keeps sheet names unique and short', () => {
    expect(uniqueSheetNames(['Konto', 'Konto', 'Übersicht'], ['Übersicht'])).toEqual([
      'Konto',
      'Konto (2)',
      'Übersicht (2)',
    ])
    const long = 'Notizen des Beratungsteams zu deinen Teams'
    const names = uniqueSheetNames([long, long])
    expect(names[0]).toHaveLength(31)
    expect(names[1]).toHaveLength(31)
    expect(names[1]!.endsWith(' (2)')).toBe(true)
  })

  it('labels codes from nested texts', () => {
    const labels = { admin: { member: { role_changed: 'Rolle geändert' } } }
    expect(labelOf(labels, 'admin.member.role_changed')).toBe('Rolle geändert')
    expect(labelOf(labels, 'admin.member')).toBe('admin.member')
    expect(labelOf(labels, 'unknown.code')).toBe('unknown.code')
  })
})

describe('package', () => {
  it('contains the readme, workbook, JSON, one CSV per filled table and the extra files', () => {
    const file = buildPackage(input)
    expect(file.fileName).toBe('datenauskunft-lea-mueller-2026-11-29.zip')
    expect(file.mime).toBe('application/zip')
    const files = readZipRaw(file.body)
    expect([...files.keys()]).toEqual([
      'LIESMICH.txt',
      'daten.xlsx',
      'daten.json',
      'csv/core.account.csv',
      'csv/finance.prices.csv',
      'datenschutzerklaerung.md',
      'dateien/finanzen/plan.xlsx',
    ])
    expect(files.get('dateien/finanzen/plan.xlsx')!.toString()).toBe('xlsx')
  })

  it('explains the access in plain text with the information of Art. 15', () => {
    const readme = readZip(buildPackage(input).body).get('LIESMICH.txt')!
    expect(readme.startsWith('\ufeffDatenauskunft nach Art. 15 DSGVO\r\n')).toBe(true)
    expect(readme).toContain('Person: Lea Müller (lea@example.org)')
    expect(readme).toContain('Erstellt am: 29.11.2026 10:15 von Admin Nord')
    expect(readme).toContain('- Konto: 1')
    expect(readme).toContain('- Notizen: 0')
    expect(readme).toContain('Art. 77 DSGVO')
    expect(readme).not.toContain('{')
  })

  it('writes the same data as machine readable JSON', () => {
    const json = JSON.parse(readZip(buildPackage(input).body).get('daten.json')!)
    expect(json.format).toBe(PACKAGE_FORMAT)
    expect(json.kind).toBe('subject')
    expect(json.tables).toHaveLength(3)
    expect(json.tables[1].rows[0]).toEqual({ name: 'Sensor', price: 1234.56, since: '2027-01-15' })
    expect(json.tables[1].columns[1]).toEqual({ key: 'price', label: 'Preis', type: 'money' })
  })

  it('writes CSV that spreadsheets open and that cannot run formulas', () => {
    const csv = readZip(buildPackage(input).body).get('csv/core.account.csv')!
    expect(csv).toBe(
      '\ufeffName;E-Mail bestätigt;Angelegt am\r\n"\'=Lea; ""Test""";ja;01.07.2026 12:30\r\n',
    )
  })

  it('puts an overview and one sheet per filled table into the workbook', () => {
    const workbook = readZip(readZipRaw(buildPackage(input).body).get('daten.xlsx')!)
    const sheets = workbook.get('xl/workbook.xml')!
    expect(sheets).toContain('name="Übersicht"')
    expect(sheets).toContain('name="Konto"')
    expect(sheets).toContain('name="Kalkulationen"')
    expect(sheets).not.toContain('name="Notizen"')
    expect(workbook.get('xl/worksheets/sheet1.xml')).toContain('Gründungszentrum Nord')
  })

  it('names team packages after the team and lists what is not included', () => {
    const file = buildPackage({ ...input, kind: 'team', about: { id: 't1', name: 'SolarSense' } })
    expect(file.fileName).toBe('datenpaket-solarsense-2026-11-29.zip')
    const readme = readZip(file.body).get('LIESMICH.txt')!
    expect(readme).toContain('Datenpaket: SolarSense')
    expect(readme).toContain('Nicht enthalten')
    expect(readme).not.toContain('Art. 15 Abs. 1')
  })

  it('names files and writes texts in English for an English caller', () => {
    const file = buildPackage({ ...input, locale: 'en' })
    expect(file.fileName).toBe('subject-access-lea-mueller-2026-11-29.zip')
    const files = readZip(file.body)
    expect([...files.keys()].slice(0, 3)).toEqual(['README.txt', 'data.xlsx', 'data.json'])
    const readme = files.get('README.txt')!
    expect(readme.startsWith('\ufeffSubject access request under Art. 15 GDPR\r\n')).toBe(true)
    expect(readme).toContain('Created on: 29/11/2026 10:15 by Admin Nord')
    // Titles come from the sources (already in the caller's language), contents stay.
    expect(readme).toContain('- Konto: 1')
    expect(files.get('csv/core.account.csv')).toContain(';yes;01.07.2026 12:30')
    expect(files.has('files/finanzen/plan.xlsx')).toBe(true)
    const workbook = readZip(readZipRaw(file.body).get('data.xlsx')!)
    expect(workbook.get('xl/workbook.xml')).toContain('name="Overview"')

    const team = buildPackage({
      ...input,
      locale: 'en',
      kind: 'team',
      about: { id: 't1', name: 'SolarSense' },
    })
    expect(team.fileName).toBe('data-package-solarsense-2026-11-29.zip')
    expect(readZip(team.body).get('README.txt')).toContain('Data package: SolarSense')
  })

  it('summarizes the number of entries per table', () => {
    expect(summarize(part)).toEqual([
      { id: 'core.account', title: 'Konto', count: 1 },
      { id: 'finance.prices', title: 'Kalkulationen', count: 1 },
      { id: 'crm.notes', title: 'Notizen', count: 0 },
    ])
  })
})
