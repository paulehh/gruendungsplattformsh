import { describe, expect, it } from 'vitest'
import type { Tx } from '../../../core/server/db/client'
import type { RequestContext } from '../../../core/server/services/context'
import { DomainError } from '../../../core/shared/errors'
import { readZip } from '../../../../tests/helpers/zip'
import {
  buildListFile,
  exportList,
  LIST_EXPORT_LIMIT,
  LIST_FORMAT,
} from '../../server/services/list-export'
import type { ExportTable } from '../../server/services/sources'

const table: ExportTable = {
  id: 'crm.teams',
  title: 'Gründungsteams',
  columns: [
    { key: 'name', label: 'Team' },
    { key: 'members', label: 'Mitglieder', type: 'number' },
    { key: 'createdAt', label: 'Angelegt am', type: 'datetime' },
  ],
  rows: [
    { name: 'SolarSense', members: 3, createdAt: '2026-07-01T10:30:00.000Z' },
    { name: '+MediTrack', members: 2, createdAt: null },
  ],
}
const now = new Date('2026-11-29T09:15:00.000Z')

describe('list file', () => {
  it('writes CSV with German formats and protected cells', () => {
    const file = buildListFile(table, 'csv', now)
    expect(file.fileName).toBe('gruendungsteams-2026-11-29.csv')
    expect(file.mime).toBe('text/csv; charset=utf-8')
    expect(file.body.toString()).toBe(
      "\ufeffTeam;Mitglieder;Angelegt am\r\nSolarSense;3;01.07.2026 12:30\r\n'+MediTrack;2;\r\n",
    )
  })

  it('writes JSON with columns, rows and filters', () => {
    const file = buildListFile(table, 'json', now, { status: 'active', search: true, q: undefined })
    expect(file.fileName).toBe('gruendungsteams-2026-11-29.json')
    const json = JSON.parse(file.body.toString())
    expect(json).toMatchObject({
      format: LIST_FORMAT,
      version: 1,
      list: 'crm.teams',
      createdAt: '2026-11-29T09:15:00.000Z',
      filters: { status: 'active', search: true },
    })
    expect(json.columns[1]).toEqual({ key: 'members', label: 'Mitglieder', type: 'number' })
    expect(json.rows[1]).toEqual({ name: '+MediTrack', members: 2, createdAt: null })
  })

  it('writes yes and no in the caller’s language', () => {
    const flags: ExportTable = {
      id: 'crm.appointments',
      title: 'Appointments',
      columns: [{ key: 'visible', label: 'Visible to the team', type: 'boolean' }],
      rows: [{ visible: true }, { visible: false }],
    }
    const file = buildListFile(flags, 'csv', now, {}, 'en')
    expect(file.fileName).toBe('appointments-2026-11-29.csv')
    expect(file.body.toString()).toBe('\ufeffVisible to the team\r\nyes\r\nno\r\n')
  })

  it('writes one sheet named after the list', () => {
    const file = buildListFile(table, 'xlsx', now)
    expect(file.fileName).toBe('gruendungsteams-2026-11-29.xlsx')
    const workbook = readZip(file.body)
    expect(workbook.get('xl/workbook.xml')).toContain('name="Gründungsteams"')
    expect(workbook.get('xl/worksheets/sheet1.xml')).toContain('SolarSense')
    expect(workbook.has('xl/worksheets/sheet2.xml')).toBe(false)
  })
})

describe('export', () => {
  it('refuses lists that are too long before writing anything', async () => {
    const long: ExportTable = {
      ...table,
      rows: Array.from({ length: LIST_EXPORT_LIMIT + 1 }, (_, index) => ({ name: `T${index}` })),
    }
    // Neither the database nor the context is touched.
    const error = await exportList({} as Tx, {} as RequestContext, {
      table: long,
      format: 'csv',
    }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe('export_too_large')
  })
})
