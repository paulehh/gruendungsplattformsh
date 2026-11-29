import { describe, expect, it } from 'vitest'
import { readZip } from '../../../../tests/helpers/zip'
import { createCsv, csvAmount, csvNumber, csvText } from '../../server/services/csv'
import { downloadHeaders } from '../../server/services/download'
import { columnName, createXlsx, escapeXml, sheetName } from '../../server/services/xlsx'
import { createZip } from '../../server/services/zip'
import { fileSlug } from '../../shared/text'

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

describe('csv', () => {
  it('writes cells for German spreadsheets', () => {
    expect(csvAmount(-123_456)).toBe('-1234,56')
    expect(csvAmount(5)).toBe('0,05')
    expect(csvAmount(0)).toBe('0,00')
    expect(csvNumber(1.5)).toBe('1,5')
    expect(csvNumber(Number.NaN)).toBe('')
    expect(csvText('Miete')).toBe('Miete')
    expect(csvText('a;b')).toBe('"a;b"')
    expect(csvText('=SUMME(A1)')).toBe("'=SUMME(A1)")
    expect(csvText('-5')).toBe("'-5")
    expect(csvText('@x')).toBe("'@x")
    expect(csvText('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
  })

  it('writes a file with BOM, semicolons and CRLF', () => {
    const text = createCsv([
      ['a', 'b'],
      ['1', csvText('x;y')],
    ]).toString('utf8')
    expect(text).toBe('\ufeffa;b\r\n1;"x;y"\r\n')
  })
})

describe('download', () => {
  it('spells names as ASCII file name parts', () => {
    expect(fileSlug('Café Übermut GmbH')).toBe('cafe-uebermut-gmbh')
    expect(fileSlug('  Straße & Söhne!  ')).toBe('strasse-soehne')
    expect(fileSlug('???')).toBe('export')
    expect(fileSlug('???', 'team')).toBe('team')
    expect(fileSlug(`${'a'.repeat(59)} b`)).toBe('a'.repeat(59))
  })

  it('always sends an attachment that is neither sniffed nor cached', () => {
    const headers = downloadHeaders({
      body: Buffer.from('x'),
      mime: 'text/plain',
      fileName: 'a-b.txt',
    })
    expect(headers['Content-Disposition']).toBe('attachment; filename="a-b.txt"')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Cache-Control']).toBe('private, no-store')
    expect(headers['Content-Length']).toBe('1')
    expect(() =>
      downloadHeaders({ body: Buffer.from(''), mime: 'text/plain', fileName: 'ä".txt' }),
    ).toThrow()
  })
})
