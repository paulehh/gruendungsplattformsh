import { describe, expect, it } from 'vitest'
import { readZip } from '../../../../tests/helpers/zip'
import { buildCsv, buildWorkbook, fileSlug } from '../../server/services/export'
import type { FinanceTeamDto } from '../../shared/schemas'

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

describe('export', () => {
  it('spells team names as file name parts', () => {
    expect(fileSlug('Café Übermut GmbH')).toBe('cafe-uebermut-gmbh')
    expect(fileSlug('  Straße & Söhne!  ')).toBe('strasse-soehne')
    expect(fileSlug('???')).toBe('team')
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

  it('writes the workbook and the CSV in the language of the caller', () => {
    const file = buildWorkbook(fixture(), '2027-03-15', 'en')
    expect(file.fileName).toBe('financial-planning-cafe-uebermut-gmbh-2027-03-15.xlsx')
    const files = readZip(file.body)
    const names = [...files.get('xl/workbook.xml')!.matchAll(/<sheet name="([^"]+)"/g)].map(
      (match) => match[1],
    )
    expect(names.slice(0, 2)).toEqual(['Overview', 'Base'])
    const overview = files.get('xl/worksheets/sheet1.xml')!
    expect(overview).toContain('Financial planning Café Übermut GmbH')
    expect(overview).toContain('15/03/2027')
    // Line descriptions use English texts and number formats.
    expect(files.get('xl/worksheets/sheet6.xml')).toContain('€500.00 monthly')

    const csv = buildCsv(fixture(), 'cautious', '2027-03-15', 'en')
    expect(csv.fileName).toBe('financial-planning-cafe-uebermut-gmbh-cautious-2027-03-15.csv')
    const rows = csv.body.toString('utf8').slice(1).split('\r\n')
    expect(rows[0]!.split(';').slice(0, 2)).toEqual(['Line item', 'Type'])
    // Amounts keep the German CSV format (semicolon, decimal comma) in every language.
    expect(rows[1]!.split(';').slice(0, 6)).toEqual([
      'Frühstück',
      'Revenue',
      '0,00',
      '0,00',
      '0,00',
      '1200,00',
    ])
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
