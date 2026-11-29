import { crc32, inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { buildCsv, buildWorkbook, csvAmount, csvText, fileSlug } from '../../server/services/export'
import { columnName, createXlsx, escapeXml, sheetName } from '../../server/services/xlsx'
import { createZip } from '../../server/services/zip'
import type { FinanceTeamDto } from '../../shared/schemas'

/** Reads a ZIP file back via its central directory and checks every CRC. */
function readZip(buffer: Buffer): Map<string, string> {
  const files = new Map<string, string>()
  const end = buffer.length - 22
  expect(buffer.readUInt32LE(end)).toBe(0x06054b50)
  const count = buffer.readUInt16LE(end + 10)
  let pointer = buffer.readUInt32LE(end + 16)
  for (let index = 0; index < count; index++) {
    expect(buffer.readUInt32LE(pointer)).toBe(0x02014b50)
    const crc = buffer.readUInt32LE(pointer + 16)
    const compressedSize = buffer.readUInt32LE(pointer + 20)
    const size = buffer.readUInt32LE(pointer + 24)
    const nameLength = buffer.readUInt16LE(pointer + 28)
    const offset = buffer.readUInt32LE(pointer + 42)
    const name = buffer.toString('utf8', pointer + 46, pointer + 46 + nameLength)
    expect(buffer.readUInt32LE(offset)).toBe(0x04034b50)
    const localNameLength = buffer.readUInt16LE(offset + 26)
    const start = offset + 30 + localNameLength + buffer.readUInt16LE(offset + 28)
    const data = inflateRawSync(buffer.subarray(start, start + compressedSize))
    expect(data.length).toBe(size)
    expect(crc32(data)).toBe(crc)
    files.set(name, data.toString('utf8'))
    pointer += 46 + nameLength
  }
  return files
}

const PRICE_ID = '00000000-0000-4000-8000-0000000000a1'

function fixture(): FinanceTeamDto {
  const updatedAt = '2027-01-01T00:00:00.000Z'
  return {
    team: { id: '00000000-0000-4000-8000-000000000001', name: 'Café Übermut GmbH' },
    plan: {
      startMonth: '2027-01',
      months: 36,
      openingBalanceCents: 1_000_000,
      scenarios: {
        cautious: { revenueBp: 8000, costBp: 11000, delayMonths: 3 },
        optimistic: { revenueBp: 12000, costBp: 10000, delayMonths: 0 },
      },
      updatedAt,
      updatedByName: null,
    },
    priceModels: [
      {
        id: PRICE_ID,
        name: 'Frühstück',
        unit: 'Teller',
        costItems: [
          { label: 'Zutaten', amountCents: 600 },
          { label: 'Verpackung', amountCents: 400 },
        ],
        method: 'markup',
        rateBp: 5000,
        priceCents: null,
        vatBp: 700,
        fixedCostsCents: 300_000,
        assumptions: ['Preise wie im Nachbarcafé'],
        usedBy: 1,
        updatedAt,
      },
    ],
    lines: [
      {
        id: '00000000-0000-4000-8000-0000000000b1',
        kind: 'revenue',
        label: 'Frühstück',
        source: { type: 'units', units: 100, from: 0, to: null, growthBp: 0, growthPer: 'year' },
        priceModelId: PRICE_ID,
        note: '',
        position: 0,
        updatedAt,
      },
      {
        id: '00000000-0000-4000-8000-0000000000b2',
        kind: 'cost',
        label: '=HYPERLINK("https://example.org")',
        source: {
          type: 'recurring',
          amountCents: 50_000,
          from: 0,
          to: null,
          interval: 1,
          growthBp: 0,
          growthPer: 'year',
        },
        priceModelId: null,
        note: 'Miete <Erdgeschoss> & Nebenkosten',
        position: 0,
        updatedAt,
      },
      {
        id: '00000000-0000-4000-8000-0000000000b3',
        kind: 'funding',
        label: 'Gründungszuschuss',
        source: { type: 'once', amountCents: 2_000_000, month: 2 },
        priceModelId: null,
        note: '',
        position: 0,
        updatedAt,
      },
    ],
  }
}

describe('zip', () => {
  it('writes entries that read back with matching checksums', () => {
    const zip = createZip([
      { name: 'a.txt', data: 'Hallo Welt' },
      { name: 'ordner/ü.xml', data: Buffer.from('<x>ä</x>', 'utf8') },
    ])
    const files = readZip(zip)
    expect([...files.keys()]).toEqual(['a.txt', 'ordner/ü.xml'])
    expect(files.get('ordner/ü.xml')).toBe('<x>ä</x>')
  })

  it('is deterministic', () => {
    const entries = [{ name: 'a.txt', data: 'gleich' }]
    expect(createZip(entries).equals(createZip(entries))).toBe(true)
  })
})

describe('xlsx', () => {
  it('names columns and sheets', () => {
    expect(columnName(0)).toBe('A')
    expect(columnName(25)).toBe('Z')
    expect(columnName(26)).toBe('AA')
    expect(columnName(61)).toBe('BJ')
    expect(sheetName('Plan [2027]: a/b?')).toBe('Plan  2027   a b ')
    expect(sheetName('x'.repeat(40))).toHaveLength(31)
    expect(sheetName('')).toBe('Tabelle')
  })

  it('escapes XML and drops forbidden control characters', () => {
    expect(escapeXml('a < b & "c" > d')).toBe('a &lt; b &amp; &quot;c&quot; &gt; d')
    expect(escapeXml('a\u0000b\u0007c\td\ne')).toBe('abc\td\ne')
  })

  it('writes text as inline strings and never as formulas', () => {
    const files = readZip(
      createXlsx([{ name: 'Test', rows: [['=1+1', 42, { value: 1.5, style: 'money' }, null]] }]),
    )
    const sheet = files.get('xl/worksheets/sheet1.xml')!
    expect(sheet).toContain('<c r="A1" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>')
    expect(sheet).toContain('<c r="B1"><v>42</v></c>')
    expect(sheet).toContain('<c r="C1" s="2"><v>1.5</v></c>')
    expect(sheet).not.toContain('<f>')
    expect(sheet).not.toContain('D1')
  })
})

describe('export', () => {
  it('spells team names as file name parts', () => {
    expect(fileSlug('Café Übermut GmbH')).toBe('cafe-uebermut-gmbh')
    expect(fileSlug('  Straße & Söhne!  ')).toBe('strasse-soehne')
    expect(fileSlug('???')).toBe('team')
  })

  it('writes CSV cells for German spreadsheets', () => {
    expect(csvAmount(-123_456)).toBe('-1234,56')
    expect(csvAmount(5)).toBe('0,05')
    expect(csvAmount(0)).toBe('0,00')
    expect(csvText('Miete')).toBe('Miete')
    expect(csvText('a;b')).toBe('"a;b"')
    expect(csvText('=SUMME(A1)')).toBe("'=SUMME(A1)")
    expect(csvText('-5')).toBe("'-5")
    expect(csvText('@x')).toBe("'@x")
    expect(csvText('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
  })

  it('builds a workbook with overview, scenarios, years, lines and prices', () => {
    const file = buildWorkbook(fixture(), '2027-03-15')
    expect(file.fileName).toBe('finanzplanung-cafe-uebermut-gmbh-2027-03-15.xlsx')
    const files = readZip(file.body)
    const workbook = files.get('xl/workbook.xml')!
    const names = [...workbook.matchAll(/<sheet name="([^"]+)"/g)].map((match) => match[1])
    expect(names).toEqual([
      'Übersicht',
      'Basis',
      'Vorsichtig',
      'Optimistisch',
      'Jahre',
      'Positionen',
      'Preise',
    ])
    const overview = files.get('xl/worksheets/sheet1.xml')!
    expect(overview).toContain('Finanzplanung Café Übermut GmbH')
    expect(overview).toContain('15.03.2027')
    // Opening balance 10.000 € as a money cell.
    expect(overview).toContain('<v>10000</v>')

    const base = files.get('xl/worksheets/sheet2.xml')!
    // 36 months + label, kind and total.
    expect(base).toContain('<pane xSplit="2" ySplit="1" topLeftCell="C2"')
    expect(base).toContain('AM1')
    // 100 plates × 15,00 € net (10,00 € cost + 50 % markup).
    expect(base).toContain('<c r="C2" s="2"><v>1500</v></c>')
    expect(base).toContain('=HYPERLINK(&quot;https://example.org&quot;)')
    expect(base).not.toContain('<f>')

    const lines = files.get('xl/worksheets/sheet6.xml')!
    expect(lines).toContain('Miete &lt;Erdgeschoss&gt; &amp; Nebenkosten')
    expect(lines).toContain('Gründungszuschuss')

    const prices = files.get('xl/worksheets/sheet7.xml')!
    expect(prices).toContain('Frühstück')
    expect(prices).toContain('Verpackung')
  })

  it('leaves out the prices sheet without price models', () => {
    const data = fixture()
    data.priceModels = []
    data.lines = data.lines.filter((line) => line.kind !== 'revenue')
    const workbook = readZip(buildWorkbook(data, '2027-03-15').body).get('xl/workbook.xml')!
    expect(workbook).not.toContain('Preise')
  })

  it('builds one scenario as CSV with BOM, semicolons and CRLF', () => {
    const file = buildCsv(fixture(), 'cautious', '2027-03-15')
    expect(file.fileName).toBe('finanzplanung-cafe-uebermut-gmbh-vorsichtig-2027-03-15.csv')
    expect(file.mime).toBe('text/csv; charset=utf-8')
    const text = file.body.toString('utf8')
    expect(text.charCodeAt(0)).toBe(0xfeff)
    const rows = text.slice(1).split('\r\n')
    expect(rows.at(-1)).toBe('')
    const header = rows[0]!.split(';')
    expect(header.slice(0, 3)).toEqual(['Position', 'Art', '01/2027'])
    expect(header).toHaveLength(2 + 36 + 1)
    // Cautious: revenue starts three months later at 80 %: 100 × 15 € × 0,8.
    const revenue = rows[1]!.split(';')
    expect(revenue.slice(0, 6)).toEqual(['Frühstück', 'Umsatz', '0,00', '0,00', '0,00', '1200,00'])
    // The formula-like label is neutralised and quoted; costs at 110 %.
    const cost = rows.find((row) => row.startsWith('"\'=HYPERLINK'))!
    expect(cost.split(';')[2]).toBe('550,00')
    // The balance row has no total.
    expect(rows.at(-2)!.endsWith(';')).toBe(true)
  })
})
